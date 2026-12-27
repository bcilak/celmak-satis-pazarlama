import {AsyncLocalStorage} from 'node:async_hooks';
export const changeContext=new AsyncLocalStorage<{reason:string|null;confirmed:boolean}>();
