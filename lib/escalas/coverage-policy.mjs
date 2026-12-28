// Pure policy for the agenda indicator. No UI, writes, or authorization grant.
// Explicit account scope retained until a configurable capability is approved.
function rolesFrom(value){return (Array.isArray(value)?value:[value]).flatMap(v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[()]/g,' ').replace(/\b(voz|vocal) masculina e feminina\b/g,'voz masculina, voz feminina').replace(/\bvocal masculino e feminino\b/g,'voz masculina, voz feminina').replace(/\bvoz\s+(?=piano\b|teclado\b)/g,'voz, ').split(/[,;|/]|\s+e\s+/).map(s=>s.trim()).filter(Boolean)).map(s=>{if(/^(piano|pianista|teclado|tecladista|tecado|keys|keyboard)$/.test(s))return 'teclado';if(/^(voz masculina|vocal masculino|cantor masculino|cantor|voz homem)$/.test(s))return 'voz masculina';if(/^(voz feminina|vocal feminino|cantora feminina|cantora|voz mulher)$/.test(s))return 'voz feminina';if(/^(voz|vocal|solo vocal)$/.test(s))return 'voz';if(/^(violino|violinista|violin)$/.test(s))return 'violino';if(/^(violao|violonista)$/.test(s))return 'violao';if(/^(sax|saxofone|saxofonista)$/.test(s))return 'sax';if(/^(guitarra|guitarrista)$/.test(s))return 'guitarra';if(/^(baixo|baixista|contrabaixo)$/.test(s))return 'baixo';if(/^(bateria|baterista)$/.test(s))return 'bateria';if(/^(violoncelo|violoncelista|cello|celo|cellista)$/.test(s))return 'violoncelo';if(/^(viola|violista)$/.test(s))return 'viola';if(/^(flauta|flautista|flauta transversal)$/.test(s))return 'flauta';if(/^(harpa|harpista)$/.test(s))return 'harpa';if(/^(trompete|trompetista)$/.test(s))return 'trompete';return s;});}

export function canSeeScaleCoverage(member){return member?.isAdmin===true||(member?.is_active===true&&member?.workspace_id==='f36dcd9b-22a9-487a-bf2e-691d17bd6294'&&['b74d3a6a-5565-4602-892f-7f9a9e29c13d','8bb955e4-6f67-487c-9beb-f124ab264d80'].includes(member?.id));}

export function scaleCoverage(item,rows,member){if(!canSeeScaleCoverage(member)||!item?.isGlobalAgenda||!Array.isArray(rows)||!item.eventId)return null;const available=new Map();for(const row of rows){if(String(row.event_id)!==String(item.eventId)||row.is_active===false||!['confirmed','pending'].includes(String(row.status||'').toLowerCase())||!row.musician_id)continue;const roles=rolesFrom(row.role);if(roles.length&&roles.every(r=>/^(som|sonorizacao|tecnico de som|operador de som)$/.test(r)))continue;available.set(String(row.musician_id),roles);}if(!available.size)return {state:'empty',label:'Escala não montada'};const services=Array.isArray(item.serviceSpecs)?item.serviceSpecs.filter(s=>rolesFrom(s.roles).length):[];const requirements=services.length?services.map(s=>({roles:rolesFrom(s.roles),formation:s.formation})): [{roles:rolesFrom(item.instruments),formation:item.formation}];const formationCount=v=>({solo:1,duo:2,trio:3,quarteto:4,quinteto:5,sexteto:6,septeto:7,octeto:8}[String(v||'').trim().toLowerCase()]||0);let hasRequirements=false;const missing=[];for(const req of requirements){const required=req.roles.slice().sort((a,b)=>Number(a==='voz')-Number(b==='voz'));const roster=[...available.values()];const count=Math.max(required.length,formationCount(req.formation));if(!count)continue;hasRequirements=true;const assigned=new Map();function match(i,seen){for(let j=0;j<roster.length;j++){if(seen.has(j)||!roster[j].some(r=>r===required[i]||(required[i]==='voz'&&['voz masculina','voz feminina'].includes(r))))continue;seen.add(j);if(!assigned.has(j)||match(assigned.get(j),seen)){assigned.set(j,i);return true;}}return false;}for(let i=0;i<required.length;i++)if(!match(i,new Set()))missing.push(required[i]);if(available.size<count)missing.push('músicos faltantes');}if(!hasRequirements)return null;return missing.length?{state:'partial',label:'Escala parcial: '+[...new Set(missing)].join(', ')}:{state:'complete',label:'Escala montada'};}


