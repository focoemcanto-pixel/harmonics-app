import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {clean} from './session.mjs';
export const digestMaterial=body=>createHash('sha256').update(String(body||'').trim()).digest('hex');
export function signingSecret(env){
 const secret=env.LIVE_AUTHORIZED_CATALOG_SIGNING_SECRET;
 return typeof secret==='string'&&secret.length>=32?secret:null;
}
const hmac=(encoded,secret)=>createHmac('sha256',secret).update(encoded).digest();
export function issueSourceReceipt(candidate,scope,secret,now=Date.now()){
 if(!secret)throw Error('Fonte sem assinatura de procedência.');
 const claim={v:1,workspaceId:scope.workspaceId,eventId:scope.eventId,userId:scope.userId,trackId:candidate.trackId,kind:candidate.kind,source:clean(candidate.source,400),evidence:clean(candidate.rightsEvidence,1000),digest:digestMaterial(candidate.body),issuedAt:now,expiresAt:now+86400000};
 const encoded=Buffer.from(JSON.stringify(claim)).toString('base64url');
 return encoded+'.'+hmac(encoded,secret).toString('base64url');
}
export function verifySourceReceipt(receipt,scope,secret,body,now=Date.now()){
 if(typeof receipt!=='string'||receipt.length>7000||!secret)throw Error('Procedência inválida. Consulte a fonte novamente.');
 const parts=receipt.split('.');
 if(parts.length!==2||!parts.every(p=>/^[A-Za-z0-9_-]+$/.test(p)))throw Error('Procedência inválida.');
 const expected=hmac(parts[0],secret),actual=Buffer.from(parts[1],'base64url');
 if(actual.length!==expected.length||!timingSafeEqual(expected,actual))throw Error('Procedência inválida.');
 let c;try{c=JSON.parse(Buffer.from(parts[0],'base64url').toString('utf8'));}catch{throw Error('Procedência inválida.');}
 if(c.v!==1||c.workspaceId!==scope.workspaceId||c.eventId!==scope.eventId||c.userId!==scope.userId||c.trackId!==scope.trackId||c.kind!==scope.kind||!Number.isFinite(c.expiresAt)||c.expiresAt<now||c.issuedAt>now||!c.source||!c.evidence||!c.digest)throw Error('Procedência expirada ou incompatível. Consulte a fonte novamente.');
 return {type:'authorized_catalog',source:c.source,evidence:c.evidence,source_digest:c.digest,approved_digest:digestMaterial(body),edited_at_approval:c.digest!==digestMaterial(body),authorized_storage_attested:true,approved_at:new Date(now).toISOString(),approved_by:scope.userId};
}
export function declaredProvenance(item,userId,now=Date.now()){
 return {type:'user_declared',source:clean(item.source,400)||'Material próprio',authorized_storage_attested:true,approved_at:new Date(now).toISOString(),approved_by:userId,approved_digest:digestMaterial(item.body)};
}
