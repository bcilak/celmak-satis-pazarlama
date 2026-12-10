import type {Express,RequestHandler} from 'express';
import {db,transaction,audit} from './database.ts';
import {normalizeSearch} from '../src/search.ts';
import {partsCatalog,partsCatalogIssues} from './partsCatalogData.ts';

export function importPartsCatalog(actorId:number,ip="",correlationId=""){
 return transaction(()=>{
  let created=0,linked=0,updated=0;
  const firstForCode=new Map<string,string>();
  for(const row of partsCatalog)if(!firstForCode.has(row.code))firstForCode.set(row.code,row.key);
  const skipped:{code:string;reason:string}[]=[];
  for(const row of partsCatalog){
   const previous=db.prepare('SELECT * FROM part_catalog_entries WHERE source_key=?').get(row.key);
   let product=db.prepare('SELECT id,name,part_category,catalog_source FROM products WHERE code=?').get(row.code);
   const nameDiffers=product&&normalizeSearch(String(product.name))!==normalizeSearch(row.name);
   if(product&&(product.part_category==='MACHINE'||(nameDiffers&&product.catalog_source!=='PDF_CATALOG'))){
    skipped.push({code:row.code,reason:'Mevcut kodun adı veya türü farklı; kontrol gerekli.'});continue;
   }
   if(!product){
    const result=db.prepare("INSERT INTO products(code,name,unit,unit_price,minimum_price,vat_rate,stock_quantity,part_category,inventory_source,manual_price,stock_tracking,catalog_source) VALUES(?,?,'Adet',0,0,20,0,'OTHER','LOCAL',1,0,'PDF_CATALOG')").run(row.code,row.name);
    product={id:Number(result.lastInsertRowid),name:row.name,part_category:'OTHER',catalog_source:'PDF_CATALOG'};created++;
    audit(actorId,'PART_CREATED','product',Number(product.id),null,{code:row.code,name:row.name,source:row.source,page:row.page,manualPrice:true},ip,correlationId);
   }
   if(previous&&Number(previous.product_id)!==Number(product.id)){skipped.push({code:row.code,reason:'Kaynak satırının parça kodu değişmiş; elle kontrol gerekli.'});continue;}
   // Correct an unused, unedited generated name when the positional extraction improves.
   if(previous&&firstForCode.get(row.code)===row.key&&product.catalog_source==='PDF_CATALOG'&&product.name===previous.source_name&&product.name!==row.name&&!db.prepare('SELECT id FROM sale_items WHERE product_id=? LIMIT 1').get(Number(product.id))){
    db.prepare('UPDATE products SET name=? WHERE id=?').run(row.name,Number(product.id));
    audit(actorId,'PART_CATALOG_UPDATED','product',Number(product.id),{name:product.name},{name:row.name,source:row.source,page:row.page},ip,correlationId);
    product.name=row.name;
   }
   const warning=[row.warning,normalizeSearch(String(product.name))!==normalizeSearch(row.name)?'Aynı kod katalogda farklı adlarla geçiyor; parça kodunu ve uygunluğu doğrulayın':''].filter(Boolean).join('; ');
   if(previous){
    const before=[previous.model,previous.section,previous.position,previous.assembly_quantity,previous.dealer_price,previous.retail_price,previous.source,previous.page,previous.warning,previous.source_name];
    const after=[row.model,row.section,row.position,row.assemblyQuantity,row.dealerPrice,row.retailPrice,row.source,row.page,warning||null,row.name];
    if(JSON.stringify(before)!==JSON.stringify(after)){
     db.prepare('UPDATE part_catalog_entries SET model=?,section=?,position=?,assembly_quantity=?,dealer_price=?,retail_price=?,source=?,page=?,warning=?,source_name=? WHERE id=?').run(...after,previous.id);updated++;
     audit(actorId,'PART_CATALOG_UPDATED','product',Number(product.id),previous,{source:row.source,page:row.page,section:row.section,sourceName:row.name,referencePrices:[row.dealerPrice,row.retailPrice]},ip,correlationId);
    }
    continue;
   }
   db.prepare('INSERT INTO part_catalog_entries(source_key,product_id,model,section,position,assembly_quantity,dealer_price,retail_price,source,page,warning,source_name) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(row.key,Number(product.id),row.model,row.section,row.position,row.assemblyQuantity,row.dealerPrice,row.retailPrice,row.source,row.page,warning||null,row.name);
   linked++;
  }
  return {created,linked,updated,skipped,issues:partsCatalogIssues,message:`${created} parça eklendi, ${linked} katalog bağlantısı kuruldu, ${updated} referans güncellendi. ${skipped.length} kod eşleşmesi kontrol bekliyor. Model/ad/fiyat uyarıları parça kartlarında gösterilir.`};
 });
}

export function registerPartsCatalog(app:Express,allow:(...roles:('ADMIN'|'SALES'|'ACCOUNTING'|'SHIPPING'|'AUDITOR')[])=>RequestHandler){
 app.get('/api/products/parts-catalog',(_req,res)=>{
  const entries=db.prepare(`SELECT e.id,e.product_id productId,p.code,p.name,p.unit,e.model,e.section,e.position,e.assembly_quantity assemblyQuantity,e.dealer_price dealerPrice,e.retail_price retailPrice,e.source,e.page,e.warning,e.source_name sourceName FROM part_catalog_entries e JOIN products p ON p.id=e.product_id WHERE p.active=1 AND p.is_custom=0 ORDER BY e.model,e.section,e.page,e.id`).all();
  res.json({entries,available:partsCatalog.length,issues:partsCatalogIssues});
 });
 app.post('/api/products/parts-catalog/import',allow('ADMIN'),(req,res)=>res.json(importPartsCatalog(req.user.id,req.ip,req.correlationId)));
}
