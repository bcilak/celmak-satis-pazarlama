import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
export function backupDatabase(source,target) {
  if(!existsSync(source))throw new Error('Kaynak veritabanı bulunamadı. DATA_DIR yolunu kontrol edin.');
  if(existsSync(target))throw new Error('Hedef dosya zaten var; mevcut yedeğin üzerine yazılmadı.');
  mkdirSync(dirname(target),{recursive:true});
  const db=new DatabaseSync(source);
  try { db.prepare('VACUUM INTO ?').run(target); } finally { db.close(); }
  const copy=new DatabaseSync(target,{readOnly:true});
  try { const result=copy.prepare('PRAGMA integrity_check').get();if(Object.values(result)[0]!=='ok')throw new Error('Yedek bütünlük kontrolünden geçemedi.'); } finally {copy.close();}
  return target;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
  const data=process.env.DATA_DIR?resolve(process.env.DATA_DIR):resolve(root,'data');
  const stamp=new Date().toISOString().replace(/[:.]/g,'-');
  const target=process.argv[2]?resolve(process.argv[2]):resolve(data,'backups',`celmak-${stamp}.db`);
  try{console.log(`Yedek doğrulandı: ${backupDatabase(resolve(data,'celmak.db'),target)}`);}catch(error){console.error(error instanceof Error?error.message:error);process.exitCode=1;}
}
