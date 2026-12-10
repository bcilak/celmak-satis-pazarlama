import {DatabaseSync} from 'node:sqlite';
import {resolve} from 'node:path';
import {randomBytes,scryptSync} from 'node:crypto';

// Run after deploying/migrating the application. The password is supplied through
// the environment, never committed to source or printed in output.
const password=process.env.CELMAK_RESPONSIBLE_INITIAL_PASSWORD;
if(!password||password.length<10)throw new Error('CELMAK_RESPONSIBLE_INITIAL_PASSWORD en az 10 karakter olmalı.');
const db=new DatabaseSync(resolve(process.env.DATA_DIR||'data','celmak.db'));
db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
try{
 db.exec('BEGIN IMMEDIATE');
 const ids={};
 for(const profile of [{name:'Büşra',email:'busra@celmak.com',scope:'SPARE_PART'},{name:'Bülent',email:'bulent@celmak.com',scope:'FOREIGN'}]){
  const existing=db.prepare('SELECT id,role,responsibility_scope scope FROM users WHERE lower(email)=?').get(profile.email);
  if(existing){
   if(existing.role!=='SALES'||existing.scope!==profile.scope)throw new Error(`${profile.email} farklı bir hesap/profil olarak mevcut. Üzerine yazılmadı.`);
   ids[profile.scope]=existing.id;console.log(`${profile.email}: mevcut hesap ve parola korundu.`);continue;
  }
  const salt=randomBytes(16).toString('hex'),hash=`${salt}:${scryptSync(password,salt,64).toString('hex')}`;
  const result=db.prepare("INSERT INTO users (name,email,role,active,password_hash,password_changed_at,must_change_password,responsibility_scope) VALUES (?,?,'SALES',1,?,CURRENT_TIMESTAMP,1,?)").run(profile.name,profile.email,hash,profile.scope);
  ids[profile.scope]=Number(result.lastInsertRowid);
  db.prepare("INSERT INTO audit_logs (actor_id,action,entity_type,entity_id,new_value,correlation_id,actor_name,actor_email) VALUES (?,'USER_CREATED','user',?,?,?,'Hesap kurulumu','provisioning')").run(ids[profile.scope],String(ids[profile.scope]),JSON.stringify({name:profile.name,email:profile.email,responsibilityScope:profile.scope,mustChangePassword:true}),randomBytes(16).toString('hex'));
  console.log(`${profile.email}: oluşturuldu; ilk girişte parola değişikliği zorunlu.`);
 }
 // Assign historical, unassigned operations to the corresponding sole operator.
 db.prepare("UPDATE sales SET responsible_user_id=? WHERE responsible_user_id IS NULL AND customer_id IN (SELECT id FROM customers WHERE is_foreign=1)").run(ids.FOREIGN);
 db.prepare("UPDATE sales SET responsible_user_id=? WHERE responsible_user_id IS NULL AND order_kind='SPARE_PART'").run(ids.SPARE_PART);
 db.exec('COMMIT');
}catch(e){db.exec('ROLLBACK');throw e;}finally{db.close();}
