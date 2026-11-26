export async function api<T>(path:string, options?:RequestInit):Promise<T> {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
  let response: Response
  try {
    response = await fetch(`${baseUrl}/api${path}`, {...options, credentials:'include', headers:{'content-type':'application/json',...(options?.headers||{})}})
  } catch(error) {
    if(error instanceof DOMException && error.name==='AbortError') throw error
    throw new Error('Sunucuya bağlanılamadı. Bağlantınızı kontrol edip yeniden deneyin. Kaydetme işlemi yaptıysanız tekrar göndermeden önce kaydın oluşup oluşmadığını kontrol edin.', { cause: error })
  }
  if(response.status===401&&!path.startsWith('/auth/'))window.dispatchEvent(new Event('celmak-session-expired'))
  let data: {message?:string}
  try { data=await response.json() } catch { throw new Error(`Sunucudan beklenmeyen yanıt alındı (${response.status}). Lütfen yeniden deneyin.`) }
  if(!response.ok)throw new Error(data.message||'İşlem tamamlanamadı.')
  return data as T
}
