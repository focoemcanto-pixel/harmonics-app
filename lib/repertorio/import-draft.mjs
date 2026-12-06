import {getYoutubeVideoId} from '../youtube/getYoutubeVideoId.js';

const trim=(v,n=4000)=>String(v??'').trim().slice(0,n);
export const norm=v=>trim(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const sections=['cortejo','cerimonia','saida'];
export function sectionFor(moment){
 const n=norm(moment);
 if(/^saida\b|\b(saida (do cortejo|dos noivos|do casal)|encerramento musical)\b/.test(n))return 'saida';
 if(/entrada|cortejo|abertura/.test(n)&&!/aliancas/.test(n))return 'cortejo';
 return 'cerimonia';
}
const cleanBullet=s=>s.replace(/^\s*[*•-]\s*/,'').trim();
const fields=/\s+(?:[—–-]|\|)\s+/;
const referenceLabel=/^(?:link|refer[eê]ncia|youtube)\s*:\s*/i;
const urlToken=/https?:\/\/[^\s<>()\[\]{}|]+/gi;
const youtubeHosts=new Set(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtu.be']);

function normalizeSource(text){
 return String(text??'').replace(/\r\n?/g,'\n')
  .replace(/(https?:\/\/(?:www\.|m\.|music\.)?youtube\.com\/watch\?)\s*\n[ \t]*(?=v=)/gi,'$1');
}

function isReferenceLine(line){
 return /^<?https?:\/\/\S+>?\s*$/i.test(line.replace(referenceLabel,''));
}

function takeReferences(line){
 const urls=[...line.matchAll(urlToken)].map(m=>m[0].replace(/[.,;!?]+$/,''));
 if(!urls.length)return {text:line,videoId:'',referenceNeedsReview:false};
 const ids=new Set(urls.map(url=>{
  try{
   const {hostname,pathname}=new URL(url);
   if(!youtubeHosts.has(hostname))return '';
   if(hostname!=='youtu.be'&&!/^\/(?:watch\/?$|(?:shorts|embed)\/)/.test(pathname))return '';
   const id=getYoutubeVideoId(url);
   return /^[\w-]{11}$/.test(id)?id:'';
  }catch{return '';}
 }));
 const videoId=ids.size===1?[...ids][0]:'';
 const text=line.replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/gi,(_,label)=>referenceLabel.test(label+':')?'':label)
  .replace(urlToken,'').replace(/<\s*>|\(\s*\)|\[\s*\]/g,'')
  .replace(/(?:^|\s)(?:link|refer[eê]ncia|youtube)\s*:\s*$/i,'')
  .replace(/\s+[—–|\-](?:\s*[—–|\-])*\s*$/,'').trim();
 return {text,videoId,referenceNeedsReview:!videoId};
}

function songLine(s){
 const {text,videoId,referenceNeedsReview}=takeReferences(cleanBullet(s));
 let [title,...other]=text.split(/\s+[—–]\s+/);
 const rest=other.join(' — ');
 const version=rest.match(/(?:^|[,|]\s*|\s+)(vers[aã]o\s+)?(instrumental|cantad[ao].*)\.?$/i);
 let artist=rest,notes='';
 if(version){notes=trim(version[0].replace(/^[,|]\s*/,''));artist=trim(rest.slice(0,version.index).replace(/[,|]\s*$/,''));}
 const arrangement=artist.match(/\s+\(((?:refer[eê]ncia|vers[aã]o|arranjo|instrumental|cantad[ao])\b[^()]*)\)\s*$/i);
 if(arrangement){artist=artist.slice(0,arrangement.index);notes=[arrangement[1],notes].filter(Boolean).join(' · ');}
 if(!other.length){const parts=title.split(/\s*\|\s*/);title=parts.shift();notes=parts.join(' | ');}
 return {title:trim(title,240),artist:trim(artist,160),notes,videoId,referenceNeedsReview};
}
// Compact ceremony scripts: headings may be unnumbered and songs may follow
// on the same line or in a list. Never interpret arbitrary prose as a song.
function parseCompact(source){
 const paragraphs=source.split(/\n\s*\n/).map(p=>p.trim()).filter(Boolean);
 const rows=[],notes=[],warnings=[];let current=null,recognized=0;
 const classify=label=>{
  const n=norm(label);
  if(sectionFor(label)==='saida')return 'saida';
  if(/\b(antessala|antesala|receptivo|recepcao)\b/.test(n))return 'outside';
  if(/\b(aliancas|votos|beijo|fogos|assinaturas?|adoracao|louvor|ceia|oracao|pastor)\b/.test(n)&&!/^(entrada do pastor|pastor e)/.test(n))return 'cerimonia';
  if(/\b(entrada|entro|cortejo|padrinhos|madrinhas|florista|daminha|pajem|plaquinha|placa|biblia|pomba|homenagem|mae da noiva|pai do noivo|mae do noivo|pai da noiva|anunciando|abertura)\b/.test(n))return 'cortejo';
  return '';
 };
 const pend=v=>/^(sugestao (da banda|do grupo)|a escolha|escolha (da banda|do grupo)|a definir|outros (louvores|musicas)|musicas romanticas similares)/.test(norm(v));
 const addNote=(label,value)=>notes.push(label+': '+value);
 function addSong(value,block){
  const {text,videoId,referenceNeedsReview}=takeReferences(cleanBullet(value));
  let raw=text.replace(/[.]+\s*$/,'').trim();
  if(!raw)return;
  if(pend(raw)){addNote(block.label,raw);warnings.push(block.label+' — '+raw);return;}
  let optional='';
  const extra=raw.match(/\s+e\s+m[uú]sicas\s+rom[aâ]nticas\s+similares.*$/i);
  if(extra){optional=extra[0].trim();raw=raw.slice(0,extra.index);addNote(block.label,optional);}
  const same=raw.match(/\s*[—–-]\s*usa para as duas entradas\s*$/i);
  if(same)raw=raw.slice(0,same.index);
  const parts=videoId||referenceNeedsReview?[raw]:raw.split(/\s*\+\s*|\s*\/\s*(?!\/)/).filter(Boolean);
  const ambiguous=parts.length>1&&raw.includes('/');
  if(ambiguous)warnings.push(block.label+' — confirmar se são duas músicas, medley ou alternativas.');
  if(referenceNeedsReview)warnings.push(block.label+' — confira o link de referência informado.');
  for(let i=0;i<parts.length;i++){
   let part=parts[i].trim();let artist='',title=part;
   const dash=part.match(/^(.+?)\s*[—–]\s*(.+)$/)||part.match(/^(.+?)\s*-\s+(.+)$/);
   if(dash){
    const left=dash[1].trim(),right=dash[2].trim();
    if(/^andrea bocelli$/i.test(left)){artist=left;title=right;}
    else {title=left;artist=right;}
   }else if(/\s+de\s+djavan$/i.test(part)){artist='Djavan';title=part.replace(/\s+de\s+djavan$/i,'');}
   const orientation=[optional,ambiguous?'Confirmar sequência/medley ou alternativas: '+raw:parts.length>1?'Sequência indicada: '+raw:'',same?'Usar a mesma música nas duas entradas; confirmar a identificação de cada homenagem.':''].filter(Boolean).join(' · ');
   // Keep source spelling; corrected search variants are separate.
   const repeats=same?2:1;
   for(let k=0;k<repeats;k++)rows.push({section:block.section,moment:trim(block.label+(same?' — homenagem '+(k+1):''),200),title:trim(title,240),artist:trim(artist,160),notes:orientation,videoId,referenceNeedsReview});
  }
 }
 for(const paragraph of paragraphs){
  const lines=paragraph.split('\n').map(s=>s.trim()).filter(Boolean);
  // A wrapped heading may span lines until its colon.
  for(let i=0;i<lines.length;i++){
   let line=lines[i];
   if(!line.includes(':')&&classify(line)&&i+1<lines.length&&lines[i+1].includes(':')&&(/\b(das|dos|da|do|de|com|e)\s*$/i.test(line)||!classify(lines[i+1].split(':')[0])))line+=' '+lines[++i];
   const colon=line.indexOf(':');
   if(colon>=0){
    let label=line.slice(0,colon).trim(),value=line.slice(colon+1).trim();
    const kind=classify(label);
    if(kind){
     // Preserve the nested entrance label (e.g. Entrada: Joaquim com a plaquinha).
     const nested=value.match(/^([^:]+):\s+(.+)$/);
     if(nested&&/^(entrada|cortejo)$/.test(norm(label))){label+=': '+nested[1].trim();value=nested[2].trim();}
     current={label,section:kind};recognized++;
     if(kind==='outside'){addNote(label,value);warnings.push(label+' — fora do escopo da cerimônia');current=null;continue;}
     // PDF wraps a song or an artist on the following physical line.
     while(value&&i+1<lines.length&&!lines[i+1].includes(':')&&(/[-—–,]\s*$/.test(value)||/\b(vanessa|tiago|musicas romanticas)\s*$/i.test(value)||/^da mata\b|^tiago iorc\b|^similares\b/i.test(lines[i+1])))value+=' '+lines[++i];
     if(value){
      if(i+1<lines.length&&isReferenceLine(lines[i+1]))value+=' — '+lines[++i];
      // Two titles separated by comma only when clearly a list, not ordinary prose.
      const list=/assinatura/.test(norm(label))?value.split(/,\s*(?=ainda bem\b)/i):[value];
      for(const s of list)addSong(s,current);
     }
     continue;
    }
   }
   if(current&&/\b(padrinhos|madrinhas)\b/.test(norm(current.label))&&!line.includes(':')){addSong(line,current);continue;}
   if(line&&!/^(?:⸻|[_—-]{3,})$/.test(line)){addNote('Trecho a conferir',line);warnings.push('Trecho não classificado: '+trim(line,120));}
  }
 }
 return {rows,notes:notes.join('\n'),warnings:[...new Set(warnings)],method:'estrutura',needsAi:recognized<2||rows.length===0||warnings.some(w=>w.startsWith('Trecho não classificado:'))};
}

export function parseStructured(text){
 const source=normalizeSource(text);
 if(!/^\s*\d{1,2}[.)]\s+.+/m.test(source))return parseCompact(source);
 const lines=source.split('\n').map(l=>l.trim()).filter(Boolean);
 const blocks=[];let current=null;
 for(const line of lines){
  const m=line.match(/^\d{1,2}[.)]\s+(.+)/);
  const c=/^m[uú]sicas complementares/i.test(line);
  if(m||c){current={moment:m?m[1]:line,lines:[],complementary:c};blocks.push(current);continue;}
  if(current&&!/^(?:⸻|[_—-]{3,})$/.test(line)&&!/^\S.*\|\s*\d{2}\.\d{2}\.\d{4}$/.test(line))current.lines.push(line);
 }
 const rows=[];const notes=[];const warnings=[];
 for(const b of blocks){
  let version='',orientation='',reading=false;
  const songs=[],extra=[];
  const [moment,...inline]=b.moment.split(fields);
  const hasLabeledSongs=b.lines.some(line=>/^m[uú]sicas?\s*:/i.test(line));
  if(inline.length&&!hasLabeledSongs&&!b.complementary){
   b.moment=moment;
   const value=inline.join(' — ').trim();
   if(!/^(?:[-—–]+|sem m[uú]sica|sem trilha)\.?$/i.test(value))songs.push(value.replace(/^m[uú]sica\s*:\s*/i,''));
   else notes.push(b.moment+': '+value);
  }
  for(const line of b.lines){
   if(/^m[uú]sicas?\s*:/i.test(line)){reading=true;const value=line.replace(/^m[uú]sicas?\s*:\s*/i,'');if(value)songs.push(value);continue;}
   if(/^vers[aã]o\s*:/i.test(line)){version=line.replace(/^vers[aã]o\s*:\s*/i,'');reading=false;continue;}
   if(/^orienta[cç][aã]o\s*:/i.test(line)){orientation=line.replace(/^orienta[cç][aã]o\s*:\s*/i,'');reading=false;continue;}
   const sequence=cleanBullet(line).match(/^(?:primeir[oa]|em seguida|depois|na sequ[eê]ncia|por [uú]ltimo)\s*:\s*(.+)$/i);
   if(sequence&&!b.complementary){songs.push(sequence[1].split(fields).join(' — '));continue;}
   if(songs.length&&isReferenceLine(line)){songs[songs.length-1]+=' — '+line;continue;}
   if((reading||b.complementary)&&/^[*•-]\s+/.test(line)){songs.push(line);continue;}
   if(b.complementary&&songs.length){orientation=[orientation,line].filter(Boolean).join(' ');continue;}
   if(!songs.length&&!/^m[uú]sica/i.test(line))notes.push(b.moment+': '+line);else if(songs.length)extra.push(line);
  }
  if(extra.length)notes.push(b.moment+' — observações a conferir: '+extra.join('\n'));
  if(/\b(antessala|antesala|receptivo|recepcao)\b/.test(norm(b.moment))){notes.push(b.moment+': '+b.lines.join('\n'));warnings.push(b.moment+' — fora do escopo da importação da cerimônia');continue;}
  for(const value of songs){
   const s=songLine(value);
   if(!s.title||/^(sem musica|sem trilha)$/.test(norm(s.title))){notes.push(b.moment+': '+value);continue;}
   if(/^(a )?escolha do grupo|^a definir|^livre escolha/.test(norm(s.title))){notes.push(b.moment+': '+s.title+' — '+[s.notes,version,orientation].filter(Boolean).join(' · '));warnings.push(b.moment+' — escolha pendente');continue;}
   const section=b.complementary?'cortejo':sectionFor(b.moment);
   if(s.referenceNeedsReview)warnings.push(b.moment+' — confira o link de referência informado.');
   rows.push({section,moment:b.complementary?'Cortejo complementar — definir entrada':trim(b.moment,200),title:s.title,artist:s.artist,notes:[s.notes,version,orientation,b.complementary?'Distribuição a confirmar com cerimonial.':''].filter(Boolean).join(' · '),videoId:s.videoId,referenceNeedsReview:s.referenceNeedsReview});
  }
 }
 return {rows,notes:notes.join('\n'),warnings,method:'estrutura',needsAi:rows.length===0};
}
export function validateDraft(draft){
 if(!Array.isArray(draft?.rows)||draft.rows.length<1||draft.rows.length>60)throw Error('Confira a lista: 1 a 60 músicas nomeadas.');
 const rows=draft.rows.map((r,i)=>{
  const section=trim(r.section,30),title=trim(r.title,240),moment=trim(r.moment,200);
  if(!sections.includes(section)||!title||!moment)throw Error('Momento ou música inválida na linha '+(i+1));
  const videoId=trim(r.videoId,100);
  if(r.videoId&&!/^[\w-]{11}$/.test(videoId))throw Error('Referência inválida.');
  return {section,title,moment,artist:trim(r.artist,160),notes:trim(r.notes,3000),videoId,referenceTitle:trim(r.referenceTitle,300),referenceChannel:trim(r.referenceChannel,200)};
 });
 if(rows.filter(r=>r.section==='saida').length>1)throw Error('O painel atual aceita uma música de saída. Revise a sequência.');
 return {rows,notes:trim(draft.notes,16000),warnings:Array.isArray(draft.warnings)?draft.warnings.slice(0,60).map(w=>trim(w,300)):[],method:trim(draft.method,30)};
}
const special=v=>/\b(instrumental|medley|playback|karaoke|ao vivo|cover|remix|portugues|traducao)\b/.test(norm(v));
export function catalogCandidates(row,catalog){
 const title=norm(row.title),artist=norm(row.artist);
 if(!title)return [];
 const ranked=[];
 for(const r of catalog){
  if(!/^[\w-]{11}$/.test(r.youtube_id||''))continue;
  const t=norm(r.title),a=norm(r.artist),exact=t===title;
  const contains=(' '+t+' ').includes(' '+title+' ');
  if(!exact&&!contains)continue;
  const artistOk=!!artist&&(a===artist||(' '+t+' ').includes(' '+artist+' '));
  const requiresInstrumental=/\binstrumental\b/.test(norm(row.notes));
  const mismatch=requiresInstrumental&&!/\binstrumental|piano|violino|orquestra\b/.test(t);
  const score=(exact?60:35)+(artistOk?25:0)-(mismatch?35:0)-(special(t)?5:0);
  if(score<20)continue;
  ranked.push({videoId:r.youtube_id,title:r.title,channelTitle:r.artist||'',source:'Acervo',score});
 }
 return [...new Map(ranked.sort((a,b)=>b.score-a.score).map(r=>[r.videoId,r])).values()].slice(0,5);
}
export function referenceQuery(row){const title=norm(row.title)==='macha nupcial'?'Marcha Nupcial':norm(row.title)==='com te partiro'?'Con te partirò':row.title;return [title,row.artist,/\binstrumental\b/.test(norm(row.notes))?'instrumental':'',/\bportugues\b/.test(norm(row.notes))?'português':''].filter(Boolean).join(' ');}

