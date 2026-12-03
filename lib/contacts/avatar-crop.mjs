// Normalized offsets run from 0 (left/top) to 1 (right/bottom).
export function avatarCrop(width,height,zoom=1,x=.5,y=.5){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('Dimensões inválidas');
  const clamp=v=>Math.max(0,Math.min(1,Number.isFinite(v)?v:.5));
  const scale=Math.max(1,Math.min(4,Number.isFinite(zoom)?zoom:1));
  const size=Math.min(width,height)/scale;
  return {size,x:(width-size)*clamp(x),y:(height-size)*clamp(y)};
}
