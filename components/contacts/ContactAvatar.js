'use client';
import { useState } from 'react';
import { avatarInitials } from '@/lib/contacts/avatar-policy.mjs';

// Reusable by the contacts list, scale picker and authorized roster.
// The caller supplies an authorized image URL. No implicit public storage access.
export default function ContactAvatar({name,src,className='',label}){
  const [failed,setFailed]=useState('');
  return <div className={'relative grid shrink-0 place-items-center overflow-hidden rounded-full border border-violet-300/25 bg-[#30204d] text-violet-100 '+className} role="img" aria-label={label||'Foto de '+(name||'membro')}>
    {src&&failed!==src?<img src={src} alt="" decoding="async" onError={()=>setFailed(src)} className="h-full w-full object-cover"/>:<span aria-hidden="true" className="font-bold tracking-tight">{avatarInitials(name)}</span>}
  </div>;
}
