import { soundTechCostFor, isSoundTechRole, scaleHasSoundTech } from "../finance/sound-tech-cost.mjs";
// Only operational entries are accepted here. All amounts are integer cents.
export function cents(value) {
  const raw = String(value ?? "").replace(/R\$|\s/g, "");
  const normalized = raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw;
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) throw new Error("Informe um valor positivo com até duas casas decimais.");
  const n = Math.round(Number(normalized) * 100);
  if (!Number.isSafeInteger(n) || n > 100000000000) throw new Error("Valor fora do limite.");
  return n;
}
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bahia", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
export function receiptDeadline(eventDate) { if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate || "")) return null; const date = new Date(`${eventDate}T12:00:00Z`); if (!Number.isFinite(date.getTime())) return null; date.setUTCDate(date.getUTCDate() - 2); return date.toISOString().slice(0, 10); }
export function expectedReceiptDate(event, sheet) { const deadline = receiptDeadline(event.event_date); const manual = sheet?.expected_receipt_on; return manual && /^\d{4}-\d{2}-\d{2}$/.test(manual) ? deadline ? (manual < deadline ? manual : deadline) : manual : deadline; }
export const money = (n) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format((n || 0) / 100);
export function activeEntries(entries) { const reversed = new Set(entries.filter((x) => x.kind === "reversal").map((x) => x.reverses_id)); return entries.filter((x) => x.kind !== "reversal" && !reversed.has(x.id)); }
export function eventSummary(event, sheet, entries) {
  const movements = activeEntries(entries).filter((x) => x.event_id === event.id);
  const received = movements.filter((x) => x.kind === "receipt").reduce((n, x) => n + x.amount_cents, 0);
  const costs = (sheet?.costs || []).filter((x) => x.excluded !== true).map((x) => { const paid = movements.filter((m) => m.kind === "payment" && m.cost_id === x.id).reduce((n, m) => n + m.amount_cents, 0); return { ...x, paid, open: Math.max(x.amount_cents - paid, 0) }; });
  const contract = sheet?.contract_cents ?? Math.round(Number(event.agreed_amount || 0) * 100); const total = costs.reduce((n, x) => n + x.amount_cents, 0);
  return { contract, received, open: Math.max(contract - received, 0), overpayment: Math.max(received - contract, 0), costs, total, margin: contract - total, checked: sheet?.status === "checked" };
}
export const isCancelledEvent = (event) => ["cancelado", "cancelada", "cancelled", "canceled"].includes(String(event?.status || "").toLowerCase());
// Projection only: confirmed future events without a checked sheet still have a contract.
export function forecastEventSummary(event, sheet, entries, date = today()) {
 const base=eventSummary(event,sheet,entries);
 if(base.checked) return {...base,estimated:false};
 if(!event?.event_date||event.event_date<date||!["confirmado","confirmada","confirmed"].includes(String(event.status||"").trim().toLowerCase()))return null;
 if(sheet && Array.isArray(sheet.costs) && sheet.costs.length) return {...base,estimated:true};
 const fields=[["musician_cost","musician","Cachês cadastrados"],["sound_cost","sonorização","Sonorização cadastrada"],["extra_transport_cost","transporte","Transporte cadastrado"],["other_cost","operacional","Outros custos cadastrados"]];
 const known=fields.some(([key])=>event[key]!=null);
 const costs=fields.filter(([key])=>Number(event[key])>0).map(([key,category,description])=>({id:"estimate:"+key,category,description,amount_cents:Math.round(Number(event[key])*100),paid:0,open:Math.round(Number(event[key])*100)}));
 // Payments without a saved cost breakdown cannot be safely allocated; keep the estimate conservative.
 const total=costs.reduce((n,x)=>n+x.amount_cents,0);
 return {...base,costs,total,margin:base.contract-total,estimated:true,costsKnown:known};
}
const openCostSplit = (summary) => { let musician = 0, other = 0; for (const cost of summary.costs) { const amount = Math.max(cost.amount_cents - (cost.paid || 0), 0); if (cost.category === "musician") musician += amount; else other += amount; } return { musician, other, total: musician + other }; };
export function futureEventCosts(event, summary, date = today()) {
  if (!summary.checked || isCancelledEvent(event) || !event?.event_date || event.event_date < date) return { musician: 0, other: 0, total: 0 };
  return openCostSplit(summary);
}
// Evento conferido que já aconteceu depois do marco zero: o saldo de custos ainda não pago no
// histórico é considerado pago na data do evento (sem baixa músico a músico). Pagamentos
// manuais/legados do mesmo custo já reduziram esse saldo, então nada é deduzido duas vezes.
export function realizedEventCosts(event, summary, settings, date = today()) {
  if (!settings?.opening_on || !summary.checked || isCancelledEvent(event) || !event?.event_date) return { musician: 0, other: 0, total: 0 };
  if (event.event_date < settings.opening_on || event.event_date >= date) return { musician: 0, other: 0, total: 0 };
  return openCostSplit(summary);
}
/**
 * Fonte única do caixa real:
 * caixa inicial + recebimentos posteriores − retiradas − pagamentos de custos − custos realizados
 * automaticamente (eventos passados após o marco zero) ± ajustes de conciliação. Lançamentos marcados como já incluídos
 * no caixa inicial ficam no histórico sem movimentar o caixa; estornos anulam o lançamento original.
 */
