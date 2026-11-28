import {useCallback,useEffect,useState} from "react";
import {api} from "./api";
/** Keep results tied to their request so a late response cannot display a different record. */
export function useRemoteResource<T>(path:string|null) {
  const [revision,setRevision]=useState(0);
  const key=`${path}#${revision}`;
  const [result,setResult]=useState<{key:string;data:T|null;error:string}>({key:"",data:null,error:""});
  const reload=useCallback(()=>setRevision(value=>value+1),[]);
  useEffect(()=>{
    if(!path)return;
    const controller=new AbortController();
    api<T>(path,{signal:controller.signal}).then(data=>{if(!controller.signal.aborted)setResult({key,data,error:""});}).catch(error=>{if(!controller.signal.aborted)setResult({key,data:null,error:error instanceof Error?error.message:"Kayıt yüklenemedi."});});
    return()=>controller.abort();
  },[path,key]);
  return {data:path&&result.key===key?result.data:null,error:path&&result.key===key?result.error:"",loading:!!path&&result.key!==key,reload};
}
