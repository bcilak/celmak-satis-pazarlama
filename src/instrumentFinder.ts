export function instrumentScope(params:URLSearchParams):string {
  return params.get("filtre") || (params.get("ara")||params.get("siparis")?"ALL":"ACTION");
}
export function updateInstrumentFinder(params:URLSearchParams,name:string,value:string):URLSearchParams {
  const next=new URLSearchParams(params);
  if(value)next.set(name,value);else next.delete(name);
  if(name==="ara")next.delete("siparis");
  return next;
}
