import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {renderProvidedProforma} from '../server/proformaRendering.ts';
import {emptyProfile,defaultTemplate} from '../src/exportTypes.ts';import {foreignTemplate} from '../src/foreignPayments.ts';
const dir=mkdtempSync(join(tmpdir(),'celmak-proforma-template-'));
const profile={...emptyProfile(),legalName:'Confirmed issuer',address:'Confirmed address',confirmed:true,tax:'Confirmed tax',banks:[{id:'eur',currency:'EUR',bank:'Selected bank',branch:'Selected branch',beneficiary:'Confirmed issuer',iban:'CONFIRMED-ACCOUNT',swift:'CONFIRMED-SWIFT',confirmed:true}]};
const item={key:'S1',productId:1,saleItemId:1,shipmentItemId:null,code:'FM 400',name:'Türkçe ürün adı',description:'English product description',unit:'Adet',kind:'MACHINE',quantity:2,available:2,unitPrice:1250,netKg:null,grossKg:null,hsCode:'8433',serials:['S-1'],photos:[]};
const payload={type:'PROFORMA',documentNumber:'PF-NEW',date:'2026-12-28',issuer:profile,buyer:{name:'New buyer',address:'New buyer address',country:'Country',tax:'',contact:'New contact',email:'buyer@example.test',phone:'+00'},consignee:'',deliveryType:'EXW',deliveryPlace:'Agreed place',loadingPlace:'Factory',destination:'Destination',deliveryDate:'',invoiceReference:'',truckPlate:'',containerNumber:'',sealNumber:'',paymentTerms:foreignTemplate('ADVANCE_100'),bankId:'eur',freight:20,insurance:0,discount:0,overrideReason:'',notes:'',packingConfirmed:false,shipmentIds:[],items:[item],packages:[],template:defaultTemplate('PROFORMA')};
const file={id:1,number:'IHR-INTERNAL',company:'CELMAK',currency:'EUR'},before=JSON.stringify(payload);
try{
 const mk=renderProvidedProforma(payload,file,1,()=>''),pa=renderProvidedProforma(payload,{...file,company:'CELPA'},1,()=>'' );
 for(const html of [mk,pa]){assert.ok(html.includes('A4 portrait'));assert.ok(html.includes('data-export-template="provided-proforma-v2"'));assert.ok(html.includes('Bill to:'));assert.ok(html.includes('Contact Person :'));assert.ok(html.includes('Invoice No:'));assert.ok(html.includes('#436784'));assert.ok(!html.includes('#c90030'));assert.ok(html.includes('Confirmed address'));assert.ok(html.includes('CONFIRMED-ACCOUNT'));assert.ok(!html.includes('IHR-INTERNAL'));assert.ok(!html.includes('Export file:'));assert.ok(!html.includes('Revision:'));assert.ok(html.includes('2.520,00'));assert.ok(html.includes('December 28, 2026'));assert.ok(!html.includes('Not specified'));}
 assert.ok(mk.includes('data:image/png;base64,'));assert.ok(pa.includes('data:image/png;base64,'));assert.notEqual(mk,pa);assert.equal(JSON.stringify(payload),before);
 const unknown=renderProvidedProforma({...payload,items:[{...item,quantity:null}]},file,1,()=>'' );assert.ok(unknown.includes('Unit price offer'));assert.ok(unknown.includes('To be confirmed'));assert.ok(!unknown.includes('Total price: 0'));
 const safe=renderProvidedProforma({...payload,notes:'<script>bad()</script>',buyer:{...payload.buyer,name:'<iframe>'}},file,1,()=>'' );assert.ok(safe.includes('&lt;script&gt;'));assert.ok(!safe.includes('<script>'));assert.ok(safe.includes('&lt;iframe&gt;'));
 const noBank=renderProvidedProforma({...payload,template:{...payload.template,showBank:false}},file,1,()=>'' );assert.ok(!noBank.includes('CONFIRMED-ACCOUNT'));
 const many=renderProvidedProforma({...payload,template:{...payload.template,showHS:true,showSerials:true,showImages:true},items:Array.from({length:100},(_,i)=>({...item,key:'S'+i,code:'CODE-'+i,description:'Long product description '.repeat(20)}))},file,1,()=>'' );assert.ok(many.includes('CODE-99'));assert.ok(many.includes('HS / GTIP'));assert.ok(many.includes('Serial Number'));assert.ok(many.includes('table-header-group'));
 for(const company of ['CELMAK','CELPA'])for(const type of ['PROFORMA','INVOICE','PACKING']){
 const doc={...payload,type,template:defaultTemplate(type),items:[{...item,netKg:10,grossKg:12}],packages:[{key:'P1',label:'Actual crate',kind:'Crate',count:3,netKg:20,grossKg:27,lengthCm:100,widthCm:80,heightCm:60,contents:[{lineKey:item.key,quantity:2}]}]};
 const html=renderProvidedProforma(doc,{...file,company},1,()=>'' );
 assert.ok(html.includes('A4 portrait'));assert.ok(html.includes('data:image/png;base64,'));assert.ok(html.includes(doc.template.title));assert.ok(!html.includes('Total price: 0'));
 if(type==='PACKING'){assert.ok(html.includes('Actual crate'));assert.ok(html.includes('27,00'));assert.ok(!html.includes('Unit Price'));assert.ok(!html.includes('Freight Cost'));assert.ok(!html.includes('€'));}
 if(process.env.PROFORMA_PREVIEW_DIR)writeFileSync(join(process.env.PROFORMA_PREVIEW_DIR,company+'-'+type+'.html'),html);
 }
 if(process.env.PROFORMA_PREVIEW_DIR){for(const [name,html]of [['celmak',mk],['celpa',pa],['long',many],['unknown',unknown]])writeFileSync(join(process.env.PROFORMA_PREVIEW_DIR,name+'.html'),html);}
 console.log('PASS supplied proforma templates: separate original logos, A4 portrait, blue source layout, dynamic fields, locale amounts, optional fields, long rows, unknown quantities, escaping and no payload mutation.');
}finally{rmSync(dir,{recursive:true,force:true});}