export function cashPosition(events, sheets, entries, settings, date = today()) {
  const opening = settings?.opening_cents || 0, openingOn = settings?.opening_on || null;
  const active = activeEntries(entries), counts = (x) => !x.in_opening && (!openingOn || x.occurred_on >= openingOn);
  const sum = (kind) => active.filter((x) => x.kind === kind && counts(x)).reduce((n, x) => n + x.amount_cents, 0);
  const receipts = sum("receipt"), withdrawals = sum("withdrawal"), payments = sum("payment");
  // Ajuste de conciliação: corrige o caixa para o saldo real conferido; não é retirada nem custo.
  const adjustmentsIn = sum("adjustment_in"), adjustmentsOut = sum("adjustment_out"), adjustments = adjustmentsIn - adjustmentsOut;
  const reversedIds = new Set(entries.filter((x) => x.kind === "reversal").map((x) => x.reverses_id));
  const reversed = entries.filter((x) => reversedIds.has(x.id) && counts(x)).length;
  const realizedEvents = [], uncheckedPast = [];
  for (const event of events) {
    if (isCancelledEvent(event) || !event?.event_date || !openingOn || event.event_date < openingOn || event.event_date >= date) continue;
    const sheet = sheets.find((x) => x.event_id === event.id), summary = eventSummary(event, sheet, entries);
    if (!summary.checked) { uncheckedPast.push({ event_id: event.id, event_name: event.client_name, event_date: event.event_date }); continue; }
    const realized = realizedEventCosts(event, summary, settings, date);
    if (realized.total > 0) realizedEvents.push({ event_id: event.id, event_name: event.client_name, event_date: event.event_date, ...realized });
  }
  realizedEvents.sort((a, b) => a.event_date.localeCompare(b.event_date));
  const realizedCosts = realizedEvents.reduce((n, x) => n + x.total, 0);
  const reconstructed = opening + receipts - withdrawals - payments - realizedCosts;
  return { opening, opening_on: openingOn, receipts, withdrawals, payments, adjustments, adjustmentsIn, adjustmentsOut, reversed, realizedCosts, realizedEvents, uncheckedPast, reconstructed, cash: reconstructed + adjustments };
}
// Caixa ao final de um dia (conciliação retroativa): só lançamentos até a data e eventos anteriores a ela.
export function cashPositionAt(events, sheets, entries, settings, date) {
  return cashPosition(events, sheets, entries.filter((x) => String(x.occurred_on || "") <= date), settings, date);
}
export function dashboard(events, sheets, entries, settings, date = today()) {
  const position = cashPosition(events, sheets, entries, settings, date), cash = position.cash;
  let musician = 0, other = 0, receivable = 0, margin = 0, unchecked = 0;
  for (const event of events) { if (isCancelledEvent(event)) continue; const s = forecastEventSummary(event, sheets.find((x) => x.event_id === event.id), entries,date); if (!s?.checked && event.event_date >= date) unchecked++; if(!s)continue; const future = s.estimated ? openCostSplit(s) : futureEventCosts(event, s, date); musician += future.musician; other += future.other; receivable += s.open; if (event.event_date >= date) margin += s.margin; }
  const committed = musician + other; return { cash, musician, other, committed, free: cash - committed, receivable, margin, projected: cash - committed + receivable, unchecked, position };
}
// Custos sugeridos da ficha. Fichas salvas nunca são reescritas: só ganham linhas de escala novas.
// Técnico de som: custo por duração do receptivo (regras oficiais internas, se informadas) e NUNCA em
// duplicidade — se a escala tem técnico ("Som"), a linha genérica "Sonorização" não é sugerida; se a
// ficha salva já tem "Sonorização" ativa, a linha do técnico entra excluída (restaurável), sem somar.
export function suggestedCosts(event, savedCosts, musicians, defaults, makeId, options = {}) {
  const costs = structuredClone(savedCosts || []); const standard = (key) => defaults.find((d) => d.key === key);
  const soundRules = Array.isArray(options.soundTechRules) ? options.soundTechRules : [];
  const techCents = (fallbackCents) => {
    const r = soundTechCostFor({ rules: soundRules, date: event.event_date, receptionHours: event.reception_hours, fallback: (fallbackCents || 0) / 100 });
    return r.source === "official" ? Math.round(r.amount * 100) : null;
  };
  const activeSoundLine = () => costs.some((c) => c.category === "sonorização" && !c.excluded && (c.amount_cents || 0) > 0);
  for (const m of musicians.filter((m) => m.event_id === event.id)) {
    if (costs.some((c) => c.scale_id === m.id)) continue;
    const isTech = isSoundTechRole(m.role);
    const specific = standard(`musician:${m.musician_id}`) ?? standard(`role:${m.role}`);
    const official = isTech && !specific ? techCents(standard("cost:sonorização")?.amount_cents) : null;
    const cents = specific?.amount_cents ?? official ?? standard("general:musician")?.amount_cents ?? 0;
    const line = { id: makeId(), scale_id: m.id, musician_id: m.musician_id, description: `${m.name} — ${m.role || "Músico"}`, category: "musician", status: "predicted", amount_cents: cents, default_cents: cents, notes: "" };
    if (isTech) line.sound_tech = true;
    costs.push(isTech && activeSoundLine() ? { ...excludeCost(line), notes: "Técnico já coberto pela linha Sonorização (sem duplicar)." } : line);
  }
  if (Array.isArray(savedCosts)) return costs;
  const techInScale = scaleHasSoundTech(musicians, event.id);
  const categories = [{ key: "cost:sonorização", category: "sonorização", description: "Sonorização", enabled: event.has_sound && !techInScale }, { key: "cost:transporte", category: "transporte", description: "Transporte / deslocamento", enabled: event.has_transport }, { key: "cost:operacional", category: "operacional", description: "Operacional", enabled: true }];
  for (const item of categories) {
    const rule = standard(item.key);
    if (!item.enabled || !rule || rule.amount_cents <= 0 || costs.some((c) => c.default_key === item.key || c.category === item.category)) continue;
    const cents = item.category === "sonorização" ? techCents(rule.amount_cents) ?? rule.amount_cents : rule.amount_cents;
    costs.push({ id: makeId(), default_key: item.key, category: item.category, description: item.description, status: "predicted", amount_cents: cents, default_cents: cents, notes: "" });
  }
  return costs;
}
export function describeReception(event) { const hours = Number(event.reception_hours); const hasDuration = Number.isFinite(hours) && hours > 0; if (event.has_reception === true || hasDuration) return ["Sim", hasDuration ? `${hours}h` : "Duração não informada", event.reception_formation, event.reception_instruments].filter(Boolean).join(" • "); return event.has_reception === false ? "Não" : "Não informado"; }
export function monthlyCommitments(events, sheets, ledger, date = today()) {
  const currentMonth = date.slice(0, 7), groups = new Map(), overdueReceipts = [], arrears = []; const bucket = (month) => { if (!groups.has(month)) groups.set(month, { month, musician: 0, other: 0, total: 0, receivable: 0, receipts: [], unchecked: 0, items: [] }); return groups.get(month); }; bucket(currentMonth);
  for (const event of events) { if (isCancelledEvent(event)) continue; const sheet = sheets.find((s) => s.event_id === event.id), summary = forecastEventSummary(event, sheet, ledger,date); if (!summary?.checked && event.event_date >= date) bucket(event.event_date.slice(0, 7)).unchecked++; if(!summary)continue;
    if (summary.open > 0) { const manual = typeof sheet?.expected_receipt_on === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sheet.expected_receipt_on), due = expectedReceiptDate(event, sheet), receipt = { event_id: event.id, event_name: event.client_name, amount: summary.open, due_on: due, date_source: manual ? "manual" : "event", overdue: due ? due < date : false, estimated:summary.estimated }; if (!due || due < date) overdueReceipts.push(receipt); else { const group = bucket(due.slice(0, 7)); group.receivable += summary.open; group.receipts.push(receipt); } }
    if (!event.event_date || event.event_date < date) continue; for (const cost of summary.costs) { const amount = Math.max(cost.amount_cents - (cost.paid || 0), 0); if (amount <= 0) continue; const manualDue = typeof cost.due_on === "string" && /^\d{4}-\d{2}-\d{2}$/.test(cost.due_on) && cost.due_on <= event.event_date, due = manualDue ? cost.due_on : event.event_date, item = { event_id: event.id, event_name: event.client_name, event_date: event.event_date, cost_id: cost.id, description: cost.description, category: cost.category, amount, due_on: due, date_source: manualDue ? "manual" : "event", overdue: due < date, estimated:summary.estimated };
    // Data manual de pagamento já vencida (evento ainda futuro): obrigação em atraso, não some para a data do evento.
    if (item.overdue) { arrears.push(item); continue; } const group = bucket(due.slice(0, 7)); group.items.push(item); group.total += amount; if (cost.category === "musician") group.musician += amount; else group.other += amount; }
  }
  let cumulative = 0, cumulativeReceivable = 0; const months = [...groups.values()].sort((a,b)=>a.month.localeCompare(b.month)).map((group)=>{ group.items.sort((a,b)=>a.due_on.localeCompare(b.due_on)||String(a.event_name).localeCompare(String(b.event_name))); group.receipts.sort((a,b)=>a.due_on.localeCompare(b.due_on)); cumulative += group.total; cumulativeReceivable += group.receivable; return {...group,cumulative,cumulativeReceivable,projectedChange:cumulativeReceivable-cumulative}; }); arrears.sort((a,b)=>a.due_on.localeCompare(b.due_on)); return { months, arrears, arrearsTotal: arrears.reduce((n, x) => n + x.amount, 0), overdueReceipts };
}
export function excludeCost(cost) { if (cost.excluded) return { ...cost }; return { ...cost, excluded: true, excluded_amount_cents: cost.amount_cents, amount_cents: 0 }; }
export function restoreCost(cost) { const kept = Object.fromEntries(Object.entries(cost).filter(([key]) => key !== "excluded" && key !== "excluded_amount_cents")); return { ...kept, amount_cents: cost.excluded_amount_cents ?? cost.default_cents ?? 0 }; }

