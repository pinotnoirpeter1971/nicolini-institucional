/*
 * LABORATÓRIO: a conta de cliente respondida no próprio navegador, sem Engine.
 * Mesmas funções, mesmas respostas e mesmos erros do SDK
 * (`RestaurantsAccountError` com `status`, `reason` e `retryAfterSeconds`),
 * para as telas tratarem a resposta simulada exatamente como a real.
 *
 * O que no Engine fica no banco e em cookies `HttpOnly`, aqui fica no
 * localStorage deste navegador (prefixo `nicolini:laboratorio:`): as contas, a
 * sessão e o pedido de código em curso. Não é segurança, é cenário: a senha
 * vira um resumo simples e o código é sempre o mesmo. Nada daqui entra no
 * build de produção (src/engine/conta.ts só importa este arquivo no `next dev`).
 */
import {
  RestaurantsAccountError,
  accountHintCookie,
  type AccountData,
  type AccountExportData,
  type AccountHistoryData,
  type AccountOrderData,
  type AccountReservationData,
  type AccountSignupInput,
  type PublicOrderReceiptData,
} from '../sdk-0.10.0/index.js';
import { casaNoEngine } from '../../site';

type Base = { accountBaseUrl: string; signal?: AbortSignal };

/** O código que o laboratório aceita no lugar do que chegaria por e-mail. */
export const CODIGO_DO_LABORATORIO = '12345678';
/** Digitar este código mostra o estado "o código venceu". */
export const CODIGO_VENCIDO = '00000000';
/** A conta que o painel do laboratório cria, já com encomendas e reservas. */
export const CONTA_DE_EXEMPLO = { nome: 'Marina Exemplo', email: 'marina@exemplo.test', senha: 'laboratorio' };

export const CENARIOS_DA_CONTA = {
  normal: 'Conta: respostas normais',
  limite: 'Conta: muitas tentativas (429)',
  falha: 'Conta: Engine fora do ar (503)',
} as const;
export type CenarioDaConta = keyof typeof CENARIOS_DA_CONTA;

const CHAVE = 'nicolini:laboratorio:conta:';
const ler = <T,>(nome: string, padrao: T): T => {
  try {
    const v = localStorage.getItem(CHAVE + nome);
    return v ? (JSON.parse(v) as T) : padrao;
  } catch {
    return padrao;
  }
};
const gravar = (nome: string, valor: unknown) => {
  try {
    if (valor === null) localStorage.removeItem(CHAVE + nome);
    else localStorage.setItem(CHAVE + nome, JSON.stringify(valor));
  } catch {
    /* sem armazenamento: o laboratório só não lembra */
  }
};

export const cenarioDaConta = (): CenarioDaConta => ler<CenarioDaConta>('cenario', 'normal');
export const escolherCenarioDaConta = (nome: CenarioDaConta) => gravar('cenario', nome);

type Guardada = AccountData & {
  senha: string;
  termsVersion: string | null;
  termsAcceptedAt: string | null;
  marketingChangedAt: string | null;
  /** Os tokens avisados antes do envio: é por eles que a encomenda entra em Minha conta. */
  pedidos: string[];
  reservas: AccountReservationData[];
  encomendasDeExemplo?: AccountOrderData[];
};
type Pendente = {
  para: 'signup' | 'reset';
  email: string;
  ate: number;
  enviadoEm: number;
  reenvios: number;
  tentativas: number;
  /** Cadastro com e-mail que já tem conta, ou recuperação de e-mail sem conta: nenhum código vale. */
  semCodigo: boolean;
  cadastro?: { name: string; senha: string; marketing: boolean; termsVersion: string };
};

const contas = () => ler<Record<string, Guardada>>('contas', {});
const pendente = () => ler<Pendente | null>('pendente', null);

