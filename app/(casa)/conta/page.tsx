import { metadadosDaPagina } from '../../../src/metadados';
import { MinhaConta } from '../../../src/conta/MinhaConta';
import { contaOu404, type Endereco } from '../../../src/conta/servidor';

/* Guardada por 60 s, igual para todos: os dados da conta chegam depois, no navegador (/conta-api).
 * Recurso Clientes desligado no Engine: 404, sem deploy. */
export const revalidate = 60;

export const metadata = metadadosDaPagina({
  caminho: '/conta',
  titulo: 'Minha conta',
  descricao: 'Os seus dados, as suas encomendas e as suas reservas na Nicolini.',
  privada: true,
});

export default async function Pagina({ searchParams }: { searchParams: Endereco }) {
  const { limites } = await contaOu404(searchParams);
  return <MinhaConta limites={limites} />;
}
