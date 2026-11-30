import { useCallback, useEffect, useRef, useState } from 'react';
import { useBeforeUnload, useBlocker } from 'react-router-dom';
export function useUnsavedChanges(){
 const [dirty,setDirty]=useState(false);const permitted=useRef(false);
 const markDirty=useCallback(()=>{permitted.current=false;setDirty(true);},[]);
 const allowLeave=useCallback(()=>{permitted.current=true;setDirty(false);},[]);
 const blocker=useBlocker(useCallback(({currentLocation,nextLocation})=>dirty&&!permitted.current&&(currentLocation.pathname!==nextLocation.pathname||currentLocation.search!==nextLocation.search),[dirty]));
 useBeforeUnload(useCallback((event)=>{if(dirty&&!permitted.current){event.preventDefault();event.returnValue='';}},[dirty]));
 useEffect(()=>{const beforeLogout=(event:Event)=>{if(dirty&&!permitted.current&&!window.confirm('Kaydedilmemiş form değişiklikleriniz var. Kaydetmeden çıkış yapmak istiyor musunuz?'))event.preventDefault();};window.addEventListener('celmak-before-logout',beforeLogout);return ()=>window.removeEventListener('celmak-before-logout',beforeLogout);},[dirty]);
 useEffect(()=>{
  const beforeScopeChange=(event:Event)=>{
   if(event.defaultPrevented||!dirty||permitted.current)return;
   if(!window.confirm('Kaydedilmemiş değişiklikleriniz var. Veri kapsamını değiştirirseniz bu değişiklikler kaybolacak. Devam etmek istiyor musunuz?'))event.preventDefault();
   else (event as CustomEvent<{allow:(()=>void)[]}>).detail?.allow.push(()=>{permitted.current=true;});
  };
  window.addEventListener('celmak-before-scope-change',beforeScopeChange);
  return()=>window.removeEventListener('celmak-before-scope-change',beforeScopeChange);
 },[dirty]);
 return {dirty,markDirty,allowLeave,blocker};
}
export type UnsavedGuard=ReturnType<typeof useUnsavedChanges>;
