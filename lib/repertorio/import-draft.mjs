const trim=(v,n=4000)=>String(v??'').trim().slice(0,n);
export const norm=v=>trim(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const sections=['cortejo','cerimonia','saida'];
export function sectionFor(moment){
 const n=norm(moment);
 if(/saida dos noivos|saida do casal|encerramento musical/.test(n))return 'saida';
 if(/entrada|cortejo|abertura/.test(n)&&!/aliancas/.test(n))return 'cortejo';
 return 'cerimonia';
}
const cleanBullet=s=>s.replace(/^\s*[*•-]\s*/,'').trim();
function songLine(s){
 s=cleanBullet(s);
 let [title,...other]=s.split(/\s+[—–]\s+/);
 let rest=other.join(' — ');
 const version=rest.match(/(?:^|[,|]\s*|\s+)(vers[aã]o\s+)?(instrumental|cantad[ao].*)\.?$/i);
 let artist=rest,notes='';
 if(version){notes=trim(version[0].replace(/^[,|]\s*/,''));artist=trim(rest.slice(0,version.index).replace(/[,|]\s*$/,''));}
 if(!other.length){const parts=title.split(/\s*\|\s*/);title=parts.shift();notes=parts.join(' | ');}
 return {title:trim(title,240),artist:trim(artist,160),notes};
}
export function parseStructured(text){
 const lines=String(text||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
 const blocks=[];let current=null;
 for(const line of lines){
  const m=line.match(/^\d{1,2}[.)]\s+(.+)/);
  const c=/^m[uú]sicas complementares/i.test(line);
  if(m||c){current={moment:m?m[1]:line,lines:[],complementary:c};blocks.push(current);continue;}
  if(current&&!/^(?:⸻|[_—-]{3,})$/.test(line)&&!/^\S.*\|\s*\d{2}\.\d{2}\.\d{4}$/.test(line))current.lines.push(line);
 }
 const rows=[];const notes=[];const warnings=[];
 for(const b of blocks){
  let version='',orientation='',reading=false;const songs=[],extra=[];
  for(const line of b.lines){
   if(/^m[uú]sicas?\s*:/i.test(line)){reading=true;const value=line.replace(/^m[uú]sicas?\s*:\s*/i,'');if(value)songs.push(songLine(value));continue;}
   if(/^vers[aã]o\s*:/i.test(line)){version=line.replace(/^vers[aã]o\s*:\s*/i,'');reading=false;continue;}
   if(/^orienta[cç][aã]o\s*:/i.test(line)){orientation=line.replace(/^orienta[cç][aã]o\s*:\s*/i,'');reading=false;continue;}
   if((reading||b.complementary)&&/^[*•-]\s+/.test(line)){songs.push(songLine(line));continue;}
   if(b.complementary&&songs.length){orientation=[orientation,line].filter(Boolean).join(' ');continue;}
   if(!songs.length&&!/^m[uú]sica/i.test(line))notes.push(b.moment+': '+line);else if(songs.length)extra.push(line);
  }
  if(extra.length)notes.push(b.moment+' — observações a conferir: '+extra.join('\n'));
  if(/\b(antessala|antesala|receptivo|recepcao)\b/.test(norm(b.moment))){notes.push(b.moment+': '+b.lines.join('\n'));warnings.push(b.moment+' — fora do escopo da importação da cerimônia');continue;}
  for(const s of songs){
   if(/^(a )?escolha do grupo|^a definir|^livre escolha/.test(norm(s.title))){notes.push(b.moment+': '+s.title+' — '+[s.notes,version,orientation].filter(Boolean).join(' · '));warnings.push(b.moment+' — escolha pendente');continue;}
   const section=b.complementary?'cortejo':sectionFor(b.moment);
   rows.push({section,moment:b.complementary?'Cortejo complementar — definir entrada':trim(b.moment,200),title:s.title,artist:s.artist,notes:[s.notes,version,orientation,b.complementary?'Distribuição a confirmar com cerimonial.':''].filter(Boolean).join(' · ')});
  }
 }
 return {rows,notes:notes.join('\n'),warnings,method:'estrutura',needsAi:rows.length===0||blocks.length<2};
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
export function referenceQuery(row){return [row.title,row.artist,/\binstrumental\b/.test(norm(row.notes))?'instrumental':'',/\bportugues\b/.test(norm(row.notes))?'português':''].filter(Boolean).join(' ');}
