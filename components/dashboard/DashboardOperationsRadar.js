'use client';

import Link from 'next/link';
import AdminSectionTitle from '../admin/AdminSectionTitle';

const items = [
  {
    key: 'contratosPendentes',
    title: 'Contratos pendentes',
    helper: 'Fluxos contratuais ainda não concluídos e que exigem avanço operacional.',
    tone:
      'border-violet-200 bg-[linear-gradient(180deg,#faf7ff_0%,#f5f3ff_100%)] text-violet-800',
    badgeTone: 'bg-violet-600 text-white',
    href: '/eventos',
  },
  {
    key: 'pagamentosPendentes',
    title: 'Pagamentos pendentes',
    helper: 'Eventos com saldo em aberto e risco de pressão no caixa do período.',
    tone:
      'border-amber-200 bg-[linear-gradient(180deg,#fffaf0_0%,#fffbeb_100%)] text-amber-800',
    badgeTone: 'bg-amber-500 text-white',
    href: '/pagamentos',
  },
  {
    key: 'repertoriosAguardandoAcao',
    title: 'Repertórios aguardando ação',
    helper: 'Repertórios não finalizados, reabertos ou ainda sem fechamento do cliente.',
    tone:
      'border-sky-200 bg-[linear-gradient(180deg,#f3fbff_0%,#eff6ff_100%)] text-sky-800',
    badgeTone: 'bg-sky-500 text-white',
    href: '/repertorios',
  },
  {
    key: 'escalasIncompletas',
    title: 'Escalas incompletas',
    helper: 'Escalas com pendência ou recusa de músico, exigindo nova ação do admin.',
    tone:
      'border-rose-200 bg-[linear-gradient(180deg,#fff5f6_0%,#fff1f2_100%)] text-rose-800',
    badgeTone: 'bg-rose-500 text-white',
    href: '/escalas',
  },
];

function RadarCard({ item, value }) {
  const isZero = value === 0;

  return (
    <div
      className={`relative min-w-0 rounded-[24px] border px-5 py-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${item.tone}`}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.45),transparent_34%)]" />

      <div className="relative z-10 flex h-full min-w-0 flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="break-words text-[12px] font-black uppercase tracking-[0.1em] opacity-80">
              {item.title}
            </div>
          </div>

          <div
            className={`rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-[0.08em] ${
              isZero ? 'bg-white/80 text-[#0f172a]' : item.badgeTone
            }`}
          >
            {isZero ? 'Ok' : 'Ação'}
          </div>
        </div>

        <div className="text-[34px] font-black leading-none tracking-[-0.04em]">
          {value}
        </div>

        <div className="min-w-0 max-w-[28rem] whitespace-normal break-words text-[13px] font-semibold leading-6 opacity-80 line-clamp-3">
          {item.helper}
        </div>

        <div className="mt-auto flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="min-w-0 break-words text-[12px] font-black uppercase tracking-[0.08em] text-[#475569]">
            {isZero ? 'Sem pendências agora' : 'Requer acompanhamento'}
          </div>

          <Link
            href={item.href}
            className="inline-flex w-full min-w-[132px] shrink-0 items-center justify-center whitespace-nowrap rounded-[16px] bg-white/90 px-4 py-3 text-[12px] font-black text-[#0f172a] shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:bg-white sm:w-auto"
          >
            Ver detalhes
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function DashboardOperationsRadar({ summary }) {
  return (
    <section className="rounded-[24px] border border-[#e4e7ec] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] md:p-6">
      <AdminSectionTitle
        title="Atenção agora"
        subtitle="Radar operacional com pendências reais que merecem leitura e ação imediata."
      />

      <div className="mt-4 flex gap-4 overflow-x-auto pb-2 md:hidden" tabIndex={0} role="region" aria-label="Radar da operação">
        {items.map((item) => {
          const value = Number(summary?.[item.key] || 0);
          return (
            <div key={item.key} className="w-[88%] shrink-0">
              <RadarCard item={item} value={value} />
            </div>
          );
        })}
      </div>

      <div className="mt-4 hidden grid-cols-1 gap-4 md:grid md:grid-cols-2">
        {items.map((item) => {
          const value = Number(summary?.[item.key] || 0);
          return <RadarCard key={item.key} item={item} value={value} />;
        })}
      </div>
    </section>
  );
}
