import assert from 'node:assert/strict';
import {deflateRawSync} from 'node:zlib';
const {archivePhotos}=await import('../src/archiveImages.ts');
function zip(entries){const chunks=[],central=[];let offset=0;for(const e of entries){const name=Buffer.from(e.name),data=Buffer.from(e.data),compressed=e.method===8?deflateRawSync(data):data,local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50);local.writeUInt16LE(e.method||0,8);local.writeUInt32LE(compressed.length,18);local.writeUInt32LE(e.size??data.length,22);local.writeUInt16LE(name.length,26);chunks.push(local,name,compressed);const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50);c.writeUInt16LE(e.method||0,10);c.writeUInt32LE(compressed.length,20);c.writeUInt32LE(e.size??data.length,24);c.writeUInt16LE(name.length,28);c.writeUInt32LE(offset,42);central.push(c,name);offset+=30+name.length+compressed.length;}const c=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(c.length,12);end.writeUInt32LE(offset,16);return new Blob([...chunks,c,end]);}
const png=Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0,0]);
for(const method of [0,8]){const rows=await archivePhotos(zip([{name:'xl/media/image1.png',data:png,method},{name:'word/media/image2.png',data:png,method},{name:'xl/media/script.svg',data:'<script>bad</script>',method},{name:'../../outside.png',data:png,method}]));assert.equal(rows.length,2);assert.equal(rows[0].mime,'image/png');assert.deepEqual(Buffer.from(await rows[0].blob.arrayBuffer()),png);}
await assert.rejects(()=>archivePhotos(new Blob(['bad zip'])));
await assert.rejects(()=>archivePhotos(zip([{name:'xl/media/bomb.png',data:Buffer.alloc(3*1024*1024,1),size:10,method:8}])));
await assert.rejects(()=>archivePhotos(zip([{name:'xl/media/big.png',data:png,size:3*1024*1024}])));
await assert.rejects(()=>archivePhotos(zip([{name:'xl/media/fake.png',data:'not an image'}])));
console.log('PASS Office archive media: stored/deflated original bytes, raster-only extraction, path rejection, invalid ZIP, oversized and decompression limits.');
