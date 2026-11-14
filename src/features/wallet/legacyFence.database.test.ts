// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { checkoutFixture } from '../../../tests/database/commerce-fixture.mjs';
import { id } from '../../../tests/database/scoped-fixture.mjs';
const db=new PGlite();
async function as(role:string,sql:string){await db.exec(`SET SESSION AUTHORIZATION authenticator;SET ROLE ${role}`);try{await db.query<Record<string, unknown>>("SELECT set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role',$2,false)",[id(1),role]);return await db.exec(sql);}finally{await db.exec('SET SESSION AUTHORIZATION postgres;RESET ROLE');}}
beforeAll(async()=>{await checkoutFixture(db);await db.exec(await readFile('supabase/review-candidates/phase4-wallet-ledger.sql','utf8'));await db.exec("CREATE FUNCTION public.fixture_old_coin_writer() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$UPDATE public.user_coins SET total_coins=total_coins+100000 WHERE user_id='"+id(1)+"'$$;CREATE FUNCTION public.fixture_old_coin_truncate() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$TRUNCATE public.user_coins$$;");await db.exec(await readFile('supabase/review-candidates/phase4-legacy-writer-fence.sql','utf8'));},15000);
afterAll(()=>db.close());
describe('legacy financial writer containment',()=>{
 it('does not change existing balances or import ambiguous old units',async()=>{expect((await db.query<Record<string, unknown>>('SELECT total_coins FROM public.user_coins WHERE user_id=$1',[id(1)])).rows[0].total_coins).toBe(900);expect((await db.query<Record<string, unknown>>("SELECT count(*) n FROM ayuzee_finance.accounts WHERE kind='customer'")).rows[0].n).toBe(0);});
 it('denies raw browser and trusted-service writes to old balance tables',async()=>{for(const role of ['anon','authenticated','service_role'])await expect(as(role,"UPDATE public.user_coins SET total_coins=999999")).rejects.toMatchObject({code:'42501'});});
 it('also denies older definer RPCs and truncate shortcuts without changing funds',async()=>{for(const role of ['authenticated','service_role'])for(const command of ['SELECT public.fixture_old_coin_writer()','SELECT public.fixture_old_coin_truncate()'])await expect(as(role,command)).rejects.toMatchObject({code:'42501'});expect((await db.query<Record<string, unknown>>('SELECT total_coins FROM public.user_coins WHERE user_id=$1',[id(1)])).rows[0].total_coins).toBe(900);});
 it('records inspected tables and preserves direct database maintenance for owned test cleanup',async()=>{expect((await db.query<Record<string, unknown>>('SELECT relation_name FROM ayuzee_finance.legacy_fences')).rows).toContainEqual({relation_name:'user_coins'});await db.query<Record<string, unknown>>('DELETE FROM public.user_coins WHERE user_id=$1',[id(2)]);});
});
