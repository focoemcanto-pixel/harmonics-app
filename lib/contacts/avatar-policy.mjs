// Shared contact identity. The object key is canonical, not a second profile.
export const AVATAR_BUCKET='contact-avatars';
export const AVATAR_MAX_BYTES=256*1024;
export const AVATAR_SIDE=512;
export const AVATAR_MIME='image/jpeg';
export const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export function contactAvatarPath(workspaceId,contactId){
  if(!UUID.test(String(workspaceId))||!UUID.test(String(contactId)))throw new Error('Invalid contact identity');
  return String(workspaceId).toLowerCase()+'/'+String(contactId).toLowerCase()+'/avatar.jpg';
}
export function exactEmailPattern(email){
  return String(email||'').trim().toLowerCase().replace(/[\\%_]/g,c=>'\\'+c);
}
export function ownAvatarContact(user,workspace,contacts){
  if(!user?.id||!user.email||!user.email_confirmed_at||workspace?.status!=='active'||!UUID.test(String(workspace?.id)))return null;
  const email=String(user.email).trim().toLowerCase();
  const eligible=(contacts||[]).filter(c=>c?.workspace_id===workspace.id&&c.is_active===true&&['musician','staff'].includes(c.contact_type)&&String(c.email||'').trim().toLowerCase()===email&&UUID.test(String(c.id)));
  return eligible.length===1?eligible[0]:null;
}
// Accept only a bounded, square baseline/progressive JPEG, not SVG, HTML or a claimed MIME.
// Client canvas re-encodes and strips source metadata. No EXIF/comment blocks accepted.
export function validAvatarJpeg(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length<20||bytes.length>AVATAR_MAX_BYTES||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)return false;
  let pos=2,frame=false;
  while(pos<bytes.length-2){
    if(bytes[pos++]!==255)return false;
    while(bytes[pos]===255)pos++;
    const marker=bytes[pos++];
    if(marker===0xd9||marker===0x00||marker===0xd8||marker===0xe1||marker===0xed||marker===0xfe)return false;
    if(pos+2>bytes.length)return false;
    const len=(bytes[pos]<<8)|bytes[pos+1],end=pos+len;
    if(len<2||end>bytes.length-2)return false;
    if(marker===0xc0||marker===0xc2){
      if(frame||len<11||bytes[pos+2]!==8)return false;
      const h=(bytes[pos+3]<<8)|bytes[pos+4],w=(bytes[pos+5]<<8)|bytes[pos+6],components=bytes[pos+7];
      if(w!==AVATAR_SIDE||h!==AVATAR_SIDE||![1,3].includes(components)||len!==8+3*components)return false;
      frame=true;
    }else if(marker>=0xc0&&marker<=0xcf&&![0xc4,0xcc].includes(marker))return false;
    if(marker===0xda)return frame&&len>=8&&end<bytes.length-2;
    pos=end;
  }
  return false;
}
export function avatarInitials(name){
  const words=String(name||'').trim().split(/\s+/).filter(Boolean);
  return words.length?((words[0][0]||'')+(words.length>1?words.at(-1)[0]:'')).toLocaleUpperCase('pt-BR'):'H';
}
