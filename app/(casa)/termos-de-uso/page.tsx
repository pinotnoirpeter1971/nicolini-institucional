import { notFound } from 'next/navigation';
import { TermosDaConta } from '../../../src/legal/TermosDaConta';
import { metadadosDaPagina } from '../../../src/metadados';
import { politicaDeContasNoAr, politicaDeContasVale } from '../../../src/site';

/*
 * Os termos de uso da conta. RASCUNHO enquanto `politicaDeContasNoAr`
 * (src/site.ts) for `false`: aparecem só no laboratório, com a tarja, e o build
 * de produção responde 404.
 */
export const metadata = metadadosDaPagina({
  caminho: '/termos-de-uso',
  titulo: 'Termos de uso da conta',
  descricao: 'As regras da conta no site da Nicolini.',
  privada: !politicaDeContasNoAr,
});

export default function Pagina() {
  if (!politicaDeContasVale) notFound();
  return <TermosDaConta rascunho={!politicaDeContasNoAr} />;
}
