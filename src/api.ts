import {confirmChange,type ChangeOptions} from "./changeConfirmationService";
import {businessApiPath} from "./businessFilters";
export class ApiError extends Error {
  status:number;
  data:unknown;
  constructor(message:string,status:number,data:unknown){super(message);this.name='ApiError';this.status=status;this.data=data;}
}
async function request(path:string, options?:ChangeOptions):Promise<Response> {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
  if(!options?.method || options.method === 'GET') {
    path=businessApiPath(path,typeof window==='undefined'?'':window.location?.search||'');
    const url=new URL(path,'http://local');
    if(url.searchParams.has("scope"))url.searchParams.set("scope","REAL");
    path=url.pathname+url.search;
  }
  // Company is explicit in navigation and requests; never store a shared global balance.
  if(typeof window!=='undefined'&&!path.startsWith('/auth/')){
    const selected=new URLSearchParams(window.location?.search||'').get('company');
    if(selected==='CELMAK'||selected==='CELPA'){const u=new URL(path,'http://local');if(!u.searchParams.has('company'))u.searchParams.set('company',selected);path=u.pathname+u.search;}
  }
  const changeReason=await confirmChange(path,options);
  if(changeReason){const headers=new Headers(options?.headers);headers.set("x-change-reason",encodeURIComponent(changeReason));headers.set("x-change-confirmed","true");options={...options,headers:Object.fromEntries(headers.entries())};}
  const {confirmationHandled:_handled,previewBefore:_previewBefore,...fetchOptions}=options||{};
  void _handled;void _previewBefore;
  let response: Response
  try {
    response = await fetch(`${baseUrl}/api${path}`, {...fetchOptions, credentials:'include', headers:{'content-type':'application/json',...(options?.headers||{})}})
  } catch(error) {
    if(error instanceof DOMException && error.name==='AbortError') throw error
    throw new Error('Sunucuya bağlanılamadı. Bağlantınızı kontrol edip yeniden deneyin. Kaydetme işlemi yaptıysanız tekrar göndermeden önce kaydın oluşup oluşmadığını kontrol edin.', { cause: error })
  }
  if(response.status===401&&!path.startsWith('/auth/'))window.dispatchEvent(new Event('celmak-session-expired'))
  if(!response.ok){
    let data:{message?:string};
    try{data=await response.json();}catch{throw new Error(`Sunucudan beklenmeyen yanıt alındı (${response.status}). Lütfen yeniden deneyin.`);}
    throw new ApiError(data.message||"İşlem tamamlanamadı.",response.status,data);
  }
  if(changeReason&&typeof window!=="undefined")window.dispatchEvent(new Event("celmak-record-changed"));
  return response;
}
export async function api<T>(path:string, options?:ChangeOptions):Promise<T> {
  const response=await request(path,options);
  try{return await response.json() as T;}catch{throw new Error(`Sunucudan beklenmeyen yanıt alındı (${response.status}). Lütfen yeniden deneyin.`);}
}
export async function apiFile(path:string,options?:ChangeOptions):Promise<Blob> {
  const response=await request(path,options);
  if(!response.headers.get("content-type")?.includes("text/csv"))throw new Error("CSV dosyası alınamadı; tekrar deneyin.");
  return response.blob();
}
