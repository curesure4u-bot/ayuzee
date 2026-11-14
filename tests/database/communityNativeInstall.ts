import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect } from 'vitest';
import { communityTablesFixture } from './community-fixture.mjs';
import { localSQL } from './localSupabase.mjs';
import { installCandidate, quote } from './programNativeFixture';
export async function communityNativeInstall(){
 const suspension=await installCandidate('phase1-suspension-consistency.sql','suspension_install','ayuzee_identity.professional_suspended(uuid)');
 const parts:string[]=[];await communityTablesFixture({exec:async(sql:string)=>{parts.push(sql);}});
 parts.push(await readFile('supabase/review-candidates/phase2-community-lifecycle.sql','utf8'));
 const fingerprint=createHash('sha256').update('community-native-assembly-v1\0'+parts.join('\0')).digest('hex');
 if(localSQL("SELECT to_regclass('local_verification.community_install') IS NOT NULL")==='t')expect(localSQL('SELECT fingerprint FROM local_verification.community_install WHERE singleton')).toBe(fingerprint);
 else{
  for(const name of ['feed_posts','feed_comments','feed_likes','feed_poll_votes','unified_notifications','community_reports'])expect(localSQL(`SELECT to_regclass('public.${name}') IS NULL`)).toBe('t');
  for(const name of ['public.update_feed_like_count()','public.update_feed_comment_count()','public.create_notification(uuid,text,text,text,text,text,text,text)','public.community_portal(text,jsonb)'])expect(localSQL(`SELECT to_regprocedure('${name}') IS NULL`)).toBe('t');
  localSQL('BEGIN;'+parts.map(sql=>sql.replace(/^BEGIN;\s*$/m,'').replace(/^COMMIT;\s*$/m,'')).join('\n;\n')+`;CREATE TABLE local_verification.community_install(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),fingerprint text NOT NULL);INSERT INTO local_verification.community_install(fingerprint)VALUES(${quote(fingerprint)});NOTIFY pgrst,'reload schema';COMMIT;`);
 }
 return{fingerprint,suspension};
}
