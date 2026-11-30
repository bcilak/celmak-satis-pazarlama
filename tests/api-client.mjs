import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Module} from 'node:module';
import {resolve} from 'node:path';
const result=await build({entryPoints:['src/api.ts'],bundle:true,write:false,format:'cjs',platform:'node',define:{'import.meta.env':'{}'}});
const compiled=new Module(resolve('tests/api-client-render.cjs'));compiled.filename=resolve('tests/api-client-render.cjs');compiled.paths=Module._nodeModulePaths(process.cwd());compiled._compile(result.outputFiles[0].text,compiled.filename);
const {api,apiFile}=compiled.exports;
const originalFetch=globalThis.fetch;const originalWindow=globalThis.window;globalThis.window=new EventTarget();let expired=0;window.addEventListener('celmak-session-expired',()=>expired++);
try{
 let options;globalThis.fetch=async(url,request)=>{assert.equal(url,'/api/test');options=request;return new Response(JSON.stringify({ok:true}),{headers:{'content-type':'application/json'}});};
 assert.deepEqual(await api('/test',{headers:{'Idempotency-Key':'request-1'}}),{ok:true});assert.equal(options.credentials,'include');assert.equal(options.headers['Idempotency-Key'],'request-1');
 globalThis.fetch=async()=>new Response(JSON.stringify({message:'Session ended'}),{status:401,headers:{'content-type':'application/json'}});
 await assert.rejects(api('/test'),/Session ended/);assert.equal(expired,1);await assert.rejects(api('/auth/login'),/Session ended/);assert.equal(expired,1);
 globalThis.fetch=async()=>new Response('Tarih;Tutar\r\n2026-01-01;10',{headers:{'content-type':'text/csv;charset=utf-8'}});
 const file=await apiFile('/export');assert.ok(file instanceof Blob);assert.ok((await file.text()).includes('Tarih;Tutar'));
 globalThis.fetch=async()=>new Response(JSON.stringify({message:'No export permission'}),{status:403,headers:{'content-type':'application/json'}});
 await assert.rejects(apiFile('/export'),/No export permission/);
 globalThis.fetch=async()=>new Response('<html>login</html>',{headers:{'content-type':'text/html'}});
 await assert.rejects(apiFile('/export'),/CSV/);await assert.rejects(api('/test'),/beklenmeyen/);
 globalThis.fetch=async()=>{throw new TypeError('offline');};await assert.rejects(api('/test'),/Sunucuya/);
 globalThis.sessionStorage={getItem:()=> 'TEST'};
 globalThis.fetch=async(url)=>{assert.equal(url,'/api/sales?scope=TEST');return Response.json([]);};await api('/sales');
 globalThis.fetch=async(url)=>{assert.equal(url,'/api/account-activity?scope=ALL');return Response.json([]);};await api('/account-activity?scope=ALL');
 globalThis.fetch=async(url)=>{assert.equal(url,'/api/customers/1/test-status');return Response.json({});};await api('/customers/1/test-status',{method:'PUT',body:'{}'});
 delete globalThis.sessionStorage;
 const cancelled=new DOMException('cancelled','AbortError');globalThis.fetch=async()=>{throw cancelled;};await assert.rejects(api('/test'),error=>error===cancelled);
 console.log('PASS: JSON/file API responses, download errors, session expiry, credentials, offline and cancellation');
}finally{globalThis.fetch=originalFetch;if(originalWindow===undefined)delete globalThis.window;else globalThis.window=originalWindow;}
