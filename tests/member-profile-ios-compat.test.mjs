import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeAvatarJpeg,validAvatarJpeg,AVATAR_MAX_BYTES} from '../lib/contacts/avatar-policy.mjs';
import {validateAvatarFile} from '../lib/contacts/avatar-image.mjs';
import {memberAvailabilityEnabled} from '../lib/contacts/availability-config.mjs';
function jpeg({width=512,metadata=false,late=false}={}){
  const app=[255,225,0,8,69,120,105,102,0,0],comment=[255,254,0,4,1,2];
  return Uint8Array.from([255,216,...(metadata?app:[]),255,192,0,11,8,2,0,width>>8,width&255,1,1,17,0,255,218,0,8,1,1,0,0,63,0,1,255,0,2,...(late?comment:[]),255,217]);
}
test('normalizer strips metadata before and after scan, preserving coding bytes',()=>{
  const clean=jpeg();const src=jpeg({metadata:true,late:true});
  assert.equal(validAvatarJpeg(src),false);
  assert.deepEqual(normalizeAvatarJpeg(src),clean);
  assert.equal(validAvatarJpeg(normalizeAvatarJpeg(src)),true);
});
test('rejects oversized, truncated, appended payload and wrong resolution',()=>{
  assert.equal(normalizeAvatarJpeg(new Uint8Array(AVATAR_MAX_BYTES+1)),null);
  assert.equal(normalizeAvatarJpeg(jpeg().slice(0,-2)),null);
  assert.equal(normalizeAvatarJpeg(jpeg({width:800})),null);
  assert.equal(normalizeAvatarJpeg(Uint8Array.from([...jpeg(),1,2,255,217])),null);
  assert.equal(normalizeAvatarJpeg(Uint8Array.from([60,104,116,109,108,62])),null);
});
test('iPhone HEIC and photos with omitted MIME recognized, SVG and excess size denied',()=>{
  for(const file of [{type:'image/heic',name:'IMG.HEIC',size:100},{type:'',name:'IMG.HEIC',size:100},{type:'application/octet-stream',name:'photo.jpg',size:100}])assert.doesNotThrow(()=>validateAvatarFile(file));
  assert.throws(()=>validateAvatarFile({type:'image/svg+xml',name:'x.svg',size:100}));
  assert.throws(()=>validateAvatarFile({type:'image/jpeg',name:'x.jpg',size:21*1024*1024}));
});
test('shared release config supports an explicit emergency disable and local opt-in',()=>{
  const old=process.env.NEXT_PUBLIC_MEMBER_AVAILABILITY_ENABLED,node=process.env.NODE_ENV;
  try{
    delete process.env.NEXT_PUBLIC_MEMBER_AVAILABILITY_ENABLED;process.env.NODE_ENV='production';assert.equal(memberAvailabilityEnabled(),true);
    process.env.NEXT_PUBLIC_MEMBER_AVAILABILITY_ENABLED='0';assert.equal(memberAvailabilityEnabled(),false);
    process.env.NODE_ENV='test';process.env.NEXT_PUBLIC_MEMBER_AVAILABILITY_ENABLED='1';assert.equal(memberAvailabilityEnabled(),true);
    delete process.env.NEXT_PUBLIC_MEMBER_AVAILABILITY_ENABLED;assert.equal(memberAvailabilityEnabled(),false);
  }finally{if(old===undefined)delete process.env.NEXT_PUBLIC_MEMBER_AVAILABILITY_ENABLED;else process.env.NEXT_PUBLIC_MEMBER_AVAILABILITY_ENABLED=old;if(node===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=node;}
});