/* Um resumo simples, só para o laboratório não guardar a senha como foi digitada. */
function resumo(senha: string) {
  let h = 2166136261;
  for (const c of `nicolini:${senha}`) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return (h >>> 0).toString(36);
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
const erro = (mensagem: string, status: number, code: string, reason: string | null, espera: number | null = null) =>
  new RestaurantsAccountError(mensagem, status, code, reason, espera);
const semSessao = () => erro('Entre na sua conta para continuar.', 401, 'UNAUTHENTICATED', 'session');
const codigoVencido = () => erro('Este código não vale mais. Peça outro.', 400, 'VALIDATION', 'code_expired');
const campoInvalido = (mensagem: string) => erro(mensagem, 400, 'VALIDATION', null);

/* O cookie de aviso é de verdade (é o que o header e a sacola leem). O da sessão, que no Engine é HttpOnly, aqui é o localStorage. */
function avisar(ligado: boolean) {
  document.cookie = `${accountHintCookie(casaNoEngine)}=${ligado ? '1' : ''}; Path=/; SameSite=Lax; Max-Age=${ligado ? 60 * 60 * 24 * 30 : 0}`;
}
function abrirSessao(email: string) {
  gravar('sessao', email);
  avisar(true);
}
function fecharSessao() {
  gravar('sessao', null);
  avisar(false);
}

async function chegar(ms = 500) {
  await esperar(ms);
  const cenario = cenarioDaConta();
  if (cenario === 'falha') throw erro('Serviço indisponível.', 503, 'TEMPORARY', null);
  if (cenario === 'limite') throw erro('Muitas tentativas. Aguarde um pouco e tente de novo.', 429, 'LIMIT', null, 600);
}

function daSessao(): Guardada {
  const email = ler<string | null>('sessao', null);
  const conta = email ? contas()[email] : undefined;
  if (!conta) {
    fecharSessao();
    throw semSessao();
  }
  return conta;
}
function guardar(conta: Guardada) {
  gravar('contas', { ...contas(), [conta.email]: conta });
}
const publica = (c: Guardada): AccountData => ({ name: c.name, email: c.email, phone: c.phone, marketing: c.marketing, createdAt: c.createdAt });

const emailLimpo = (valor: string) => valor.trim().toLowerCase();
function conferirEmail(valor: string) {
  const email = emailLimpo(valor);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw campoInvalido('Confira o e-mail.');
  return email;
}
function conferirNome(valor: string) {
  const nome = valor.trim();
  if (nome.length < 2 || nome.length > 120) throw campoInvalido('Escreva o seu nome.');
  return nome;
}
function conferirSenha(senha: string, email: string) {
  if (senha.length < 8 || senha.length > 128) throw campoInvalido('A senha precisa ter de 8 a 128 caracteres.');
  if (senha.toLowerCase() === email || ['12345678', 'password', 'senha123', 'qwertyui'].includes(senha.toLowerCase()))
    throw erro('Esta senha é fácil de adivinhar. Escolha outra.', 400, 'VALIDATION', 'weak_password');
}
/* A forma guardada do Engine: DDD e número, ou +país. */
function conferirTelefone(valor: string) {
  const digitos = valor.replace(/\D/g, '');
  if (valor.trim().startsWith('+') && !digitos.startsWith('55')) {
    if (!/^[1-9]\d{7,14}$/.test(digitos)) throw campoInvalido('Confira o WhatsApp.');
    return `+${digitos}`;
  }
  const nacional = digitos.startsWith('55') && digitos.length >= 12 ? digitos.slice(2) : digitos;
  if (!/^[1-9]\d(?:[2-9]\d{7}|9\d{8})$/.test(nacional)) throw campoInvalido('Confira o WhatsApp, com DDD.');
  return nacional;
}

function novoPendente(dados: Omit<Pendente, 'ate' | 'enviadoEm' | 'reenvios' | 'tentativas'>) {
  const agora = Date.now();
  gravar('pendente', { ...dados, ate: agora + 15 * 60 * 1000, enviadoEm: agora, reenvios: 0, tentativas: 0 } satisfies Pendente);
}

/** O código em curso confere? Conta a tentativa como o Engine (cinco, depois vence). */
function conferirCodigo(para: Pendente['para'], codigo: string): Pendente {
  const p = pendente();
  if (!p || p.para !== para || p.ate <= Date.now() || p.tentativas >= 5 || codigo === CODIGO_VENCIDO) {
    gravar('pendente', null);
    throw codigoVencido();
  }
  if (p.semCodigo || codigo !== CODIGO_DO_LABORATORIO) {
    gravar('pendente', { ...p, tentativas: p.tentativas + 1 });
    throw erro('Código incorreto. Confira e tente de novo.', 400, 'VALIDATION', 'invalid_code');
  }
  return p;
}

/* ── Criar conta ──────────────────────────────────────────────────────────── */

export async function signUp(input: Base & { signup: AccountSignupInput }): Promise<void> {
  await chegar(800);
  const { signup } = input;
  const email = conferirEmail(signup.email);
  const name = conferirNome(signup.name);
  conferirSenha(signup.password, email);
  novoPendente({
    para: 'signup', email, semCodigo: Boolean(contas()[email]),
    cadastro: { name, senha: resumo(signup.password), marketing: signup.marketing === true, termsVersion: signup.termsVersion },
  });
}

export async function confirmSignUp(input: Base & { code: string }): Promise<AccountData> {
  await chegar();
  const p = conferirCodigo('signup', input.code);
  const agora = new Date().toISOString();
  const conta: Guardada = {
    name: p.cadastro!.name, email: p.email, phone: null, marketing: p.cadastro!.marketing, createdAt: agora, senha: p.cadastro!.senha,
    termsVersion: p.cadastro!.termsVersion, termsAcceptedAt: agora, marketingChangedAt: p.cadastro!.marketing ? agora : null,
    pedidos: [], reservas: [],
  };
  guardar(conta);
  gravar('pendente', null);
  abrirSessao(conta.email);
  return publica(conta);
}

export async function resendAccountCode(_input: Base): Promise<void> {
  await chegar();
  const p = pendente();
  if (!p || p.ate <= Date.now() || p.reenvios >= 3) throw codigoVencido();
  const falta = 60 - Math.floor((Date.now() - p.enviadoEm) / 1000);
  if (falta > 0) throw erro('Aguarde um pouco antes de pedir outro código.', 429, 'LIMIT', 'resend_wait', falta);
  gravar('pendente', { ...p, tentativas: 0, reenvios: p.reenvios + 1, enviadoEm: Date.now() });
}

/* ── Entrar, sair, recuperar ──────────────────────────────────────────────── */

export async function signIn(input: Base & { email: string; password: string }): Promise<AccountData> {
  await chegar(700);
  const conta = contas()[emailLimpo(input.email)];
  if (!conta || conta.senha !== resumo(input.password)) throw erro('E-mail ou senha incorretos.', 403, 'FORBIDDEN', 'invalid_credentials');
  abrirSessao(conta.email);
  return publica(conta);
}

export async function signOut(_input: Base): Promise<void> {
  await esperar(250);
  fecharSessao();
}

export async function requestPasswordReset(input: Base & { email: string; captcha?: string }): Promise<void> {
  await chegar(800);
  const email = conferirEmail(input.email);
  novoPendente({ para: 'reset', email, semCodigo: !contas()[email] });
}

export async function resetPassword(input: Base & { code: string; password: string }): Promise<AccountData> {
  await chegar();
  const p = conferirCodigo('reset', input.code);
  conferirSenha(input.password, '');
  const conta = { ...contas()[p.email], senha: resumo(input.password) };
  guardar(conta);
  gravar('pendente', null);
  abrirSessao(conta.email);
  return publica(conta);
}

function confirmarSenha(senha: string): Guardada {
  const conta = daSessao();
  if (conta.senha !== resumo(senha)) throw erro('Senha incorreta.', 403, 'FORBIDDEN', 'invalid_credentials');
  return conta;
}

export async function changePassword(input: Base & { current: string; password: string }): Promise<void> {
  await chegar();
  const conta = confirmarSenha(input.current);
  conferirSenha(input.password, conta.email);
  guardar({ ...conta, senha: resumo(input.password) });
}

/* ── Minha conta ──────────────────────────────────────────────────────────── */

export async function fetchAccount(_input: Base): Promise<AccountData | null> {
  await chegar(350);
  try {
    return publica(daSessao());
  } catch {
    return null;
  }
}

export async function updateAccount(input: Base & { changes: { name?: string; phone?: string | null; marketing?: boolean } }): Promise<AccountData> {
  await chegar();
  const conta = daSessao();
  const { changes } = input;
  const nova: Guardada = { ...conta };
  if (changes.name !== undefined) nova.name = conferirNome(changes.name);
  if (changes.phone !== undefined) nova.phone = changes.phone === null || !changes.phone.trim() ? null : conferirTelefone(changes.phone);
  if (changes.marketing !== undefined && changes.marketing !== conta.marketing) {
    nova.marketing = changes.marketing;
    nova.marketingChangedAt = new Date().toISOString();
  }
  guardar(nova);
  return publica(nova);
}

/* As encomendas da conta: as de exemplo e as feitas pela sacola do laboratório com a pessoa logada. */
function encomendas(conta: Guardada): AccountOrderData[] {
  let enviados: Record<string, { recibo: PublicOrderReceiptData }> = {};
  try {
    enviados = JSON.parse(localStorage.getItem('nicolini:laboratorio:enviados') ?? '{}');
  } catch {
    /* sem armazenamento: só as de exemplo */
  }
  const feitas = conta.pedidos.flatMap((token) => {
    const recibo = enviados[token]?.recibo;
    return recibo
      ? [{ number: recibo.number, status: recibo.status, createdAt: recibo.createdAt, estimatedTotalCents: recibo.estimatedTotalCents, currency: recibo.currency, items: recibo.items }]
      : [];
  });
  return [...feitas, ...(conta.encomendasDeExemplo ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function fetchAccountHistory(_input: Base): Promise<AccountHistoryData> {
  await chegar(600);
  const conta = daSessao();
  return { orders: encomendas(conta), reservations: [...conta.reservas].sort((a, b) => b.date.localeCompare(a.date)) };
}

/** Como no SDK, nunca lança: devolve se o aviso foi aceito. */
export async function announceAccountOrder(input: Base & { kind: 'order' | 'reservation'; token: string }): Promise<boolean> {
  try {
    await chegar(200);
    const conta = daSessao();
    if (input.kind === 'order') guardar({ ...conta, pedidos: [input.token, ...conta.pedidos.filter((t) => t !== input.token)].slice(0, 50) });
    return true;
  } catch {
    return false;
  }
}

export async function exportAccount(input: Base & { password: string }): Promise<AccountExportData> {
  await chegar(700);
  const conta = confirmarSenha(input.password);
  return {
    exportedAt: new Date().toISOString(),
    house: 'Empório e Bistrô Nicolini',
    account: { ...publica(conta), termsVersion: conta.termsVersion, termsAcceptedAt: conta.termsAcceptedAt, marketingChangedAt: conta.marketingChangedAt },
    orders: encomendas(conta),
    reservations: conta.reservas,
  };
}

export async function deleteAccount(input: Base & { password: string }): Promise<void> {
  await chegar(700);
  const conta = confirmarSenha(input.password);
  const todas = contas();
  delete todas[conta.email];
  gravar('contas', todas);
  fecharSessao();
}

/* ── Só do painel do laboratório ──────────────────────────────────────────── */

/** O que o aviso do laboratório mostra na etapa do código. */
export function pedidoEmCurso() {
  const p = pendente();
  return p && p.ate > Date.now() ? { para: p.para, semCodigo: p.semCodigo } : null;
}

/** Cria (ou recria) a conta de exemplo, com histórico, e entra nela. `vazia`: sem WhatsApp, sem encomendas e sem reservas. */
export function entrarComExemplo(vazia = false) {
  const dia = (deslocamento: number) => new Date(Date.now() + deslocamento * 86400000).toISOString();
  const linha = (name: string, brand: string | null, saleMode: 'unit' | 'weight', sizeLabel: string | null, unitPriceCents: number, quantity: number) => ({
    productId: null, name, brand, saleMode, sizeLabel, unitPriceCents, quantity,
    lineTotalCents: saleMode === 'weight' ? Math.round((unitPriceCents * quantity) / 1000) : unitPriceCents * quantity,
  });
  const itens = [
    linha('Parmigiano Reggiano 24 meses', 'Latteria Soresina', 'weight', null, 38900, 300),
    linha('Fettuccine all’uovo', 'Rustichella d’Abruzzo', 'unit', '250 g', 3490, 2),
    linha('Chianti Classico 2021', 'Castello di Ama', 'unit', '750 ml', 28900, 1),
  ];
  const total = (linhas: typeof itens) => linhas.reduce((soma, l) => soma + l.lineTotalCents, 0);
  const conta: Guardada = {
    name: CONTA_DE_EXEMPLO.nome, email: CONTA_DE_EXEMPLO.email, phone: vazia ? null : '54999991234', marketing: false, createdAt: dia(-40),
    senha: resumo(CONTA_DE_EXEMPLO.senha), termsVersion: 'laboratorio', termsAcceptedAt: dia(-40), marketingChangedAt: null,
    pedidos: [],
    reservas: vazia ? [] : [
      { date: dia(6).slice(0, 10), arrivalTime: '20:00', partySize: 4, status: 'confirmed', createdAt: dia(-1) },
      { date: dia(-12).slice(0, 10), arrivalTime: '12:30', partySize: 2, status: 'completed', createdAt: dia(-15) },
      { date: dia(-30).slice(0, 10), arrivalTime: '19:30', partySize: 6, status: 'cancelled', createdAt: dia(-33) },
    ],
    encomendasDeExemplo: vazia ? [] : [
      { number: 1042, status: 'new', createdAt: dia(-1), estimatedTotalCents: total(itens), currency: 'BRL', items: itens },
      { number: 1021, status: 'done', createdAt: dia(-18), estimatedTotalCents: total(itens.slice(1)), currency: 'BRL', items: itens.slice(1) },
      { number: 1009, status: 'cancelled', createdAt: dia(-35), estimatedTotalCents: total(itens.slice(0, 1)), currency: 'BRL', items: itens.slice(0, 1) },
    ],
  };
  guardar(conta);
  abrirSessao(conta.email);
}

/** Sai e apaga as contas do laboratório. */
export function recomecarConta() {
  for (const nome of ['contas', 'pendente', 'cenario']) gravar(nome, null);
  fecharSessao();
}
