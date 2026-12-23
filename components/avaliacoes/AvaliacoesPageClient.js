'use client';

import { useEffect, useMemo, useState } from 'react';
import AvaliacaoCard from '@/components/avaliacoes/AvaliacaoCard';

export default function AvaliacoesPageClient() {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadReviews() {
    try {
      setLoading(true);
      setError('');

      const response = await fetch('/api/admin/reviews', {
        cache: 'no-store',
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data?.error || 'Erro ao carregar avaliações');
      }

      setReviews(Array.isArray(data?.reviews) ? data.reviews : []);
    } catch (err) {
      console.error(err);
      setError(err?.message || 'Erro ao carregar avaliações');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReviews();
  }, []);

  const [pagina, setPagina] = useState(0);
  const atual = reviews[pagina];

  const average = useMemo(() => {
    if (!reviews.length) return '0.0';
    const total = reviews.reduce((sum, item) => sum + Number(item.rating || 0), 0);
    return (total / reviews.length).toFixed(1);
  }, [reviews]);

  const recommendCount = reviews.filter((item) => item?.would_recommend).length;
  const withComment = reviews.filter((item) => item?.testimonial).length;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="hx-titulo hidden md:block">Depoimentos</h1>
        <p className="text-[17px] leading-snug text-slate-500">{loading ? 'Abrindo o livro…' : error ? 'Não foi possível abrir os depoimentos.' : reviews.length ? `Nota ${average.replace('.', ',')} em ${reviews.length} ${reviews.length === 1 ? 'depoimento' : 'depoimentos'}. ${recommendCount} recomendariam, ${withComment} escreveram.` : 'O livro ainda está em branco.'}</p>
      </header>

      {error ? <div role="alert" className="hx-aviso erro">{error} <button type="button" className="hx-liga" onClick={loadReviews}>Tentar novamente</button></div> : null}

      {!loading && !error ? (
        <section className="hx-livro" aria-label="Livro de depoimentos">
          {atual ? <AvaliacaoCard key={atual.id} item={atual} /> : <p>As palavras dos noivos aparecem nesta página depois do evento.</p>}
          {reviews.length > 1 ? (
            <nav aria-label="Páginas do livro">
              <button type="button" className="hx-liga" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>Anterior</button>
              <span>{pagina + 1} de {reviews.length}</span>
              <button type="button" className="hx-liga" disabled={pagina >= reviews.length - 1} onClick={() => setPagina(pagina + 1)}>Próximo</button>
            </nav>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
