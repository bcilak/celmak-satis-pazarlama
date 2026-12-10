// Satınalma tedarikçilerini cariye aktarma: gerçek satınalma API'sine gidilmez, yerel sahte HTTP sunucusu kullanılır.
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-purchasing-'));
process.env.CELMAK_IN_PROCESS_TEST='true';
delete process.env.PURCHASING_API_URL;delete process.env.PURCHASING_API_KEY;delete process.env.PURCHASING_API_TIMEOUT_MS;
const KEY='fake-purchasing-key-123';
const {app}=await import('../server/index.ts');const {db}=await import('../server/database.ts');
// Satınalma çağrısı asenkron olduğundan uygulama gerçek bir yerel portta dinletilir (yalnızca 127.0.0.1).
const appServer=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
const local=`http://127.0.0.1:${appServer.address().port}`;

// Sahte satınalma API'si: sözleşmedeki yanıt biçimi, sayfalama (2'şer kayıt) ve hata modları.
const fake={mode:'ok',requests:[],suppliers:[]};
const supplier=(id,code,name,extra={})=>({id,code,name,contact_person:null,phone:null,email:null,address:null,tax_number:null,tax_office:null,payment_terms:'60 gün',category:'Hammadde',status:'approved',rating:4,is_active:true,created_at:'2026-01-01T00:00:00',contacts:[],...extra});
const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://fake');fake.requests.push({path:url.pathname,query:Object.fromEntries(url.searchParams),key:req.headers['x-api-key']});
 if(fake.mode==='hang')return;
 const send=(status,body)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body));};
 if(fake.mode==='503')return send(503,{success:false,error:'API key not configured',secret:'raw-upstream-detail'});
 if(fake.mode==='500')return send(500,{success:false,error:'Traceback raw-upstream-detail'});
 if(req.headers['x-api-key']!==KEY)return send(401,{success:false,error:'Invalid API key raw-upstream-detail'});
 if(url.pathname!=='/api/v1/suppliers')return send(404,{success:false});
 const page=Number(url.searchParams.get('page')||1),size=2,pages=Math.max(1,Math.ceil(fake.suppliers.length/size));
 send(200,{success:true,suppliers:fake.suppliers.slice((page-1)*size,page*size),pagination:{page,per_page:size,total:fake.suppliers.length,pages}});
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=`http://127.0.0.1:${server.address().port}`;
const bodies=[];
async function login(email){const r=await fetch(local+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password:'Celmak!2026'})});assert.equal(r.status,200);return r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');}
async function req(cookie,path,method='GET',body,status=200){const r=await fetch(local+'/api'+path,{method,headers:{'content-type':'application/json',cookie},body:body===undefined?undefined:JSON.stringify(body)});const text=await r.text();bodies.push(text);const j=JSON.parse(text);assert.equal(r.status,status,`${method} ${path}: ${text}`);return j;}
const financial=id=>db.prepare(`SELECT balance,risk_limit,payment_term_days,active,is_test,(SELECT COUNT(*) FROM account_transactions WHERE customer_id=c.id) tx,(SELECT COALESCE(SUM(debit-credit),0) FROM account_transactions WHERE customer_id=c.id) net FROM customers c WHERE id=?`).get(id);
const tags=id=>db.prepare('SELECT tag FROM customer_tags WHERE customer_id=? ORDER BY tag').all(id).map(x=>x.tag);
try{
 const admin=await login('mehmet@celmak.com'),accounting=await login('zeynep@celmak.com'),sales=await login('selin@celmak.com');

 // 1) Ayar yokken işlev kapalı ve anlaşılır mesaj verir; satış rolü erişemez.
 let status=await req(admin,'/customers/purchasing-sync/status');assert.equal(status.configured,false);assert.match(status.message,/PURCHASING_API_URL/);
 let error=await req(admin,'/customers/purchasing-sync/preview','POST',{},503);assert.match(error.message,/ayarlanmamış/);
 await req(sales,'/customers/purchasing-sync/status','GET',undefined,403);
 await req(sales,'/customers/purchasing-sync/preview','POST',{},403);
 console.log('PASS: feature is disabled with a clear message when not configured; sales role is refused');

 // 2) Hata durumları: yanlış anahtar (401), satınalmada anahtar tanımsız (503), sunucu hatası, ağ hatası, zaman aşımı.
 process.env.PURCHASING_API_URL=base+'/';process.env.PURCHASING_API_KEY='wrong-key';
 assert.equal((await req(admin,'/customers/purchasing-sync/status')).configured,true);
 error=await req(admin,'/customers/purchasing-sync/preview','POST',{},502);assert.match(error.message,/anahtar/);
 process.env.PURCHASING_API_KEY=KEY;
 fake.mode='503';error=await req(admin,'/customers/purchasing-sync/preview','POST',{},502);assert.match(error.message,/kapalı/);
 fake.mode='500';error=await req(admin,'/customers/purchasing-sync/preview','POST',{},502);assert.match(error.message,/hata kodu 500/);
 fake.mode='hang';process.env.PURCHASING_API_TIMEOUT_MS='300';error=await req(admin,'/customers/purchasing-sync/preview','POST',{},504);assert.match(error.message,/zamanında/);
 delete process.env.PURCHASING_API_TIMEOUT_MS;fake.mode='ok';
 const closed=createServer();await new Promise(resolve=>closed.listen(0,'127.0.0.1',resolve));const closedPort=closed.address().port;await new Promise(resolve=>closed.close(resolve));
 process.env.PURCHASING_API_URL=`http://127.0.0.1:${closedPort}`;error=await req(admin,'/customers/purchasing-sync/preview','POST',{},502);assert.match(error.message,/ulaşılamadı/);
 process.env.PURCHASING_API_URL=base;
 assert.ok(fake.requests.some(r=>r.key===KEY),'server sends X-API-Key');
 console.log('PASS: 401, 503, 5xx, timeout and network errors return clear Turkish messages');

 // 3) Mevcut cariler.
 const existing=async(body)=>(await req(admin,'/customers','POST',{riskLimit:75000,paymentTermDays:45,...body},201)).id;
 const byTax=await existing({name:'Zirvetaş Döküm Atölyesi',taxNumber:'4810000001',phone:'0212 000 00 00',tags:['CUSTOMER']});
 await req(accounting,`/customers/${byTax}/opening-balance`,'POST',{amount:12345.67,date:'2026-01-15'},201);
 const byCode=await existing({name:'Kodlu Rulman Deposu',code:'TED002',codeSource:'MANUAL',tags:['DEALER']});
 const codeClash=await existing({name:'Başka Firma Kodu Aynı',code:'TED003',codeSource:'MANUAL',taxNumber:'4810000099'});
 const similar=await existing({name:'Yıldızkaya Hırdavat Ticaret',tags:['CUSTOMER']});
 const dupTax1=await existing({name:'Çift Vergi Bir',taxNumber:'4810000777'});const dupTax2=await existing({name:'Çift Vergi İki',taxNumber:'4810000777'});
 const watched=[byTax,byCode,codeClash,similar,dupTax1,dupTax2];
 const before=new Map(watched.map(id=>[id,financial(id)]));
 const customerCount=db.prepare('SELECT COUNT(*) n FROM customers').get().n;

 fake.suppliers=[
  supplier(1,'TED001','Zirvetaş Döküm San. Tic. Ltd. Şti.',{tax_number:'481 000 0001',phone:'0212 111 22 33',tax_office:'Kozyatağı',contacts:[{id:1,name:'Ayşe Yılmaz',title:'Satış',phone:'0532 000 00 01',email:'ayse@zirvetas.example',is_primary:true}]}),
  supplier(2,'TED002','Kodlu Rulman Deposu',{email:'info@kodlu.example',address:'OSB 3. Cadde No:5'}),
  supplier(3,'TED003','Kod Çakışan Tedarikçi',{tax_number:'4810000111'}),
  supplier(4,'TED004','Pırlanta Hidrolik Sistemleri A.Ş.',{tax_number:'4810000444',phone:'0216 444 44 44',email:'satis@pirlanta.example',contact_person:'Mert Kaya'}),
  supplier(5,'TED005','Kara Listeli Nakliyat',{status:'blacklisted'}),
  supplier(6,'TED006','Pasif Tedarikçi Örnek',{is_active:false}),
  supplier(7,'TED007','YILDIZKAYA HIRDAVAT TİC. LTD. ŞTİ.',{phone:'0224 777 77 77'}),
  supplier(8,'TED008','Onaylanmayacak Somun Fabrikası',{status:'pending'}),
  supplier(9,'TED009','Çift Vergili Tedarikçi',{tax_number:'4810000777'}),
  supplier(10,'TED010','Bozuk E-posta Ltd',{email:'not-an-email',tax_number:'12'}),
 ];

 // 4) Önizleme: tüm sayfalar dolaşılır, eşleştirme sırası ve çakışmalar raporlanır, veritabanı değişmez.
 fake.requests=[];
 const preview=await req(accounting,'/customers/purchasing-sync/preview','POST',{});
 assert.deepEqual(fake.requests.map(r=>Number(r.query.page)),[1,2,3,4,5]);
 assert.ok(fake.requests.every(r=>r.query.include==='contacts'&&r.query.include_inactive==='true'&&r.query.per_page==='500'));
 assert.equal(preview.total,10);
 const item=id=>preview.items.find(x=>x.supplierId===id);
 assert.equal(item(1).action,'UPDATE');assert.equal(item(1).matchedBy,'TAX_NUMBER');assert.equal(item(1).customer.id,byTax);assert.equal(item(1).addSupplierTag,true);
 // Yalnızca caride boş olan alanlar doldurulur; dolu ünvan ve telefonun üzerine yazılmaz, fark bilgi olarak gösterilir.
 assert.deepEqual(item(1).changes.map(c=>[c.field,c.from,c.to]),[['taxOffice',null,'Kozyatağı'],['email',null,'ayse@zirvetas.example']]);
 assert.ok(item(1).warnings.some(w=>/Ünvan carideki haliyle korunur/.test(w)));assert.ok(item(1).warnings.some(w=>/Telefon carideki haliyle korunur/.test(w)));
 // Yalnızca cari kodu aynı: otomatik güncellenmez, aday olarak sorulur; yeni cari açılırsa kod çakışmasın diye otomatik kod alır.
 assert.equal(item(2).action,'REVIEW');assert.equal(item(2).customer,undefined);assert.equal(item(2).candidates[0].id,byCode);assert.equal(item(2).candidates[0].matchedBy,'CODE');
 assert.equal(item(2).newCustomer.code,null);assert.match(item(2).reason,/Cari kodu aynı/);
 assert.deepEqual(item(2).candidates[0].changes.map(c=>c.field),['email','address']);
 assert.equal(item(3).action,'CONFLICT');assert.match(item(3).reason,/farklı bir vergi numarası/);
 assert.equal(item(4).action,'CREATE');assert.equal(item(4).newCustomer.code,'TED004');
 assert.equal(item(5).action,'SKIP');assert.match(item(5).reason,/kara liste/);
 assert.equal(item(6).action,'SKIP');assert.match(item(6).reason,/pasif/);
 assert.equal(item(7).action,'REVIEW');assert.equal(item(7).candidates[0].id,similar);
 assert.equal(item(8).action,'CREATE');assert.ok(item(8).warnings.some(w=>/onay bekliyor/.test(w)));
 assert.equal(item(9).action,'CONFLICT');assert.match(item(9).reason,/2 ayrı caride/);
 assert.equal(item(10).action,'CREATE');assert.ok(item(10).warnings.some(w=>/E-posta/.test(w)));assert.ok(item(10).warnings.some(w=>/Vergi/.test(w)));assert.equal(item(10).newCustomer.values.email,undefined);
 assert.deepEqual(preview.counts,{CREATE:3,UPDATE:1,UNCHANGED:0,REVIEW:2,CONFLICT:2,SKIP:2});
 assert.equal(db.prepare('SELECT COUNT(*) n FROM customers').get().n,customerCount,'preview must not write');
 assert.equal(db.prepare('SELECT COUNT(*) n FROM customer_supplier_links').get().n,0);
 console.log('PASS: preview pages through suppliers and reports create/update/review/conflict/skip without writing');

 // 5) Önizlemeden sonra satınalmada değişen kalem uygulanmaz; onaylanmayan kalem açılmaz; çakışmalar zorla uygulanamaz.
 fake.suppliers[1]={...fake.suppliers[1],phone:'0262 222 22 22'};
 const pick=(id,extra={})=>({supplierId:id,token:item(id).token,...extra});
 await req(sales,'/customers/purchasing-sync/apply','POST',{items:[pick(4)]},403);
 await req(admin,'/customers/purchasing-sync/apply','POST',{items:[]},400);
 const applied=await req(accounting,'/customers/purchasing-sync/apply','POST',{items:[pick(1),pick(2,{choice:byCode}),pick(3),pick(4),pick(5),pick(7,{choice:similar}),pick(9),pick(10)]},201);
 assert.deepEqual(applied.created.map(x=>x.supplierId).sort((a,b)=>a-b),[4,10]);
 assert.deepEqual(applied.updated.map(x=>x.supplierId).sort((a,b)=>a-b),[1,7]);
 assert.deepEqual(applied.skipped.map(x=>x.supplierId).sort((a,b)=>a-b),[2,3,5,9]);
 assert.match(applied.skipped.find(x=>x.supplierId===2).reason,/yeniden önizleyip/);
 assert.match(applied.message,/2 cari eklendi, 2 cari güncellendi, 4 kalem atlandı/);

 // Finansal alanlar ve hareketler hiç değişmez; hiçbir cari silinmez/pasifleşmez.
 for(const id of watched)assert.deepEqual(financial(id),before.get(id),`financial fields changed for customer ${id}`);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM customers WHERE active=0').get().n,0);
 const updated=db.prepare('SELECT name,tax_number,tax_office,phone,email FROM customers WHERE id=?').get(byTax);
 assert.deepEqual({...updated},{name:'Zirvetaş Döküm Atölyesi',tax_number:'4810000001',tax_office:'Kozyatağı',phone:'0212 000 00 00',email:'ayse@zirvetas.example'});
 assert.deepEqual(tags(byTax),['CUSTOMER','SUPPLIER']);assert.deepEqual(tags(similar),['CUSTOMER','SUPPLIER']);assert.deepEqual(tags(byCode),['DEALER']);
 assert.equal(db.prepare('SELECT phone FROM customers WHERE id=?').get(similar).phone,'0224 777 77 77');
 const created=db.prepare("SELECT id,code,name,tax_number,email,code_source,external_system,external_id,balance,risk_limit,note FROM customers WHERE code='TED004'").get();
 assert.equal(created.name,'Pırlanta Hidrolik Sistemleri A.Ş.');assert.equal(created.code_source,'EXTERNAL');assert.equal(created.external_system,'SATINALMA');assert.equal(created.external_id,'4');
 assert.equal(created.balance,0);assert.equal(created.risk_limit,0);assert.match(created.note,/Mert Kaya/);assert.deepEqual(tags(created.id),['SUPPLIER']);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM customers WHERE code='TED008'").get().n,0,'unapproved supplier must not be created');
 assert.deepEqual(db.prepare('SELECT purchasing_supplier_id s FROM customer_supplier_links ORDER BY s').all().map(x=>x.s),[1,4,7,10]);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_logs WHERE action='PURCHASING_SUPPLIERS_SYNCED'").get().n,1);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_logs WHERE action='CUSTOMER_PURCHASING_SYNCED'").get().n,2);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_logs WHERE action='CUSTOMER_CREATED' AND new_value LIKE '%PURCHASING_SYNC%'").get().n,2);
 console.log('PASS: apply is limited to approved, unchanged items; financial fields, ledger and active flags are untouched; audit is written');

 // 6) İkinci önizleme kalıcı bağı kullanır; aynı onayı tekrar göndermek çift kayıt üretmez.
 const again=await req(admin,'/customers/purchasing-sync/preview','POST',{});
 const second=id=>again.items.find(x=>x.supplierId===id);
 for(const id of [1,4,7,10]){assert.equal(second(id).matchedBy,'LINK');assert.equal(second(id).action,'UNCHANGED',`supplier ${id}`);}
 assert.equal(second(2).action,'REVIEW');assert.ok(second(2).candidates[0].changes.some(c=>c.field==='phone'&&c.to==='0262 222 22 22'));
 const replay=await req(admin,'/customers/purchasing-sync/apply','POST',{items:[pick(4),pick(10)]});
 assert.equal(replay.created.length,0);assert.equal(db.prepare("SELECT COUNT(*) n FROM customers WHERE code='TED004'").get().n,1);
 // Satınalmada sonradan kara listeye alınan bağlı tedarikçi: cari güncellenmez, yalnızca bilgi verilir.
 fake.suppliers[0]={...fake.suppliers[0],status:'blacklisted',phone:'0000'};
 const third=await req(admin,'/customers/purchasing-sync/preview','POST',{});
 const black=third.items.find(x=>x.supplierId===1);assert.equal(black.action,'SKIP');assert.equal(black.customer.id,byTax);assert.equal(black.changes.length,0);
 // Kodu aynı cari için karar verilmeden gönderilirse dokunulmaz; kullanıcı eşleştirince bağlanır.
 const code2=third.items.find(x=>x.supplierId===2);
 const r1=await req(admin,'/customers/purchasing-sync/apply','POST',{items:[{supplierId:2,token:code2.token}]});
 assert.equal(r1.updated.length,0);assert.match(r1.skipped[0].reason,/karar verilmedi/);assert.deepEqual(tags(byCode),['DEALER']);
 const r2=await req(admin,'/customers/purchasing-sync/apply','POST',{items:[{supplierId:1,token:black.token},{supplierId:2,token:code2.token,choice:byCode}]});
 assert.equal(r2.updated.length,1);assert.equal(r2.updated[0].supplierId,2);assert.equal(db.prepare('SELECT phone FROM customers WHERE id=?').get(byTax).phone,'0212 000 00 00');
 assert.deepEqual({...db.prepare('SELECT name,phone,email,address FROM customers WHERE id=?').get(byCode)},{name:'Kodlu Rulman Deposu',phone:'0262 222 22 22',email:'info@kodlu.example',address:'OSB 3. Cadde No:5'});
 assert.deepEqual(tags(byCode),['DEALER','SUPPLIER']);
 for(const id of watched)assert.deepEqual(financial(id),before.get(id),`financial fields changed for customer ${id}`);
 assert.equal((await req(admin,'/customers/purchasing-sync/status')).links,5);
 console.log('PASS: persistent link drives later syncs; replay is idempotent; blacklisted linked supplier is informational only');

 // Anahtar ve satınalmanın ham yanıtı hiçbir istemci yanıtına sızmaz.
 for(const body of bodies){assert.ok(!body.includes(KEY),'API key leaked');assert.ok(!body.includes('wrong-key'),'API key leaked');assert.ok(!body.includes('raw-upstream-detail'),'raw upstream response leaked');}
 console.log('PASS: API key and raw upstream responses never reach the client');
}finally{server.closeAllConnections();server.close();appServer.closeAllConnections();appServer.close();db.close();}
