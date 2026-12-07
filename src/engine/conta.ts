/*
 * A camada única entre as telas e a conta de cliente (Engine D-162).
 *
 * Diferente do resto (src/engine/navegador.ts), a conta NÃO fala direto com o
 * Engine: o navegador chama /conta-api/<ação> neste domínio e o site repassa
 * (rewrite em next.config.ts). A sessão é um cookie HttpOnly que o Engine grava
 * pela resposta repassada; o script não lê nem guarda nada dela. Senha e código
 * só existem no campo do formulário e no corpo da chamada: nunca em
 * localStorage, sessionStorage, endereço ou log.
 *
 * Só o laboratório (`next dev` sem `NEXT_PUBLIC_SITE_DADOS=engine`) responde
 * pela conta simulada (src/engine/simulado/conta.ts); no build de produção esse
 * arquivo nem entra no pacote.
 *
 * Quem não tem conta não chama nada daqui: as telas, a sacola e o header
 * olham antes o cookie de aviso (src/conta/aviso.ts), que não custa rede.
 */
import * as sdk from './sdk-0.10.0/account.js';
import type { AccountData, AccountExportData, AccountHistoryData, AccountSignupInput } from './sdk-0.10.0/account.js';
import { contaMudou, esquecerAviso } from '../conta/aviso';

export { RestaurantsAccountError } from './sdk-0.10.0/account.js';
export type {
  AccountConfigData,
  AccountData,
  AccountExportData,
  AccountHistoryData,
  AccountOrderData,
  AccountReservationData,
} from './sdk-0.10.0/account.js';

type Conta = Pick<
  typeof sdk,
  | 'signUp' | 'confirmSignUp' | 'resendAccountCode' | 'signIn' | 'signOut' | 'requestPasswordReset' | 'resetPassword' | 'changePassword'
  | 'fetchAccount' | 'updateAccount' | 'fetchAccountHistory' | 'announceAccountOrder' | 'exportAccount' | 'deleteAccount'
>;

/* O simulado, só no `next dev` sem `NEXT_PUBLIC_SITE_DADOS=engine`; senão vale o SDK. */
async function conta(): Promise<Conta> {
  if (process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_SITE_DADOS !== 'engine') return import('./simulado/conta');
  return sdk;
}

/* Criar conta e conferir a senha custam mais no Engine (o hash é lento de propósito). */
const base = (ms = 15000) => ({ accountBaseUrl: '/conta-api', signal: AbortSignal.timeout(ms) });

export async function criarConta(signup: AccountSignupInput): Promise<void> {
  return (await conta()).signUp({ ...base(20000), signup });
}

/** Confirma o cadastro com o código do e-mail. A conta nasce e a pessoa já entra. */
export async function confirmarConta(code: string): Promise<AccountData> {
  const dados = await (await conta()).confirmSignUp({ ...base(), code });
  contaMudou();
  return dados;
}

export async function reenviarCodigo(): Promise<void> {
  return (await conta()).resendAccountCode(base());
}

export async function entrar(email: string, password: string, captcha?: string): Promise<AccountData> {
  const dados = await (await conta()).signIn({ ...base(20000), email, password, captcha });
  contaMudou();
  return dados;
}

/** Sai deste navegador. Se a chamada falhar, a sessão continua (o cookie é do Engine): a tela avisa. */
export async function sair(): Promise<void> {
  await (await conta()).signOut(base());
  contaMudou();
}

export async function pedirRecuperacao(email: string, captcha?: string): Promise<void> {
  return (await conta()).requestPasswordReset({ ...base(), email, captcha });
}

/** Troca a senha com o código do e-mail e entra. */
export async function trocarSenhaComCodigo(code: string, password: string): Promise<AccountData> {
  const dados = await (await conta()).resetPassword({ ...base(20000), code, password });
  contaMudou();
  return dados;
}

export async function trocarSenha(current: string, password: string): Promise<void> {
  return (await conta()).changePassword({ ...base(20000), current, password });
}

/**
 * A conta desta sessão, ou `null`: sem sessão (401) ou a casa sem a conta (404,
 * o recurso desligado no Engine). Nos dois casos o cookie de aviso é apagado
 * aqui, e quem chamou trata como "ninguém logado".
 */
export async function lerConta(ms?: number): Promise<AccountData | null> {
  const dados = await (await conta()).fetchAccount(base(ms));
  if (!dados) esquecerAviso();
  return dados;
}

export async function corrigirConta(changes: { name?: string; phone?: string | null; marketing?: boolean }): Promise<AccountData> {
  return (await conta()).updateAccount({ ...base(), changes });
}

export async function lerHistorico(): Promise<AccountHistoryData> {
  return (await conta()).fetchAccountHistory(base());
}

/**
 * Avisa a conta do token do recibo, ANTES de enviar a encomenda: é o que liga o
 * pedido à conta. Nunca lança e espera pouco: se falhar, a encomenda sai do
 * mesmo jeito, só não aparece em Minha conta.
 */
export async function avisarEncomenda(token: string): Promise<boolean> {
  return (await conta()).announceAccountOrder({ ...base(4000), kind: 'order', token });
}

export async function baixarDados(password: string): Promise<AccountExportData> {
  return (await conta()).exportAccount({ ...base(20000), password });
}

export async function apagarConta(password: string): Promise<void> {
  await (await conta()).deleteAccount({ ...base(20000), password });
  contaMudou();
}
