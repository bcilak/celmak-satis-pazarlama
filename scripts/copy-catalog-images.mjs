import {cpSync,mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const source=fileURLToPath(new URL('../server/catalog-images/',import.meta.url));
const target=fileURLToPath(new URL('../dist-server/catalog-images/',import.meta.url));
const manifest=JSON.parse(readFileSync(resolve(source,'manifest.json'),'utf8'));mkdirSync(target,{recursive:true});
for(const file of new Set(['manifest.json',...manifest.map(row=>row.file)])){
 if(file!=='manifest.json'&&!/^[a-f0-9]{64}\.(png|jpeg|jpg)$/.test(file))throw new Error('Invalid catalogue asset path');
 cpSync(resolve(source,file),resolve(target,file));
}
console.log(`Catalogue assets copied: ${new Set(manifest.map(row=>row.file)).size} images.`);
