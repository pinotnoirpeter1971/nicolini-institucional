import { metadadosDaPagina } from '../../../../src/metadados';
import { contaOu404, type Endereco } from '../../../../src/conta/servidor';
import { TelaDeEntrar } from '../../../../src/conta/TelaDeEntrar';

/* Guardada por 60 s. Recurso Clientes desligado no Engine: 404, sem deploy. */
export const revalidate = 60;

export const metadata = metadadosDaPagina({
  caminho: '/conta/entrar',
  titulo: 'Entrar',
  descricao: 'Entre na sua conta na Nicolini.',
  privada: true,
});

export default async function Pagina({ searchParams }: { searchParams: Endereco }) {
  const { cadastro, chaveDoDesafio } = await contaOu404(searchParams);
  return <TelaDeEntrar cadastro={cadastro} chaveDoDesafio={chaveDoDesafio} />;
}
