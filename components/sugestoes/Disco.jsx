'use client';

import Image from 'next/image';

/* Uma música por linha: o disco mostra a capa no selo, o toque abre a ficha. */
export default function Disco({ titulo, linha, situacao, tom, capa, grupo, children }) {
  return (
    <li className="hx-disco" data-tom={tom}>
      <details name={grupo}>
        <summary>
          <i aria-hidden="true">{capa ? <Image src={capa} alt="" width={44} height={44} unoptimized /> : null}</i>
          <span className="min-w-0"><b>{titulo}</b><small>{linha}</small></span>
          <em>{situacao}</em>
        </summary>
        <div className="hx-disco-corpo">{children}</div>
      </details>
    </li>
  );
}

export function Ficha({ dados }) {
  return <dl className="hx-dados">{dados.map(([rotulo, valor]) => <div key={rotulo}><dt>{rotulo}</dt><dd>{valor}</dd></div>)}</dl>;
}
