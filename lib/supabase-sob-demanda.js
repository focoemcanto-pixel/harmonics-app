// Cliente Supabase do navegador carregado sob demanda.
// Com a Hoje renderizada no servidor, o dial não precisa do supabase-js (com tempo real, ~60 KB comprimidos)
// para hidratar: ele chega depois, para a sessão e a releitura em segundo plano.
let promessa = null;

export function carregarSupabase() {
  if (!promessa) {
    promessa = import('@/lib/supabase')
      .then((m) => m.getSupabase())
      .catch((erro) => {
        promessa = null; // falha de rede: a próxima chamada tenta de novo
        throw erro;
      });
  }
  return promessa;
}
