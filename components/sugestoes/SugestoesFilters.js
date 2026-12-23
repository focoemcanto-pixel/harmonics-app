export default function SugestoesFilters({
  search,
  statusFilter,
  genreFilter,
  featuredFilter,
  genres,
  onSearchChange,
  onStatusChange,
  onGenreChange,
  onFeaturedChange,
  total,
  sourceFilter,
  onSourceChange,
}) {
  return (
    <section aria-label="Filtrar músicas">
      <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-3">
        <label className="hx-campo">Buscar<input type="search" value={search} onChange={(e) => onSearchChange(e.target.value)} placeholder="Música, artista ou tag" autoComplete="off" /></label>
        <label className="hx-campo">Situação
          <select value={statusFilter} onChange={(e) => onStatusChange(e.target.value)}>
            <option value="todos">Todas</option>
            <option value="ativas">Ativas</option>
            <option value="inativas">Inativas</option>
            <option value="pendentes">Pendentes</option>
            <option value="erro">Com erro</option>
          </select>
        </label>
      </div>
      <details className="hx-indice mt-3">
        <summary>{total} {total === 1 ? 'música' : 'músicas'}. Mais filtros</summary>
        <div className="grid grid-cols-2 gap-3 pb-3 md:grid-cols-3">
          <label className="hx-campo">Gênero<select value={genreFilter} onChange={(e) => onGenreChange(e.target.value)}><option value="todos">Todos</option>{genres.map((genre) => <option key={genre} value={genre}>{genre}</option>)}</select></label>
          <label className="hx-campo">Destaque<select value={featuredFilter} onChange={(e) => onFeaturedChange(e.target.value)}><option value="todos">Tanto faz</option><option value="featured">Só destaques</option><option value="nao-featured">Sem destaque</option></select></label>
          <label className="hx-campo">Origem<select value={sourceFilter} onChange={(e) => onSourceChange(e.target.value)}><option value="todos">Todas</option><option value="admin">Cadastrada aqui</option><option value="imported">Importada</option></select></label>
        </div>
      </details>
    </section>
  );
}
