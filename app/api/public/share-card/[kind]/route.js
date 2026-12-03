import { ImageResponse } from 'next/og';
import { SHARE_CARDS, shareCard } from '@/lib/share/preview.mjs';
export const dynamic='force-static';
export const dynamicParams=false;
export function generateStaticParams(){return Object.keys(SHARE_CARDS).map(kind=>({kind}));}
export async function GET(_request,{params}){
  const {kind}=await params,card=shareCard(kind);
  if(!card)return new Response('Not found',{status:404});
  return new ImageResponse(
    <div style={{width:'100%',height:'100%',display:'flex',flexDirection:'column',justifyContent:'space-between',background:'linear-gradient(115deg,#151024,#34204b)',color:'#fff',padding:'68px 74px'}}>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
        <div style={{fontSize:42,fontWeight:700,letterSpacing:-1}}>Harmonics</div>
        <div style={{display:'flex',border:'1px solid #796b93',borderRadius:32,padding:'12px 22px',fontSize:19,fontWeight:600,color:card.accent,letterSpacing:2}}>{card.eyebrow}</div>
      </div>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
        <div style={{display:'flex',flexDirection:'column',fontSize:76,lineHeight:1.05,fontWeight:700,letterSpacing:-3}}><div>{card.headline}</div><div style={{color:card.accent}}>{card.second}</div></div>
        <div style={{display:'flex',alignItems:'center',justifyContent:'center',width:190,height:190,borderRadius:95,border:'2px solid #796b93',fontSize:108,color:card.accent}}>{card.mark}</div>
      </div>
      <div style={{display:'flex',fontSize:25,color:'#e0d6f0'}}>{card.description}</div>
    </div>,
    {width:1200,height:630,headers:{'Cache-Control':'public, max-age=86400, stale-while-revalidate=604800'}}
  );
}
