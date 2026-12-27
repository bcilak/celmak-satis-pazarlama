import type {Request,Response} from 'express';
import {z} from 'zod';
import {db} from './database.ts';
import {businessToday} from '../src/businessDate.ts';
import {normalizeSearch} from '../src/search.ts';
import {makeCsv,type CsvCell} from '../src/csv.ts';
import {quoteStatuses,type QuotePayload,type QuoteListRow} from '../src/quoteTypes.ts';
type RawQuote=Omit<QuoteListRow,'canEdit'|'quoteDate'|'validUntil'|'currency'|'exchangeRate'|'total'|'totalTry'|'lineCount'>&{owner_id:number;isAgro:number;payload_json:string;revisionAt:string;eventId:number};
const querySchema=z.object({withMeta:z.enum(['true']).optional(),format:z.enum(['CSV']).optional(),status:z.enum(['ALL','AWAITING','DRAFT','SENT','WAITING','ACCEPTED','REJECTED','EXPIRED','CONVERTED']).default('ALL'),customerId:z.coerce.number().int().positive().optional(),search:z.string().max(120).default(''),orderSearch:z.string().max(80).default(''),conversion:z.enum(['ALL','OPEN','CONVERTED']).default('ALL'),currency:z.enum(['ALL','EUR','USD','TRY']).default('ALL'),from:z.string().date().optional(),to:z.string().date().optional(),dateField:z.enum(['QUOTE','CREATED','UPDATED']).default('QUOTE'),sort:z.enum(['DATE_DESC','DATE_ASC','UPDATED_DESC','UPDATED_ASC','CUSTOMER_ASC','CUSTOMER_DESC','TOTAL_DESC','TOTAL_ASC']).default('DATE_DESC'),page:z.coerce.number().int().positive().max(1000000).default(1),pageSize:z.coerce.number().int().min(10).max(100).default(20)});
const day=(value:string)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value.replace(' ','T')+'Z'));
export function listQuotes(req:Request,res:Response,readable:(req:Request,q:never)=>boolean,writable:(req:Request,q:never)=>boolean){
 const parsed=querySchema.safeParse(req.query);if(!parsed.success)return res.status(400).json({message:'Teklif filtrelerini, tarih aralığını ve sıralama seçimini kontrol edin.'});
 const f=parsed.data;if(f.from&&f.to&&f.from>f.to)return res.status(400).json({message:'Başlangıç tarihi bitiş tarihinden sonra olamaz.'});
 const raw=db.prepare(`SELECT q.*,c.name customerName,c.code customerCode,c.country,c.is_foreign isForeign,c.is_agro isAgro,r.payload_json,r.created_at revisionAt,u.name preparedBy,s.number orderNumber,
 COALESCE((SELECT MAX(e.created_at) FROM quote_events e WHERE e.quote_id=q.id),q.created_at) updatedAt,
 COALESCE((SELECT MAX(e.id) FROM quote_events e WHERE e.quote_id=q.id),0) eventId
 FROM quotes q JOIN customers c ON c.id=q.customer_id JOIN quote_revisions r ON r.quote_id=q.id AND r.revision=q.current_revision LEFT JOIN users u ON u.id=q.owner_id LEFT JOIN sales s ON s.id=q.converted_sale_id AND s.company=q.company
 WHERE q.company=current_company() AND c.is_test=0 AND c.is_foreign=1`).all() as unknown as RawQuote[];
 const words=normalizeSearch(f.search).split(/\s+/).filter(Boolean),orderWords=normalizeSearch(f.orderSearch).split(/\s+/).filter(Boolean);
 let rows=raw.filter(q=>readable(req,q as never)&&(!req.query.orderKind||req.query.orderKind==='ALL'||q.order_kind===req.query.orderKind)&&(req.query.leadSource==='AGRO'?q.isAgro===1:req.query.leadSource==='OTHER'?q.isAgro===0:true)).map(q=>{
  const p=JSON.parse(String(q.payload_json)) as QuotePayload;
  const total=p.items.every(i=>i.quantity!==null)?Number(p.items.reduce((sum,i)=>sum+i.quantity!*i.unitPrice,0).toFixed(2)):null;
  const status=q.status!=='CONVERTED'&&q.status!=='REJECTED'&&p.validUntil<businessToday()?'EXPIRED':String(q.status);
  const {payload_json:_payload,isAgro:_agro,revisionAt:_revision,...record}=q;void _payload;void _agro;void _revision;
  return {...record,status,canEdit:writable(req,q as never),quoteDate:p.quoteDate||day(String(q.created_at)),validUntil:p.validUntil,currency:p.currency,exchangeRate:p.exchangeRate,total,totalTry:total===null?null:Number((total*p.exchangeRate).toFixed(2)),lineCount:p.items.length,searchText:normalizeSearch([q.number,q.customerName,q.customerCode,q.country,q.orderNumber,q.preparedBy,...p.items.map(i=>[i.model,i.code,i.name,i.description].join(' '))].join(' '))};
 });
 const customers=[...new Map(rows.map(q=>[Number(q.customer_id),{id:Number(q.customer_id),name:String(q.customerName),code:String(q.customerCode)}])).values()].sort((a,b)=>a.name.localeCompare(b.name,'tr'));
 rows=rows.filter(q=>{
  const date=f.dateField==='QUOTE'?q.quoteDate:day(String(f.dateField==='CREATED'?q.created_at:q.updatedAt));
  return (!f.customerId||Number(q.customer_id)===f.customerId)&&(!f.from||date>=f.from)&&(!f.to||date<=f.to)&&(f.currency==='ALL'||q.currency===f.currency)&&(f.conversion==='ALL'||Boolean(q.converted_sale_id)===(f.conversion==='CONVERTED'))&&words.every(word=>q.searchText.includes(word))&&orderWords.every(word=>normalizeSearch(String(q.orderNumber||'')).includes(word));
 });
 const stats={all:rows.length,awaiting:rows.filter(q=>['SENT','WAITING'].includes(q.status)).length,accepted:rows.filter(q=>q.status==='ACCEPTED').length,converted:rows.filter(q=>q.status==='CONVERTED').length};
 rows=rows.filter(q=>f.status==='ALL'||f.status==='AWAITING'&&['SENT','WAITING'].includes(q.status)||q.status===f.status);
 rows.sort((a,b)=>{
  if(f.sort.startsWith('TOTAL')){if(a.totalTry===null)return b.totalTry===null?Number(b.id)-Number(a.id):1;if(b.totalTry===null)return -1;return (a.totalTry-b.totalTry)*(f.sort==='TOTAL_ASC'?1:-1)||Number(b.id)-Number(a.id);}
  if(f.sort.startsWith('CUSTOMER'))return String(a.customerName).localeCompare(String(b.customerName),'tr')*(f.sort==='CUSTOMER_ASC'?1:-1)||Number(b.id)-Number(a.id);
  if(f.sort.startsWith('UPDATED'))return String(a.updatedAt).localeCompare(String(b.updatedAt))*(f.sort==='UPDATED_ASC'?1:-1)||(Number(a.eventId)-Number(b.eventId))*(f.sort==='UPDATED_ASC'?1:-1);
  const key=(q:typeof a)=>f.dateField==='QUOTE'?q.quoteDate:String(f.dateField==='CREATED'?q.created_at:q.updatedAt);
  return key(a).localeCompare(key(b))*(f.sort==='DATE_ASC'?1:-1)||(Number(a.id)-Number(b.id))*(f.sort==='DATE_ASC'?1:-1);
 });
 const items=rows.map(({searchText,eventId,...q})=>{void searchText;void eventId;return q as unknown as QuoteListRow;});
 if(f.format==='CSV')return res.setHeader('Content-Disposition','attachment; filename="celmak-teklifler.csv"').type('text/csv; charset=utf-8').send(makeCsv(['Teklif','Şirket','Cari kodu','Cari','Ülke','Teklif tarihi','İlk oluşturulma (UTC)','Son işlem (UTC)','Geçerlilik','Durum','Revizyon','Para birimi','Toplam','TL karşılığı','Kalem sayısı','Bağlı sipariş','Hazırlayan'],items.map(q=>[q.number,q.company,q.customerCode,q.customerName,q.country,q.quoteDate,q.created_at,q.updatedAt,q.validUntil,quoteStatuses[q.status],q.current_revision,q.currency,q.total??'Miktar bekleniyor',q.totalTry??'',q.lineCount,q.orderNumber,q.preparedBy] as CsvCell[])));
 const total=items.length,page=Math.min(f.page,Math.max(1,Math.ceil(total/f.pageSize)));
 return res.json(f.withMeta?{items:items.slice((page-1)*f.pageSize,page*f.pageSize),total,page,pageSize:f.pageSize,stats,customers}:items);
}
