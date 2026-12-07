import { metadadosDaPagina } from '../../../../src/metadados';
import { contaOu404, type Endereco } from '../../../../src/conta/servidor';
import { TelaDeCriar } from '../../../../src/conta/TelaDeCriar';

/* Guardada por 60 s. Recurso Clientes desligado no Engine: 404, sem deploy. */
export const revalidate = 60;

export const metadata = metadadosDaPagina({
  caminho: '/conta/criar',
  titulo: 'Criar conta',
  descricao: 'Crie a sua conta na Nicolini. É opcional: comprar e reservar sem conta continua igual.',
  privada: true,
});

export default async function Pagina({ searchParams }: { searchParams: Endereco }) {
  const conta = await contaOu404(searchParams);
  return <TelaDeCriar cadastro={conta.cadastro} chaveDoDesafio={conta.chaveDoDesafio} limites={conta.limites} />;
}