// Read-only decision view. Competence follows the event; liquidity follows due dates.
export function financeDecision(events, sheets, ledger, settings, date = today()) {
  const position = cashPosition(events, sheets, ledger, settings, date);
  const planning = monthlyCommitments(events, sheets, ledger, date);
  const groups = new Map();
  const future = { contract: 0, musician: 0, other: 0, result: 0, events: 0 };
  const bucket = (month) => {
    if (!groups.has(month)) groups.set(month, { month, contract: 0, received: 0, open: 0, costs: 0, musician: 0, other: 0, realized: 0, pending: 0, result: 0, marginPercent: 0, unchecked: 0 });
    return groups.get(month);
  };
  bucket(date.slice(0, 7));
  for (const event of events) {
    if (isCancelledEvent(event) || !event.event_date) continue;
    const row = bucket(event.event_date.slice(0, 7));
    const summary = forecastEventSummary(event, sheets.find((s) => s.event_id === event.id), ledger,date);
    if (!summary?.checked) row.unchecked++; if(!summary)continue;
    row.contract += summary.contract; row.received += summary.received; row.open += summary.open;
    row.costs += summary.total;
    const musician = summary.costs.filter((cost) => cost.category === "musician").reduce((n, cost) => n + cost.amount_cents, 0);
    row.musician += musician; row.other += summary.total - musician;
    if (event.event_date >= date) {
      future.contract += summary.contract; future.musician += musician;
      future.other += summary.total - musician; future.result += summary.margin; future.events++;
    }
    const pending = summary.estimated ? openCostSplit(summary).total : futureEventCosts(event, summary, date).total;
    row.pending += pending; row.realized += summary.estimated?0:summary.total - pending;
    row.result += summary.margin;
    row.marginPercent = row.contract ? row.result / row.contract * 100 : 0;
  }
  // Undated/previous-month receipts remain visible as uncertain; never finance dated obligations.
  const days = new Map();
  const add = (on, delta) => days.set(on, (days.get(on) || 0) + delta);
  for (const row of planning.months) {
    bucket(row.month);
    for (const receipt of row.receipts) add(receipt.due_on, receipt.amount);
    for (const item of row.items) add(item.due_on, -item.amount);
  }
  for (const item of planning.arrears) add(date, -item.amount);
  const timeline = [...days].sort(([a], [b]) => a.localeCompare(b)).map(([on, change]) => ({ on, change }));
  // Minimum capital required at each boundary, considering every later prefix, not sum of deficits.
  let required = 0;
  for (let i = timeline.length - 1; i >= 0; i--) {
    timeline[i].reserveAfter = required;
    required = Math.max(0, required - timeline[i].change);
  }
  let balance = position.cash;
  for (const item of timeline) { balance += item.change; item.balance = balance; }
  const months = [...groups.values()].sort((a, b) => a.month.localeCompare(b.month));
  for (const row of months) {
    const flow = planning.months.find((p) => p.month === row.month);
    row.receivable = flow?.receivable || 0;
    row.commitments = (flow?.total || 0) + (row.month === date.slice(0, 7) ? planning.arrearsTotal : 0);
    row.coverage = row.receivable - row.commitments;
    row.need = Math.max(0, -row.coverage);
    if (row.month < date.slice(0, 7)) continue;
    const through = timeline.filter((item) => item.on.slice(0, 7) <= row.month);
    row.projected = through.at(-1)?.balance ?? position.cash;
    let nextRequired = 0;
    const later = timeline.filter((item) => item.on.slice(0, 7) > row.month);
    for (let i = later.length - 1; i >= 0; i--) nextRequired = Math.max(0, nextRequired - later[i].change);
    row.reserve = nextRequired; row.free = row.projected - nextRequired;
    row.withoutReceipts = position.cash - row.commitments;
  }
  return { cash: position.cash, future, projected: balance, reserve: required, free: position.cash - required,
    deficit: Math.max(0, required - position.cash), months, timeline,
    uncertainReceivable: planning.overdueReceipts.reduce((n, r) => n + r.amount, 0),
    unchecked: events.filter((event) => !isCancelledEvent(event) && event.event_date >= date && sheets.find((s) => s.event_id === event.id)?.status !== "checked").length };
}
