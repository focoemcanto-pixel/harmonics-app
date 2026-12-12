// Public preview catalog. Never accepts private event, person, workspace or token data.
export const SHARE_ORIGIN='https://app.bandaharmonics.com';
export const SHARE_CARDS=Object.freeze({
  cliente:{title:'Painel do cliente',description:'Acompanhe seu evento, repertório e preparativos.',eyebrow:'PORTAL DO CLIENTE',headline:'Seu evento,',second:'em harmonia.',accent:'#c8b2f2',mark:'♡'},
  membro:{title:'Harmonics Members',description:'Sua agenda, escalas, convites e repertórios.',eyebrow:'PORTAL DO MEMBRO',headline:'Sua música,',second:'sua equipe.',accent:'#bba3ff',mark:'♪'},
  repertorio:{title:'Repertório musical',description:'Confira as músicas e os detalhes do repertório.',eyebrow:'REPERTÓRIO MUSICAL',headline:'A trilha sonora',second:'do seu evento.',accent:'#e5c9aa',mark:'♫'},
  pdf:{title:'PDF do repertório',description:'Abra o documento musical do evento pelo Harmonics.',eyebrow:'DOCUMENTO MUSICAL',headline:'Repertório',second:'em PDF.',accent:'#e5c9aa',mark:'♫'},
  convite:{title:'Convite de escala',description:'Consulte seu convite no Harmonics.',eyebrow:'CONVITE DE ESCALA',headline:'A música',second:'nos conecta.',accent:'#bba3ff',mark:'♪'},
});
export function shareCard(kind){return typeof kind==='string'&&Object.hasOwn(SHARE_CARDS,kind)?SHARE_CARDS[kind]:null;}
export function shareMetadata(kind){
  const card=shareCard(kind);
  if(!card)throw Error('Invalid share card');
  const title=card.title+' | Harmonics',image=SHARE_ORIGIN+'/api/public/share-card/'+kind;
  // Do not duplicate bearer tokens or collapse private links onto a common canonical URL.
  return {title,description:card.description,robots:{index:false,follow:false,nocache:true,googleBot:{index:false,follow:false,noimageindex:true,nosnippet:true}},
    openGraph:{type:'website',locale:'pt_BR',siteName:'Harmonics',title,description:card.description,images:[{url:image,width:1200,height:630,alt:title}]},
    twitter:{card:'summary_large_image',title,description:card.description,images:[image]}};
}
export function validShareToken(token){return typeof token==='string'&&/^[A-Za-z0-9_-]{1,256}$/.test(token);}
export function repertoirePdfPath(token){return validShareToken(token)?'/api/cliente/repertorio/pdf/'+encodeURIComponent(token):null;}
export function repertoireSharePath(token){return validShareToken(token)?'/cliente/'+encodeURIComponent(token)+'/pdf':null;}
export function sharePathFromPdf(raw){
  if(typeof raw!=='string'||!raw)return null;
  const local=raw.startsWith('/')&&!raw.startsWith('//')?raw:raw.startsWith(SHARE_ORIGIN+'/')?raw.slice(SHARE_ORIGIN.length):'';
  const match=/^\/api\/cliente\/repertorio\/pdf\/([A-Za-z0-9_-]{1,256})$/.exec(local);
  return match?repertoireSharePath(match[1]):null;
}
export function repertoireDownloadPath(raw){
  const sharePath=sharePathFromPdf(raw);
  if(!sharePath)return null;
  const token=sharePath.split('/')[2];
  return repertoirePdfPath(token)+'?download=1';
}
export function repertoireShareTitle(date){
  const raw=String(date||''),match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if(!match)return 'PDF do repertório';
  const parsed=new Date(raw+'T00:00:00Z');
  if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==raw)return 'PDF do repertório';
  return 'PDF do repertório — '+match[3]+'/'+match[2]+'/'+match[1];
}
