import { AVATAR_BUCKET, AVATAR_MIME, contactAvatarPath } from './avatar-policy.mjs';

// Call only AFTER the caller has authorized access to this contact. Never expose
// service credentials or accept a caller-supplied Storage path.
export function contactAvatarStorage(db,contact){
  const path=contactAvatarPath(contact.workspace_id,contact.id);
  const bucket=db.storage.from(AVATAR_BUCKET);
  return {
    download:()=>bucket.download(path),
    upload:bytes=>bucket.upload(path,bytes,{contentType:AVATAR_MIME,cacheControl:'0',upsert:true}),
    remove:()=>bucket.remove([path]),
  };
}
