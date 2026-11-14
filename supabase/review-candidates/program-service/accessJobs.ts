import { z } from 'zod';
interface Result{data:unknown;error:{code?:string}|null}
// The caller supplies a trusted local/service transport. Disabled by default;
// no timer, scheduler, credential or hosted endpoint is created here.
export async function processAccessJobs(request:(action:string,payload:Record<string,unknown>)=>Promise<Result>,enabled=false){
 if(!enabled)return{available:false,completed:0,retry:0,review:0};
 const listed=await request('jobs',{});if(listed.error)throw Error('Access work could not be listed.');
 const jobs=z.object({jobs:z.array(z.string().uuid()).max(20)}).strict().parse(listed.data).jobs;let completed=0,retry=0,review=0;
 for(const id of jobs){const claimed=await request('claim_job',{id});if(claimed.error?.code==='P5803')continue;if(claimed.error)throw Error('Access work could not be claimed.');const lease=z.object({id:z.string().uuid(),lease_token:z.string().uuid()}).strict().parse(claimed.data);if(lease.id!==id)throw Error('Access lease does not match the job.');const result=await request('complete_job',lease);if(result.error)throw Error('Access outcome could not be confirmed; the durable lease will recover.');const state=z.object({state:z.enum(['done','queued','review_required'])}).strict().parse(result.data).state;if(state==='done')completed++;else if(state==='queued')retry++;else review++;}
 return{available:true,completed,retry,review};
}
