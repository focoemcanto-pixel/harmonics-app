'use client';

// Medidor: visor escuro com leitura em âmbar. O tom aparece só na luz ao lado do nome.
export default function AdminSummaryCard({
  label,
  value,
  helper,
  tone = 'default',
  size = 'default',
}) {
  return (
    <div className={`hx-medidor ${size === 'highlight' ? 'hx-medidor-destaque' : ''}`} data-tom={tone}>
      <span className="hx-medidor-nome">{label}</span>
      <strong>{value}</strong>
      {helper ? <small>{helper}</small> : null}
    </div>
  );
}
