const text = (v) => String(v ?? "").trim();
// Ceremony is contracted for its actual duration; planning estimates are not contractual limits.
export function isCeremonyService(item = {}) {
  const label = text(item.label).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return item.kind === "ceremony" || /^(cerimonia|celebracao)(\b|$)/.test(label);
}
export function isAnteRoomService(item = {}) {
  const normalized = text(item.label).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  return ["antesala","antessala"].includes(text(item.kind).toLowerCase()) || /^(antess?ala|recepcao musical dos convidados)(\b|$)/.test(normalized);
}
export function anteRoomService(specs) {
  return Array.isArray(specs) ? specs.find(isAnteRoomService) || null : null;
}
export function anteRoomPrice(specs) {
  return Number(anteRoomService(specs)?.price_amount || 0) || 0;
}
export function anteRoomEventProjection(specs, {remove=false}={}) {
  const s=anteRoomService(specs);
  if(!s&&!remove)return {};
  return {has_antesala:!!s,antesala_enabled:!!s,antesala_request_status:s?"approved":null,antesala_requested_by_client:false,antesala_duration_minutes:s?Number(s.duration_minutes):null,antesala_price_increment:s?anteRoomPrice(specs):0};
}
export function normalizeServiceSpecs(input) {
  if (!Array.isArray(input) || input.length > 30)
    throw new Error("Informe uma lista de até 30 serviços.");
  if(input.filter(isAnteRoomService).length>1)throw new Error('Cadastre apenas uma antessala.');
  const ids = new Set();
  return input.map((item, index) => {
    const id = text(item.id || `service-${index + 1}`);
    if (ids.has(id)) throw new Error("Serviço duplicado.");
    ids.add(id);
    const label = text(item.label);
    const duration =
      item.duration_minutes === "" || item.duration_minutes == null
        ? null
        : Number(item.duration_minutes);
    if (
      !label ||
      label.length > 120 ||
      (duration !== null &&
        (!Number.isInteger(duration) || duration <= 0 || duration > 14400))
    )
      throw new Error("Nome ou duração do serviço inválido.");
    const roles = (
      Array.isArray(item.roles) ? item.roles : text(item.roles).split(/[,;\n]/)
    )
      .map(text)
      .filter(Boolean);
    if (roles.length > 40 || roles.some((r) => r.length > 100))
      throw new Error("Instrumentos/funções inválidos.");
    const ante=isAnteRoomService(item);
    const price=item.price_amount===""||item.price_amount==null?null:Number(item.price_amount);
    if(ante && (!Number.isInteger(duration)||duration<1||duration>1440))throw new Error("Informe a duração contratada da antessala.");
    if(ante && price!==null&&(!Number.isFinite(price)||price<0||price>1000000))throw new Error("Valor adicional da antessala inválido.");
    return {
      id,
      kind: ante?"antesala":text(item.kind || "other").slice(0, 60),
      label: ante?"Antessala — recepção musical dos convidados":label,
      ...(ante?{price_amount:price}:{}),
      formation: text(item.formation).slice(0, 120),
      roles,
      duration_minutes: ante ? duration : isCeremonyService(item) ? null : duration,
      notes: text(item.notes).slice(0, 2000),
    };
  });
}
export function getServiceSpecs(row = {}) {
  if (Array.isArray(row.service_specs))
    return normalizeServiceSpecs(row.service_specs);
  const rows = [];
  if (row.formation || row.instruments)
    rows.push({
      id: "primary",
      kind: "primary",
      label: "Cerimônia",
      formation: row.formation,
      roles: row.instruments || "",
      duration_minutes: null,
    });
  if (Number(row.reception_hours) > 0 || row.has_reception === true)
    rows.push({
      id: "reception",
      kind: "reception",
      label: "Receptivo",
      formation: row.reception_formation,
      roles: row.reception_instruments || "",
      duration_minutes:
        Number(row.reception_hours) > 0
          ? Number(row.reception_hours) * 60
          : null,
    });
  return normalizeServiceSpecs(rows);
}
export function durationLabel(minutes) {
  return minutes
    ? minutes % 60 === 0
      ? `${minutes / 60}h`
      : `${minutes} min`
    : "";
}
export function describeService(s) {
  return [
    s.formation,
    s.roles.join(", "),
    isCeremonyService(s) ? "" : durationLabel(s.duration_minutes),
    s.notes,
  ]
    .filter(Boolean)
    .join(" · ");
}
export function servicesText(specs) {
  return specs.map((s) => `${s.label}: ${describeService(s)}`).join("\n");
}
// Only a compatibility projection for existing consumers; service_specs is authoritative.
export function legacyServiceProjection(specs) {
  const main =
    specs.find((s) => s.kind === "primary") ||
    specs.find((s) => s.kind !== "reception" && !isAnteRoomService(s));
  const reception = specs.find((s) => s.kind === "reception");
  return {
    formation: main?.formation || null,
    instruments: main?.roles.join(", ") || null,
    duration_min: main?.duration_minutes || 60,
    reception_formation: reception?.formation || null,
    reception_instruments: reception?.roles.join(", ") || null,
    reception_hours: reception?.duration_minutes
      ? Math.ceil(reception.duration_minutes / 60)
      : 0,
  };
}
