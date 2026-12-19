import type { ReactNode } from 'react';

/*
 * As marcas de um texto legal que ainda não foi aprovado. Enquanto
 * `politicaDeContasNoAr` (src/site.ts) for `false`, a política nova e os termos
 * da conta só aparecem no laboratório, com a tarja; no build de produção as
 * duas páginas respondem 404.
 *
 * `AConfirmar` marca cada ponto que depende de uma decisão de Pedro ou da casa.
 * O build cai se a chave for ligada com alguma marca destas ainda no texto, ou
 * com `versaoDosTermos` ainda dizendo "rascunho" (next.config.ts): nenhuma
 * chega ao ar.
 */
export function TarjaDeRascunho() {
  /* Mostrando o site a alguém (NEXT_PUBLIC_DEMONSTRACAO, README): sem a tarja. */
  if (process.env.NEXT_PUBLIC_DEMONSTRACAO === '1') return null;
  return (
    <p className="rascunho" role="note">
      <b>RASCUNHO — não publicado.</b> Texto em aprovação: ainda não vale como política nem como termo.
    </p>
  );
}

export function AConfirmar({ children }: { children: ReactNode }) {
  return <mark className="a-confirmar">[A confirmar: {children}]</mark>;
}
