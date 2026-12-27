import type {OrderMarket} from './orderMarket';
const labels:Record<OrderMarket,string>={ALL:'Tüm cariler',DOMESTIC:'Yurt içi sipariş',FOREIGN:'Yurt dışı sipariş'};
export function OrderMarketTabs({value,onChange,counts,foreignOnly=false,domesticOnly=false,locked=false}:{value:OrderMarket;onChange:(value:OrderMarket)=>void;counts?:Record<OrderMarket,number>;foreignOnly?:boolean;domesticOnly?:boolean;locked?:boolean}){
 return <nav className="order-market-tabs no-print" aria-label="Sipariş bölgesi">{(Object.keys(labels) as OrderMarket[]).filter(m=>domesticOnly?m==='DOMESTIC':!foreignOnly||m==='FOREIGN').map(m=><button key={m} type="button" className={m===value?'active':''} aria-pressed={m===value} disabled={locked&&m!==value} onClick={()=>onChange(m)}>{labels[m]}{counts&&<small>{counts[m]} cari</small>}</button>)}</nav>
}
