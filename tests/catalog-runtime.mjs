import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const folder=mkdtempSync(join(tmpdir(),'celmak-catalog-runtime-'));
try{
 const code=`await import('./dist-server/index.js');const {DatabaseSync}=await import('node:sqlite');const {resolve}=await import('node:path');const db=new DatabaseSync(resolve(process.env.DATA_DIR,'celmak.db'),{readOnly:true});const r=db.prepare('SELECT COUNT(*) photos,COUNT(DISTINCT product_id) products FROM product_photos').get();console.log('CATALOG_RUNTIME:'+JSON.stringify(r));db.close();process.exit(0);`;
 const result=spawnSync(process.execPath,['--input-type=module','-e',code],{encoding:'utf8',windowsHide:true,timeout:30000,env:{...process.env,DATA_DIR:folder,NODE_ENV:'production',BOOTSTRAP_PASSWORD:'CatalogRuntimeTest!2026',CELMAK_IN_PROCESS_TEST:'true'}});
 assert.equal(result.status,0,result.stderr);const marker=result.stdout.split('\n').find(s=>s.startsWith('CATALOG_RUNTIME:'));assert.ok(marker,result.stdout);const counts=JSON.parse(marker.slice('CATALOG_RUNTIME:'.length));assert.equal(counts.products,110);assert.equal(counts.photos,116);
 console.log('PASS built production runtime: private catalogue assets load from dist-server, seed 116 images for 110 products, and need no original Office files or Windows converter.');
}finally{rmSync(folder,{recursive:true,force:true});}
