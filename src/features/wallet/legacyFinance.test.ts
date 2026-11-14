import { describe, expect, it, vi } from 'vitest';
vi.mock('../accounts/accountService',()=>({accountStore:{getSnapshot:()=>({session:null})}}));
import { legacyFinanceClient } from './legacyFinance';
import { earnXP, earnCoins, spendCoins, updateStreak } from '@/services/beyondGamification';
describe('historical browser finance calls cannot award or spend',()=>{
 it('does not expose a real financial transport or invent a successful write',()=>{expect(Object.isFrozen(legacyFinanceClient)).toBe(true);expect(()=>legacyFinanceClient.from()).toThrow(/unavailable/);expect(()=>legacyFinanceClient.rpc()).toThrow(/unavailable/);});
 it('rejects fabricated reward/spend/streak calls before issuing requests',async()=>{const original=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;throw Error('unexpected financial request');};try{for(const action of [()=>earnXP('foreign-user',999999,'forged'),()=>earnCoins('foreign-user',999999,'forged'),()=>spendCoins('foreign-user',1,'forged'),()=>updateStreak('foreign-user','learning')])await expect(action()).rejects.toMatchObject({code:'FEATURE_PREVIEW'});expect(calls).toBe(0);}finally{globalThis.fetch=original;}});
});
