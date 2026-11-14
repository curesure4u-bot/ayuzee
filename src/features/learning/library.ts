import { z } from 'zod';
import { isAccountRole } from '../access/roles';
export const libraryItem=z.object({id:z.string().uuid(),resource_id:z.string().uuid(),title:z.string().min(3).max(160),kind:z.enum(['course','download','membership']),expires_at:z.string().datetime({offset:true}),available:z.boolean()}).strict();
export const libraryPage=z.object({items:z.array(libraryItem).max(20),hasMore:z.boolean()}).strict();
export type LibraryPage=z.infer<typeof libraryPage>;
export interface LibrarySource{list(page:number,signal?:AbortSignal):Promise<LibraryPage>;download(id:string,signal?:AbortSignal):Promise<Blob>}
export function createLibrarySource(transport:(payload:Record<string,unknown>,signal?:AbortSignal)=>Promise<{data:unknown;error:unknown}>,workspace:string,download?:(id:string,workspace:string,signal?:AbortSignal)=>Promise<Blob>):LibrarySource{
 function check(signal?:AbortSignal){if(!isAccountRole(workspace))throw Error('Your library workspace could not be verified.');if(signal?.aborted)throw new DOMException('Cancelled','AbortError');}
 return{async list(page,signal){check(signal);z.number().int().min(1).max(1000).parse(page);const result=await transport({workspace,page},signal);check(signal);if(result.error)throw Error('Your library could not be checked. Retry or return to your account.');return libraryPage.parse(result.data);},async download(id,signal){check(signal);z.string().uuid().parse(id);if(!download)throw Error('Private downloads are unavailable in this preview.');const file=await download(id,workspace,signal);check(signal);if(file.size<1||file.size>5242880||!['application/pdf','image/png','image/jpeg'].includes(file.type))throw Error('The private file could not be verified.');return file;}};
}