// Only unambiguous identities are preselected; every selection remains editable.
export function chooseReference(row,candidates){
 const n=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 if(row.videoId||!n(row.title))return null;
 const title=n(row.title),artist=n(row.artist),notes=n(row.notes);
 const variant=/\b(instrumental|medley|playback|karaoke|ao vivo|cover|remix|portugues|traducao|acustico|versao|piano|violino|orquestra)\b/;
 if(variant.test(notes))return null;
 const valid=(candidates||[]).filter(c=>/^[\w-]{11}$/.test(c.videoId||''));
 const catalog=valid.filter(c=>c.source==='Acervo'&&n(c.title)===title&&(!artist||n(c.channelTitle)===artist)&&!variant.test(n(c.title)));
 if(catalog.length===1)return catalog[0];
 if(catalog.length>1||!artist)return null;
 const matches=valid.filter(c=>{
  if(c.source!=='YouTube'||variant.test(n(c.title)))return false;
  const channel=n(c.channelTitle).replace(/ (topic|vevo|oficial|official)$/,'');
  const t=n(c.title).replace(/ (official music video|official video|official audio|video oficial|clipe oficial|audio oficial)$/,'');
  return channel===artist&&[title,artist+' '+title,title+' '+artist].includes(t);
 });
 return matches.length===1?matches[0]:null;
}
