/*
 * "Talvez haja sessão neste navegador?" O Engine grava, junto do cookie da
 * sessão (HttpOnly, que o script não lê), um cookie de aviso legível
 * (`conta-<casa>=1`). O header, a sacola e as telas olham só este aviso: quem
 * não tem conta não gera nenhuma chamada a /conta-api.
 *
 * Este arquivo é o que o header de todas as páginas carrega da conta: fica
 * pequeno de propósito (não importa a camada da conta nem as telas).
 */
import { accountMaybeSignedIn, forgetAccountHint } from '../engine/sdk-0.10.0/account.js';
import { casaNoEngine } from '../site';

const MUDOU = 'nicolini:conta';

export const talvezLogado = () => accountMaybeSignedIn(casaNoEngine);

/** Entrou, saiu ou apagou a conta: quem mostra o estado relê o aviso. */
export const contaMudou = () => window.dispatchEvent(new Event(MUDOU));

/**
 * O Engine respondeu que não há sessão (401), ou que a casa não tem mais a
 * conta (404: o recurso foi desligado): o aviso deixa de valer. No 401 ele
 * mesmo apaga o cookie na resposta; no 404 não, e é este apagar que impede o
 * header, a sacola e o /menu de seguirem perguntando por uma sessão que não
 * existe a cada visita.
 */
export function esquecerAviso() {
  if (talvezLogado()) forgetAccountHint(casaNoEngine);
  contaMudou();
}

/** Para `useSyncExternalStore`: muda ao entrar ou sair nesta aba, e ao voltar a ela (a outra aba pode ter saído). */
export function ouvirConta(aviso: () => void) {
  window.addEventListener(MUDOU, aviso);
  window.addEventListener('focus', aviso);
  window.addEventListener('pageshow', aviso);
  return () => {
    window.removeEventListener(MUDOU, aviso);
    window.removeEventListener('focus', aviso);
    window.removeEventListener('pageshow', aviso);
  };
}
