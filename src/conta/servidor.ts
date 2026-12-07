import { notFound } from 'next/navigation';
import { cenarioDoLaboratorio, configDeContas } from '../engine/fonte';
import { modulos } from '../menu-do-site';
import { politicaDeContasVale } from '../site';

export type Endereco = Promise<Record<string, string | string[] | undefined>>;

/*
 * O que toda tela da conta lê no servidor: se a casa tem o recurso Clientes
 * ligado no Engine (leitura guardada por 60 s, a mesma do header). Desligado,
 * a tela responde 404, e volta sozinha quando o recurso for ligado, sem deploy.
 *
 * `cadastro` diz o que a tela de criar conta mostra: 'em-breve' enquanto a
 * política nova não está no ar (`politicaDeContasNoAr`, src/site.ts), 'fechado'
 * quando a casa fechou os cadastros no Engine, 'aberto' no resto.
 */
export async function contaOu404(searchParams: Endereco) {
  const config = modulos.conta ? await configDeContas(await cenarioDoLaboratorio(searchParams)) : null;
  if (!config) notFound();
  const cadastro: 'aberto' | 'fechado' | 'em-breve' = !politicaDeContasVale ? 'em-breve' : config.signupOpen ? 'aberto' : 'fechado';
  return { cadastro, chaveDoDesafio: config.captchaSiteKey, limites: config.limits };
}
