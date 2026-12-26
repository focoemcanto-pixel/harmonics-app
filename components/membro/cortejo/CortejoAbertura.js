// Abertura Cortejo Amethyst (primeira carga real). Sem dados nem identidade antes da checagem de acesso.
// Compatível com o servidor: a mesma marcação é a casca do layout (Suspense) e a tela de carregamento do painel.
// A animação é alinhada ao início do documento (atraso negativo = tempo já decorrido), então a troca de uma
// para a outra não recomeça o movimento. Movimento reduzido: quadro estático.
export default function CortejoAbertura({ title = 'Preparando sua agenda', message = 'Organizando seus eventos e repertórios.', label = 'Harmonics Member', elapsedMs = 0, error = '', onRetry, onBack }) {
  return <main className="am-ab" aria-busy={!error} suppressHydrationWarning style={{ '--ab-t': `-${Math.max(0, Math.round(elapsedMs))}ms` }}>
    <img className="am-ab-cena" src="/membro/cortejo/poster-mini.jpg" alt="" aria-hidden="true" fetchPriority="high" decoding="async" />
    <span className="am-ab-scrim" aria-hidden="true" />
    <div className="am-ab-c">
      <span className="am-ab-h" aria-hidden="true">H</span>
      <p className="am-ab-l">{label}</p>
      <h1>{error ? 'Não foi possível abrir' : title}</h1>
      <p role={error ? 'alert' : 'status'} className="am-ab-m">{error || message}</p>
      {!error ? <span className="am-ab-fio" aria-hidden="true"><i /></span> : <div className="am-ab-ac">
        {onRetry ? <button type="button" className="am-b1" onClick={onRetry}>Tentar novamente</button> : null}
        {onBack ? <button type="button" className="am-b3" onClick={onBack}>Voltar</button> : null}
      </div>}
    </div>
  </main>;
}
