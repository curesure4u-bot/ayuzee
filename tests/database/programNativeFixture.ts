import { readFile } from 'node:fs/promises';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { localSQL, localConfig, localClient } from './localSupabase.mjs';
export const quote=(s:string)=>"'"+s.replaceAll("'","''")+"'";
export async function installCandidate(file:string,manifest:string,relation:string){
 if(!/^[a-z_]+$/.test(manifest)||!/^ayuzee_[a-z]+\.[a-z_]+(?:\((?:uuid|jsonb,text|text,jsonb)\))?$/.test(relation)||!/^phase[0-9]-[a-z-]+\.sql$/.test(file))throw Error('Invalid local install manifest');
 const sql=await readFile('supabase/review-candidates/'+file,'utf8'),fingerprint=createHash('sha256').update(sql).digest('hex');
 if(localSQL(`SELECT to_regclass('local_verification.${manifest}') IS NOT NULL`)==='t')expect(localSQL(`SELECT fingerprint FROM local_verification.${manifest} WHERE singleton`)).toBe(fingerprint);
 else{expect(localSQL(`SELECT ${relation.includes('(')?'to_regprocedure':'to_regclass'}('${relation}') IS NULL`)).toBe('t');localSQL('BEGIN;'+sql.replace(/^BEGIN;\s*$/m,'').replace(/^COMMIT;\s*$/m,'')+`CREATE TABLE local_verification.${manifest}(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),fingerprint text NOT NULL);INSERT INTO local_verification.${manifest}(fingerprint) VALUES(${quote(fingerprint)});COMMIT;`);}
 return fingerprint;
}
export async function programNativeFixture(count=2){
 const config=localConfig(),admin=localClient(config,{service:true}),clients:Array<ReturnType<typeof localClient>>=[],users:string[]=[];
 for(let n=0;n<count;n++){const client=localClient(config),email='programme-'+randomUUID()+'@example.invalid',password=randomBytes(24).toString('base64url');const r=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{full_name:'Synthetic Local Programme Actor'}});expect(r.error).toBeNull();users.push(r.data.user.id);clients.push(client);expect((await client.auth.signInWithPassword({email,password})).error).toBeNull();}
 async function credit(userId:string,unit:'COIN'|'INR_PAISE',amount:number){const r=await admin.rpc('wallet_ledger_worker',{p_action:'register',p_payload:{user_id:userId,unit,amount,integration:'fixture_wallet',reference:randomUUID(),purpose:'fixture_credit'}});expect(r.error).toBeNull();expect((await admin.rpc('wallet_ledger_worker',{p_action:'post',p_payload:{event_id:r.data.event_id}})).error).toBeNull();}
 async function cleanup(){
  localSQL('UPDATE ayuzee_finance.policy SET enabled=false;UPDATE ayuzee_learning.quiz_policy SET enabled=false;UPDATE ayuzee_learning.access_policy SET enabled=false');
  if(users.length){const ids='ANY(ARRAY['+users.map(quote).join(',')+']::uuid[])';localSQL(`BEGIN;CREATE TEMP TABLE owned_program_events AS SELECT e.id FROM ayuzee_finance.events e JOIN ayuzee_finance.accounts a ON a.id=e.account_id WHERE a.owner_id=${ids};DELETE FROM ayuzee_finance.entries WHERE event_id IN(SELECT id FROM owned_program_events);DELETE FROM ayuzee_finance.journals WHERE event_id IN(SELECT id FROM owned_program_events);DELETE FROM ayuzee_finance.events WHERE id IN(SELECT id FROM owned_program_events);DELETE FROM ayuzee_finance.accounts WHERE owner_id=${ids};COMMIT;`);for(const id of users)expect((await admin.auth.admin.deleteUser(id)).error).toBeNull();}
  for(const client of [...clients,admin])client.auth.stopAutoRefresh();
 }
 return{admin,clients,users,credit,cleanup};
}
