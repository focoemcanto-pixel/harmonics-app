import Abertura from '@/components/hoje/Abertura';

// A camada de abertura fica no layout do segmento: vai no primeiro HTML que o servidor envia, junto com o palco,
// e não lê sessão (cookies/headers), para não mudar o que é dinâmico na Hoje.
export default function HojeLayout({ children }) {
  return (
    <>
      {children}
      <Abertura />
    </>
  );
}
