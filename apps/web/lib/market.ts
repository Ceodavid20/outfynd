import { Marketplace, DomainError } from '@outfynd/domain/server';
import { NextRequest } from 'next/server';
const globalMarket=globalThis as unknown as {marketplace?:Marketplace};
export const market=()=>globalMarket.marketplace??(globalMarket.marketplace=new Marketplace());
export const actor=(request:NextRequest)=>market().actor(request.cookies.get('outfynd_session')?.value);
export function originGuard(request:NextRequest){const origin=request.headers.get('origin');if(origin!==new URL(request.url).origin)throw new DomainError('This action requires a same-origin request.',403);}
export function rateLimit(key:string,max=180){const m=market(),now=m.now();const row=m.store.get<{count:number;until_at:string}>('SELECT * FROM rate_limits WHERE key=?',key);if(row&&row.until_at>now){if(row.count>=max)throw new DomainError('Too many requests. Try again in a minute.',429);m.store.run('UPDATE rate_limits SET count=count+1 WHERE key=?',key);}else m.store.run('INSERT OR REPLACE INTO rate_limits VALUES(?,?,?)',key,1,m.later(1/60));}
export function errorResponse(error:unknown){if(error instanceof DomainError)return Response.json({error:error.message},{status:error.status});return Response.json({error:error instanceof Error&&error.message.startsWith('Live integrations')?error.message:'Something went wrong. Your previous choices are safe; refresh and try again.'},{status:500});}
