import {changeRows} from './changePresentation';
export type ChangeRequest={path:string;method:string;reason:string;rows:ReturnType<typeof changeRows>};
let handler:((request:ChangeRequest)=>Promise<string|null>)|undefined;
export function registerChangeConfirmation(next:typeof handler){handler=next;return ()=>{if(handler===next)handler=undefined;};}
export function needsChangeConfirmation(path:string,method:string){
 if(!/^\/(?:customers|sales|shipments|products|receipts|instruments|quotes|export-files|export-documents|export-settings|admin|approvals|reports\/doubtful|configuration)(?:\/|$|\?)/.test(path))return false;
 return ['PUT','PATCH','DELETE'].includes(method)||method==='POST'&&/\/(amendments|returns|reverse|decision|decide|status|responsibility|cancel|issue|revisions?|submit|movements|endorse|discount|orders)(?:\?|$)/.test(path);
}
export type ChangeOptions=RequestInit&{confirmationHandled?:boolean;previewBefore?:unknown};
export async function confirmChange(path:string,options?:ChangeOptions):Promise<string|undefined>{
 const method=(options?.method||'GET').toUpperCase();
 if(!needsChangeConfirmation(path,method)||typeof document==='undefined')return;
 let reason='';let rows:ReturnType<typeof changeRows>=[];try{const value=JSON.parse(String(options?.body||'{}'));rows=changeRows(options?.previewBefore??value.expected??{title:value.expectedTitle,status:value.expectedStatus},value);reason=typeof value.reason==='string'?value.reason:typeof value.note==='string'?value.note:'';}catch{/* Uploads have no JSON preview. */}
 if(options?.confirmationHandled&&reason.trim().length>=3)return reason.trim().slice(0,500);
 if(!handler)throw new Error('Değişiklik onayı hazırlanıyor. Lütfen yeniden deneyin.');
 const answer=await handler({path,method,reason,rows});
 if(answer===null)throw new Error('Değişiklik kaydedilmedi; işlemden vazgeçildi.');
 return answer;
}
