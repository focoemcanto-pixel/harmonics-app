// Filters are independent facets. One song can match any number of labels.
export const facetKey = value => String(value || '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const unique = items => [...new Map(items.filter(Boolean).map(s=>[facetKey(s),String(s).trim()])).values()];
const entrance = /^(noiv[oa]( |$)|padrinh|madrinh|demoiselle|pais |pai |mae |florista|daminh|pajen|pajem|crianca|celebrante|entrada |plaquinha|irmaos|amiga do casal|damas de honra|la vem a noiva|tio |padrasto |seguranca das aliancas)/;
const ceremony = /^(cerimonia|celebracao|celebrante|abertura da cerimonia|aliancas|entrada das aliancas|troca das aliancas|seguranca das aliancas|assinatura|beijo|votos|oracao|adoracao|gratidao|louvor|boas vindas|ceia|comunhao|mensagem|bencao|fotos protocolares|homenagem)/;
export function expandMoments(values) {
  const original = unique(values || []);
  const expanded = [...original];
  for (const label of original) {
    const key = facetKey(label);
    if (entrance.test(key)) expanded.push('Entrada','Cortejo');
    if (ceremony.test(key)) expanded.push('Cerimônia','Celebração');
    if (key==='noiva') expanded.push('Entrada da noiva');
    if (key==='noivo') expanded.push('Entrada do noivo');
    if (key==='saida dos noivos'||key==='saida') expanded.push('Saída');
    if (key==='padrinhos e madrinhas') expanded.push('Padrinhos','Madrinhas');
    if (key==='damas de honra') expanded.push('Demoiselles');
  }
  return unique(expanded);
}
export function expandGenres(values) {
  const labels = unique(values || []);
  if (labels.some(s=>facetKey(s)==='gospel instrumental')) labels.push('Gospel','Instrumental');
  if (labels.some(s=>facetKey(s)==='classico instrumental')) labels.push('Clássico','Instrumental');
  if (labels.some(s=>facetKey(s)==='catolico')) labels.push('Gospel');
  return unique(labels.length ? labels : ['Outros']);
}
export function matchesFacet(values, selected) {
  const key = facetKey(selected);
  return !key || key==='todos' || (values || []).some(v=>facetKey(v)===key);
}
