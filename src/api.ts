import {businessApiPath} from "./businessFilters";
export class ApiError extends Error {
  status:number;
  data:unknown;
  constructor(message:string,status:number,data:unknown){super(message);this.name='ApiError';this.status=status;this.data=data;}
}
async function request(path:string, options?:RequestInit):Promise<Response> {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
  if(!options?.method || options.method === 'GET') {
    path=businessApiPath(path,typeof window==='undefined'?'':window.location?.search||'');
    const url=new URL(path,'http://local');
    const scope=typeof sessionStorage==='undefined' ? 'REAL' : sessionStorage.getItem('celmak-data-scope')||'REAL';
    if(scope!=='REAL'&&!url.searchParams.has('scope'))url.searchParams.set('scope',scope);
    path=url.pathname+url.search;
  }
  let response: Response
  try {
    response = await fetch(`${baseUrl}/api${path}`, {...options, credentials:'include', headers:{'content-type':'application/json',...(options?.headers||{})}})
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
  return response;
}
export async function api<T>(path:string, options?:RequestInit):Promise<T> {
  const response=await request(path,options);
  try{return await response.json() as T;}catch{throw new Error(`Sunucudan beklenmeyen yanıt alındı (${response.status}). Lütfen yeniden deneyin.`);}
}
export async function apiFile(path:string,options?:RequestInit):Promise<Blob> {
  const response=await request(path,options);
  if(!response.headers.get("content-type")?.includes("text/csv"))throw new Error("CSV dosyası alınamadı; tekrar deneyin.");
  return response.blob();
}
