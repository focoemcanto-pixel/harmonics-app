import { AVATAR_MAX_BYTES, AVATAR_MIME, AVATAR_SIDE } from './avatar-policy.mjs';
import {avatarCrop} from './avatar-crop.mjs';
const MAX_INPUT=20*1024*1024;
export function validateAvatarFile(file){
  if(!file||!file.type.startsWith('image/')||file.size>MAX_INPUT)throw Error('Escolha uma imagem de até 20 MB.');
}
export async function prepareContactAvatar(file,crop={}){
  if(!file||!file.type.startsWith('image/')||file.size>MAX_INPUT)throw Error('Escolha uma imagem de até 20 MB.');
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
      if(blob&&blob.type===AVATAR_MIME&&blob.size<=AVATAR_MAX_BYTES)return blob;
    }
    throw Error('Não foi possível compactar a foto. Escolha outra imagem.');
  }finally{URL.revokeObjectURL(src);}
}
