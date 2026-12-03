import { AVATAR_MAX_BYTES, AVATAR_MIME, AVATAR_SIDE, normalizeAvatarJpeg } from './avatar-policy.mjs';
import {avatarCrop} from './avatar-crop.mjs';
const MAX_INPUT=20*1024*1024;
export function validateAvatarFile(file){
  const type=String(file?.type||'').toLowerCase();
  const ext=String(file?.name||'').toLowerCase().split('.').at(-1);
  const types=['image/jpeg','image/jpg','image/png','image/webp','image/heic','image/heif','image/heic-sequence','image/heif-sequence','image/avif','image/gif','image/tiff','image/bmp'];
  const extensions=['jpg','jpeg','png','webp','heic','heif','avif','gif','tif','tiff','bmp'];
  if(!file||!file.size||file.size>MAX_INPUT||!(types.includes(type)||((!type||type==='application/octet-stream')&&extensions.includes(ext))))throw Error('Selecione uma foto JPEG, PNG, HEIC ou outra imagem compatível de até 20 MB.');
}
export async function prepareContactAvatar(file,crop={}){
  validateAvatarFile(file);
  const src=URL.createObjectURL(file);
  try{
    const img=new Image();
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Não foi possível abrir a foto. Tente JPEG ou PNG.'));img.src=src;});
    const {naturalWidth:w,naturalHeight:h}=img;
    if(!w||!h||w*h>64e6)throw Error('Imagem grande demais para processar.');
    const canvas=document.createElement('canvas');canvas.width=canvas.height=AVATAR_SIDE;
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('Não foi possível preparar a foto neste dispositivo.');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,AVATAR_SIDE,AVATAR_SIDE);
    const {size,x,y}=avatarCrop(w,h,crop.zoom,crop.x,crop.y);
    ctx.drawImage(img,x,y,size,size,0,0,AVATAR_SIDE,AVATAR_SIDE);
    for(const quality of [.86,.72,.56,.4]){
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,AVATAR_MIME,quality));
      if(blob&&blob.type===AVATAR_MIME&&blob.size<=AVATAR_MAX_BYTES){
        const normalized=normalizeAvatarJpeg(new Uint8Array(await blob.arrayBuffer()));
        if(normalized)return new Blob([normalized],{type:AVATAR_MIME});
      }
    }
    throw Error('Não foi possível compactar a foto. Escolha outra imagem.');
  }finally{URL.revokeObjectURL(src);}
}