// Vagas da montagem pela MESMA regra da cobertura acima (funções normalizadas, um requisito por serviço contratado,
// casamento músico↔função sem reaproveitar o mesmo músico duas vezes no mesmo serviço, formação conta músicos).
// Sem serviço com funções: instrumentos do evento, como scaleCoverage. Só leitura; não decide permissão.
const SOM = /^(som|sonorizacao|tecnico de som|operador de som)$/;
export function funcoesNormalizadas(value){return rolesFrom(value);}
export function vagasDaEscala({ servicos = null, evento = null, equipe = [] } = {}) {
  const roster = (Array.isArray(equipe) ? equipe : [])
    .filter((r) => r && r.musician_id && r.is_active !== false && ['confirmed', 'pending', 'backup'].includes(String(r.status || 'pending').toLowerCase()))
    .map((r) => ({ r, roles: rolesFrom(r.role || r.contact_tag_text || '') }))
    .sort((a, b) => Number(String(b.r.status).toLowerCase() === 'confirmed') - Number(String(a.r.status).toLowerCase() === 'confirmed'));
  const lista = Array.isArray(servicos) ? servicos.filter((s) => rolesFrom(s.roles).length) : [];
  const reqs = lista.length ? lista.map((s) => ({ grupo: s.label || '', roles: rolesFrom(s.roles), formation: s.formation }))
    : [{ grupo: '', roles: rolesFrom(evento?.instruments || ''), formation: evento?.formation }];
  const contagem = (v) => ({ solo: 1, duo: 2, trio: 3, quarteto: 4, quinteto: 5, sexteto: 6, septeto: 7, octeto: 8 }[String(v || '').trim().toLowerCase()] || 0);
  const estadoDe = (r) => (String(r.status).toLowerCase() === 'confirmed' ? 'confirmado' : 'aguardando');
  const varios = reqs.filter((q) => q.roles.length || contagem(q.formation)).length > 1;
  const vagas = [];
  // técnica (som) não ocupa função musical, mas aparece no quadro como integrante da escala
  const tecnicos = roster.filter((x) => x.roles.length && x.roles.every((y) => SOM.test(y)));
  const musicos = roster.filter((x) => !tecnicos.includes(x)); const usados = new Set();
  for (const q of reqs) { const roster = musicos;
    const required = q.roles.slice().sort((a, b) => Number(a === 'voz') - Number(b === 'voz'));
    const total = Math.max(required.length, contagem(q.formation)); if (!total) continue;
    const dono = new Map(); // índice do músico → índice da função
    const casa = (i, visto) => { for (let j = 0; j < roster.length; j++) { if (visto.has(j) || !roster[j].roles.some((x) => x === required[i] || (required[i] === 'voz' && ['voz masculina', 'voz feminina'].includes(x)))) continue; visto.add(j); if (!dono.has(j) || casa(dono.get(j), visto)) { dono.set(j, i); return true; } } return false; };
    for (let i = 0; i < required.length; i++) casa(i, new Set());
    const porFuncao = new Map([...dono.entries()].map(([j, i]) => [i, roster[j].r]));
    const grupo = varios ? q.grupo : '';
    required.forEach((funcao, i) => { const r = porFuncao.get(i); if (r) usados.add(r); vagas.push(r ? { funcao, grupo, estado: estadoDe(r), item: r } : { funcao, grupo, estado: 'vaga', item: null }); });
    // formação maior que as funções listadas: músicos além das funções (quem sobrou na escala ocupa; senão, vaga)
    const sobra = roster.filter((_, j) => !dono.has(j));
    for (let k = required.length; k < total; k++) { const r = sobra[k - required.length]; if (r) usados.add(r.r); vagas.push(r ? { funcao: 'músico', grupo, estado: estadoDe(r.r), item: r.r } : { funcao: 'músico', grupo, estado: 'vaga', item: null }); }
  }
  // ninguém escalado fica fora do quadro: quem não coube numa função prevista entra com a própria função
  for (const x of musicos) if (!usados.has(x.r)) vagas.push({ funcao: x.roles[0] || 'músico', grupo: '', estado: estadoDe(x.r), item: x.r, extra: true });
  for (const x of tecnicos) vagas.push({ funcao: 'som', grupo: 'Técnica', estado: estadoDe(x.r), item: x.r, tecnica: true });
  return vagas;
}
