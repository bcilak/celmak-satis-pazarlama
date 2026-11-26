import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
export function useRemoteList<T>(path:string) {
 const [items,setItems]=useState<T[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [revision,setRevision]=useState(0);
 const reload=useCallback(()=>{setLoading(true);setError('');setRevision(x=>x+1);},[]);
 useEffect(()=>{let active=true;api<T[]>(path).then(data=>{if(active){setItems(data);setError('');}}).catch(e=>{if(active)setError(e instanceof Error?e.message:'Liste yüklenemedi.');}).finally(()=>{if(active)setLoading(false);});return ()=>{active=false;};},[path,revision]);
 return {items,loading,error,reload};
}
