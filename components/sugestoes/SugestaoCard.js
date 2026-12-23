import Disco, { Ficha } from './Disco';

function formatDateBR(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';

  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(d);
}

function getSongFlags(song) {
  const hasTitle = Boolean(String(song?.title || '').trim());
  const hasArtist = Boolean(String(song?.artist || '').trim());
  const hasThumb = Boolean(song?.thumbnail_url);
  const hasYoutube = Boolean(song?.youtube_id || song?.youtube_url);
  const hasGenre = Boolean(song?.genre?.id);
  const hasMoment = Boolean(song?.moment?.id);

  const hasError = !hasTitle || !hasArtist;
  const isPending = !hasError && (!hasGenre || !hasMoment || !hasYoutube || !hasThumb);

  return {
    hasThumb,
    hasYoutube,
    hasError,
    isPending,
  };
}

export default function SugestaoCard({
  song,
  onEdit,
  onDelete,
  onToggleFeatured,
  onToggleActive,
}) {
  const genreName = song?.genre?.name || 'Sem gênero';
  const momentName = song?.moment?.name || 'Sem momento';
  const sourceType = String(song?.source_type || '—');
  const tags = (song?.song_tags || []).map((item) => item?.tag?.name).filter(Boolean);
  const safeTitle = String(song?.title || 'Música').trim();
  const { hasThumb, hasYoutube, hasError, isPending } = getSongFlags(song);
  const situacao = hasError ? 'Com erro' : !song?.is_active ? 'Inativa' : isPending ? 'Incompleta' : song?.is_featured ? 'Destaque' : 'Ativa';

  return (
    <Disco grupo="biblioteca" titulo={safeTitle} linha={[song?.artist || 'Sem artista', genreName].join(', ')} situacao={situacao} tom={hasError ? 'erro' : !song?.is_active ? 'inativa' : isPending ? 'pendente' : song?.is_featured ? 'destaque' : 'ativa'} capa={song?.thumbnail_url || ''}>
      <Ficha dados={[['Gênero', genreName], ['Momento', momentName], ['Vídeo', hasYoutube ? 'Vinculado' : 'Falta'], ['Capa', hasThumb ? 'Carregada' : 'Falta'], ['Origem', sourceType], ['Destaque', song?.is_featured ? 'Sim' : 'Não'], ['Tags', tags.join(', ') || 'Nenhuma'], ['Atualizada em', formatDateBR(song?.updated_at)]]} />
      {song?.description ? <p className="hx-obs">{song.description}</p> : null}
      <div className="hx-acoes">
        <button type="button" className="hx-laca" onClick={() => onEdit(song)}>Editar</button>
        <button type="button" className="hx-liga" onClick={() => onToggleActive(song)}>{song?.is_active ? 'Desativar' : 'Ativar'}</button>
        <button type="button" className="hx-liga" onClick={() => onToggleFeatured(song)}>{song?.is_featured ? 'Remover destaque' : 'Destacar'}</button>
        <button type="button" className="hx-liga perigo" onClick={() => onDelete(song)}>Excluir</button>
      </div>
    </Disco>
  );
}
