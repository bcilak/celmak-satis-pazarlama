/** Entity selections belong to the old scope; reusable search/date filters may remain. */
export function scopeNavigationHref(href:string):string{
 const url=new URL(href);
 for(const key of ['scope','customerId','scheduleId','kayit','saleId','kopya','siparis','page','sayfa'])url.searchParams.delete(key);
 return url.toString();
}
