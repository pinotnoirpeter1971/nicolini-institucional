/*
 * "Há um código a caminho neste navegador." O pedido em si (o e-mail, a senha
 * do cadastro) fica no Engine, preso a um cookie HttpOnly de 15 minutos; aqui
 * vai só esta marca, para a etapa do código reabrir se o celular recarregar a
 * aba quando a pessoa volta do aplicativo de e-mail. Não guarda e-mail, senha,
 * código nem token: só qual fluxo, quando o código foi pedido e até quando vale.
 */
const CHAVE = 'nicolini:conta:codigo';
const VALE_MS = 15 * 60 * 1000;

export type Fluxo = 'criar' | 'recuperar';
type Marca = { fluxo: Fluxo; enviadoEm: number; ate: number };

export function lembrarCodigo(fluxo: Fluxo, reenvio = false) {
  try {
    const agora = Date.now();
    const anterior = reenvio ? codigoEmCurso(fluxo) : null;
    sessionStorage.setItem(CHAVE, JSON.stringify({ fluxo, enviadoEm: agora, ate: anterior?.ate ?? agora + VALE_MS } satisfies Marca));
  } catch {
    /* sem armazenamento: a etapa só não reabre depois de recarregar */
  }
}

export function codigoEmCurso(fluxo: Fluxo): Marca | null {
  try {
    const marca = JSON.parse(sessionStorage.getItem(CHAVE) ?? 'null') as Marca | null;
    return marca && marca.fluxo === fluxo && Number.isFinite(marca.ate) && marca.ate > Date.now() ? marca : null;
  } catch {
    return null;
  }
}

export function esquecerCodigo() {
  try {
    sessionStorage.removeItem(CHAVE);
  } catch {
    /* nada a apagar */
  }
}
