const str=v=>typeof v==='string'?v.trim():typeof v==='number'?String(v):'';
const section=v=>{const n=str(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');return n==='antesala'?'antessala':n==='recepcao'?'receptivo':n;};
const keys=['has_ante_room','ante_room_style','ante_room_notes','has_reception','reception_duration','reception_genres','reception_artists','reception_notes','exit_song','exit_reference','exit_reference_title','exit_reference_channel','exit_reference_video_id','exit_notes','desired_songs','general_notes'];
// Explicit allowlist: never expose tokens, internal IDs, or financial fields.
export function projectRepertoireReview(items=[],config={}){
 const c=config||{};
 const fields=Object.fromEntries(keys.map(k=>[k,typeof c[k]==='boolean'?c[k]:str(c[k])]));
 fields.ante_room_style=fields.ante_room_style||str(c.antesala_style);
 fields.ante_room_notes=fields.ante_room_notes||str(c.antesala_notes);
 fields.reception_duration=fields.reception_duration||str(c.receptivo_duration);
 fields.reception_genres=fields.reception_genres||str(c.receptivo_genres);
 fields.reception_artists=fields.reception_artists||str(c.receptivo_artists);
 fields.reception_notes=fields.reception_notes||str(c.receptivo_notes);
 fields.exit_song=fields.exit_song||str(c.exit_song_name);
 fields.exit_reference=fields.exit_reference||str(c.exit_reference_link);
 const rows=(Array.isArray(items)?items:[]).map(r=>({
  section:section(r.section),order:Number(r.item_order)||0,type:str(r.type),
  label:str(r.label)||str(r.who_enters)||str(r.moment),
  who:str(r.who_enters),moment:str(r.moment),title:str(r.song_name)||str(r.suggestion_song?.title),
  artists:str(r.artists),genres:str(r.genres),group:str(r.group_name),notes:str(r.notes),
  reference:str(r.reference_link)||str(r.suggestion_song?.youtube_url),referenceTitle:str(r.reference_title),channel:str(r.reference_channel),videoId:str(r.reference_video_id)
 }));
 return {rows,fields};
}
export function safeReviewReference(row){
 const raw=str(row?.reference);
 if(raw){try{const u=new URL(raw);if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)return u.href;}catch{}}
 const id=str(row?.videoId);
 return /^[A-Za-z0-9_-]{11}$/.test(id)?'https://www.youtube.com/watch?v='+id:'';
}
const meaningful=r=>[r.title,r.notes,r.reference,r.videoId,r.referenceTitle,r.artists,r.genres].some(Boolean);
const detail=(label,value)=>({label,value:str(value)});
const uniqueDetails=items=>items.filter(x=>x.value);
export function buildReviewModel(snapshot,{isWedding=true,anteIncluded=false,antePending=false,anteMinutes,receptionIncluded=false,receptionHours}={}){
 const {rows=[],fields:f={}}=snapshot||{};
 const out=[];
 const sorted=rows.filter(meaningful).map((r,i)=>({...r,index:i})).sort((a,b)=>a.order-b.order||a.index-b.index);
 const take=k=>sorted.filter(r=>r.section===k);
 const add=(key,title,subtitle,details,music)=>out.push({key,title,subtitle,details:uniqueDetails(details),rows:music});
 if(isWedding){
  add('antessala','Antessala',antePending?'Solicitada · aguardando confirmação':anteIncluded?'Incluída no evento':'Não incluída',[
   detail('Duração',anteIncluded&&anteMinutes?anteMinutes+' min':''),
   detail('Estilo',f.ante_room_style),detail('Observações',f.ante_room_notes)
  ],take('antessala'));
  add('cortejo','Cortejo','Entradas na ordem registrada',[],take('cortejo'));
  add('cerimonia','Cerimônia','Cada momento especial',[],take('cerimonia'));
  const exit=take('saida');
  const legacyExit={label:'Saída dos noivos',title:str(f.exit_song),reference:str(f.exit_reference),referenceTitle:str(f.exit_reference_title),channel:str(f.exit_reference_channel),videoId:str(f.exit_reference_video_id),notes:str(f.exit_notes)};
  add('saida','Saída dos noivos','A celebração do casal',[],exit.length?exit:meaningful(legacyExit)?[legacyExit]:[]);
  add('receptivo','Receptivo',receptionIncluded?'Incluído no evento':'Não incluído',[
   detail('Duração',f.reception_duration||(receptionIncluded&&receptionHours?receptionHours+'h':'')),
   detail('Estilos e gêneros',f.reception_genres),detail('Artistas',f.reception_artists),detail('Observações',f.reception_notes)
  ],take('receptivo'));
 }
 const custom=take('custom_event');
 if(!isWedding||custom.length){
  const meta=custom.filter(r=>r.type==='custom_event_meta');
  add('custom_event','Preferências musicais','Repertório do evento',meta.flatMap(r=>[detail('Estilos',r.genres),detail('Artistas',r.artists),detail('Observações',r.notes)]),custom.filter(r=>r.type!=='custom_event_meta'));
 }
 const known=new Set(out.map(s=>s.key));
 const extra=sorted.filter(r=>!known.has(r.section));
 if(extra.length)add('extra','Outras escolhas','Itens adicionais registrados',[],extra);
 const general=uniqueDetails([detail('Músicas desejadas',f.desired_songs),detail('Orientações gerais',f.general_notes)]);
 if(general.length)add('notes','Observações gerais','Falas, pedidos e orientações',general,[]);
 // Count actual named song choices, not descriptive preference blocks.
 const songCount=out.reduce((n,s)=>n+s.rows.filter(r=>r.title&&!(r.type==='ante_room'&&!r.reference&&!r.videoId)||!!r.reference||!!r.videoId).length,0);
 const populated=out.filter(s=>s.rows.length||s.details.length).length;
 return {sections:out,songCount,populated};
}
