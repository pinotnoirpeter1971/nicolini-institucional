/*
 * "Talvez haja sessão neste navegador?" O Engine grava, junto do cookie da
 * sessão (HttpOnly, que o script não lê), um cookie de aviso legível
 * (`conta-<casa>=1`). O header, a sacola e as telas olham só este aviso: quem
 * não tem conta não gera nenhuma chamada a /conta-api.
 *
 * Este arquivo é o que o header de todas as páginas carrega da conta: fica
 * pequeno de propósito (não importa a camada da conta nem as telas).
 */
import { accountHintCookie, accountMaybeSignedIn } from '../engine/sdk-0.10.0/account.js';
import { casaNoEngine } from '../site';

const MUDOU = 'nicolini:conta';

export const talvezLogado = () => accountMaybeSignedIn(casaNoEngine);

/** Entrou, saiu ou apagou a conta: quem mostra o estado relê o aviso. */
export const contaMudou = () => window.dispatchEvent(new Event(MUDOU));

/**
 * O Engine respondeu que não há sessão: o aviso deixa de valer. Ele mesmo apaga
 * o cookie nessa resposta; apagar aqui cobre a resposta que chegar sem isso,
 * para o header e as telas não ficarem apontando para uma sessão que não existe.
 */
export function esquecerAviso() {
  if (talvezLogado()) document.cookie = `${accountHintCookie(casaNoEngine)}=; Path=/; Max-Age=0; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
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
