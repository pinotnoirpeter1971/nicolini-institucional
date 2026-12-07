import { metadadosDaPagina } from '../../../../src/metadados';
import { contaOu404, type Endereco } from '../../../../src/conta/servidor';
import { TelaDeRecuperar } from '../../../../src/conta/TelaDeRecuperar';

/* Guardada por 60 s. Recurso Clientes desligado no Engine: 404, sem deploy. */
export const revalidate = 60;

export const metadata = metadadosDaPagina({
  caminho: '/conta/recuperar',
  titulo: 'Recuperar a senha',
  descricao: 'Crie uma senha nova para a sua conta na Nicolini.',
  privada: true,
});

export default async function Pagina({ searchParams }: { searchParams: Endereco }) {
  const conta = await contaOu404(searchParams);
  return <TelaDeRecuperar chaveDoDesafio={conta.chaveDoDesafio} limites={conta.limites} />;
}
