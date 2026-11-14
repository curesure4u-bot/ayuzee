import { z } from 'zod';
const amount=z.string().regex(/^[1-9][0-9]{0,9}$/).refine(v=>BigInt(v)<=1000000000n);
const binding=z.object({reference:z.string().uuid(),beneficiary_ref:z.string().regex(/^ben_fixture_[a-zA-Z0-9]{8,80}$/),amount_paise:amount,fee_paise:z.literal(0),currency:z.literal('INR')}).strict();
export const payoutObservation=binding.extend({transfer_id:z.string().regex(/^fixture_payout_[a-zA-Z0-9]{8,80}$/),state:z.enum(['paid','failed','pending','partial'])}).strict();
const lease=binding.extend({id:z.string().uuid(),lease_token:z.string().uuid(),reconcile:z.boolean()}).strict();
export type PayoutObservation=z.infer<typeof payoutObservation>;
export interface PayoutProvider{create(input:z.infer<typeof binding>):Promise<unknown>;find(reference:string):Promise<unknown|undefined>}
type Worker=(action:string,payload:Record<string,unknown>)=>Promise<{data:unknown;error:{code?:string}|null}>;
export function createPayoutService({worker,provider,enabled=false}:{worker:Worker;provider:PayoutProvider;enabled?:boolean}){
 async function request(action:string,payload:Record<string,unknown>){const r=await worker(action,payload);if(r.error)throw Error('Payout work could not be confirmed ('+(r.error.code??'unavailable')+').');return r.data;}
 async function run(id:string){
  if(!enabled)return{available:false,state:'unavailable' as const};z.string().uuid().parse(id);
  const r=await worker('claim',{id});if(r.error?.code==='P6003')return{available:true,state:'claimed_elsewhere' as const};if(r.error)throw Error('Current payout approval could not be checked.');
  const claim=lease.parse(r.data);if(claim.id!==id||claim.reference!==id)throw Error('Payout identity mismatch.');const token={id,lease_token:claim.lease_token};
  if(!claim.reconcile)z.object({send:z.literal(true)}).strict().parse(await request('mark_sent',token));
  let observed:unknown;
  try{observed=claim.reconcile?await provider.find(id):await provider.create(binding.parse({reference:id,beneficiary_ref:claim.beneficiary_ref,amount_paise:claim.amount_paise,fee_paise:claim.fee_paise,currency:claim.currency}));}
  catch{return{available:true,...z.object({state:z.literal('review_required')}).strict().parse(await request('uncertain',token))};}
  const result=payoutObservation.safeParse(observed);
  if(!result.success)return{available:true,...z.object({state:z.literal('review_required')}).strict().parse(await request('uncertain',token))};
  return{available:true,...z.object({state:z.enum(['paid','failed','submitted','review_required'])}).strict().parse(await request('observe',{...token,...result.data}))};
 }
 return{run,async sync(){if(!enabled)return{available:false,checked:0,blocked:0};const list=z.object({jobs:z.array(z.string().uuid()).max(20)}).strict().parse(await request('jobs',{}));let checked=0,blocked=0;for(const id of list.jobs){try{await run(id);checked++;}catch{blocked++;}}return{available:true,checked,blocked};}};
}
