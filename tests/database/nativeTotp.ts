import { createHmac } from 'node:crypto';
// Synthetic local authenticator only. Never persist or print the shared secret.
export function nativeTotp(secret:string){
 let bits='';for(const char of secret.replace(/=+$/,'')){const index='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(char);if(index<0)throw Error('Invalid authenticator secret');bits+=index.toString(2).padStart(5,'0');}
 const key=Buffer.from((bits.match(/.{8}/g)??[]).map(part=>parseInt(part,2))),time=Buffer.alloc(8);time.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const mac=createHmac('sha1',key).update(time).digest(),offset=mac[mac.length-1]&15;
 return String((mac.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,'0');
}
