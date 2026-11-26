import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';
export function createLocalFetch(app) {
 return async (url,options={})=>new Promise((resolve,reject)=>{
  const socket=new Duplex({read(){},write(_chunk,_encoding,callback){callback();}});
  const req=new IncomingMessage(socket);
  req.method=options.method||'GET';req.url=new URL(url).pathname+new URL(url).search;
  req.headers=Object.fromEntries(Object.entries(options.headers||{}).map(([k,v])=>[k.toLowerCase(),v]));
  if(options.body!==undefined)req.headers['content-length']=String(Buffer.byteLength(options.body));
  const res=new ServerResponse(req);res.assignSocket(socket);
  const chunks=[];const write=res.write.bind(res),end=res.end.bind(res);
  res.write=(chunk,...args)=>{if(chunk)chunks.push(Buffer.from(chunk));return write(chunk,...args);};
  res.end=(chunk,...args)=>{if(chunk)chunks.push(Buffer.from(chunk));return end(chunk,...args);};
  res.on('finish',()=>{const headers=new Headers();for(const [key,value] of Object.entries(res.getHeaders()))for(const v of Array.isArray(value)?value:[value])headers.append(key,String(v));resolve(new Response(Buffer.concat(chunks),{status:res.statusCode,headers}));socket.destroy();});
  res.on('error',reject);req.on('error',reject);
  app.handle(req,res);
  if(options.body!==undefined)req.push(options.body);req.push(null);
 });
}
