// Explicit environment provisioning; never run during build or on a page request.
// Usage: node scripts/provision-contact-avatars.mjs --apply --project <project-ref>
// Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in this environment.
import { createClient } from '@supabase/supabase-js';
import { AVATAR_BUCKET, AVATAR_MAX_BYTES, AVATAR_MIME } from '../lib/contacts/avatar-policy.mjs';
const args=process.argv.slice(2),ref=args[args.indexOf('--project')+1];
const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!args.includes('--apply')||!args.includes('--project')||!ref||!url||!key||!(ref==='local'?['127.0.0.1','localhost'].includes(new URL(url).hostname):new URL(url).hostname===ref+'.supabase.co'))throw Error('Explicit matching project and --apply required.');
const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const existing=await db.storage.getBucket(AVATAR_BUCKET);
if(existing.data){
  const b=existing.data;
  if(b.public||Number(b.file_size_limit)!==AVATAR_MAX_BYTES||JSON.stringify(b.allowed_mime_types)!==JSON.stringify([AVATAR_MIME]))throw Error('Existing bucket differs; review manually, no mutation.');
}else{
  if(!/bucket not found|not found/i.test(String(existing.error?.message||'')))throw existing.error||Error('Bucket lookup failed.');
  const {error}=await db.storage.createBucket(AVATAR_BUCKET,{public:false,fileSizeLimit:AVATAR_MAX_BYTES,allowedMimeTypes:[AVATAR_MIME]});
  if(error)throw error;
}
const checked=await db.storage.getBucket(AVATAR_BUCKET);
if(checked.error||!checked.data||checked.data.public||Number(checked.data.file_size_limit)!==AVATAR_MAX_BYTES||JSON.stringify(checked.data.allowed_mime_types)!==JSON.stringify([AVATAR_MIME]))throw Error('Verification failed.');
console.log('Private avatar bucket verified.');
