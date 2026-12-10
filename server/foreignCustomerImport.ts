import type {DatabaseSync} from 'node:sqlite';
import {foreignCustomers,type ForeignCustomerEntry} from '../src/foreignCustomers.ts';
import {normalizeSearch} from '../src/search.ts';

const key=(name:string)=>normalizeSearch(name).replace(/[^\p{L}\p{N}]/gu,'');
type Existing={id:number;name:string;country:string|null;is_foreign:number;is_test:number;active:number};
/** Caller supplies the transaction and audited create/update operations. */
export function importForeignCustomers(db:DatabaseSync,create:(entry:ForeignCustomerEntry)=>number,update:(customer:Existing,entry:ForeignCustomerEntry)=>void){
  const existing=db.prepare('SELECT id,name,country,is_foreign,is_test,active FROM customers').all() as Existing[];
  const created:{id:number;name:string}[]=[],matched:{id:number;name:string}[]=[],skipped:{name:string;reason:string}[]=[];
  for(const entry of foreignCustomers){
    const previous=db.prepare('SELECT customer_id id FROM customer_catalog_imports WHERE catalog_key=?').get(entry.key);
    if(previous){matched.push({id:Number(previous.id),name:entry.name});continue;}
    const candidates=existing.filter(c=>key(c.name)===key(entry.name)||key(c.name)===key(entry.alias));
    if(candidates.length>1){skipped.push({name:entry.name,reason:'Birden fazla cari eşleşti; elle kontrol edin.'});continue;}
    let id:number;
    if(candidates.length){
      const customer=candidates[0];
      if(customer.is_test){skipped.push({name:entry.name,reason:'Eşleşen cari test carisi; gerçek cariye dönüştürülmedi.'});continue;}
      if(customer.country&&entry.country&&key(customer.country)!==key(entry.country)&&key(customer.country)!==key('Türkiye')){skipped.push({name:entry.name,reason:'Mevcut ülke bilgisi farklı; elle kontrol edin.'});continue;}
      id=customer.id;update(customer,entry);matched.push({id,name:customer.name});
    }else{
      id=create(entry);created.push({id,name:entry.name});
      existing.push({id,name:entry.name,country:entry.country,is_foreign:1,is_test:0,active:1});
    }
    db.prepare('INSERT INTO customer_catalog_imports(catalog_key,customer_id) VALUES(?,?)').run(entry.key,id);
  }
  return {created,matched,skipped,total:foreignCustomers.length,message:`${created.length} yeni cari eklendi, ${matched.length} mevcut/önceden aktarılan cari bulundu, ${skipped.length} kayıt kontrol bekliyor.`};
}
