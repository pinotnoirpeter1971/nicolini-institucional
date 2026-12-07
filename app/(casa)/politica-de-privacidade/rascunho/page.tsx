import { notFound } from 'next/navigation';
import { PoliticaComContas } from '../../../../src/legal/PoliticaComContas';
import { metadadosDaPagina } from '../../../../src/metadados';
import { laboratorio, politicaDeContasNoAr } from '../../../../src/site';

/*
 * O RASCUNHO da política nova (conta de cliente), só no laboratório: no build
 * de produção responde 404, e a política no ar continua a de
 * /politica-de-privacidade. Quando Pedro aprovar o texto e ligar
 * `politicaDeContasNoAr` (src/site.ts), a política nova passa para lá e este
 * endereço deixa de existir.
 */
export const metadata = metadadosDaPagina({
  caminho: '/politica-de-privacidade/rascunho',
  titulo: 'Política de privacidade (rascunho)',
  descricao: 'Rascunho da política de privacidade com a conta de cliente. Não publicado.',
  privada: true,
});

export default function Pagina() {
  if (!laboratorio || politicaDeContasNoAr) notFound();
  return <PoliticaComContas rascunho />;
}
