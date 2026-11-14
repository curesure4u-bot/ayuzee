import { readFile } from 'node:fs/promises';
import { professionalFixture } from './professional-fixture.mjs';
import { id } from './scoped-fixture.mjs';
const read = path => readFile(new URL('../../'+path,import.meta.url),'utf8');
export async function programFixture(db){
 await professionalFixture(db);
 for(const path of ['phase1-operation-authority.sql','phase1-scoped-authority-lifecycle.sql','phase1-suspension-consistency.sql','phase4-wallet-ledger.sql','phase4-learning-rewards.sql'])await db.exec(await read('supabase/review-candidates/'+path));
}
export async function programActor(db,n,role,run,aal='aal1'){
 await db.exec(`SET SESSION AUTHORIZATION authenticator;SET ROLE ${role}`);
 try{await db.query("SELECT set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role',$2,false),set_config('request.jwt.claims',$3,false)",[n?id(n):'',role,JSON.stringify({role,sub:n?id(n):'',aal,session_id:n?'10000000-0000-4000-8000-'+String(n).padStart(12,'0'):null})]);return await run();}
 finally{await db.exec("SET SESSION AUTHORIZATION postgres;RESET ROLE;SELECT set_config('request.jwt.claim.sub','',false),set_config('request.jwt.claim.role','',false),set_config('request.jwt.claims','',false)");}
}
