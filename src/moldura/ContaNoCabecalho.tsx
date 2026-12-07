'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Pessoa } from '../components/Icons';
import { ouvirConta, talvezLogado } from '../conta/aviso';

/*
 * O lugar da conta no header, com o recurso Clientes ligado no Engine (sem
 * ele, o ícone continua travado: `IconeConta`, em Guardadas.tsx). Leva a
 * /conta quando o cookie de aviso diz que talvez haja sessão, e a
 * /conta/entrar no resto. Lê só o cookie: nenhuma chamada de rede, e sem
 * pré-carregar a tela (quem não tem conta não paga nada por ela).
 */
export function ContaNoCabecalho({ comRotulo = false }: { comRotulo?: boolean }) {
  const logado = useSyncExternalStore(ouvirConta, talvezLogado, () => false);
  const rotulo = logado ? 'Minha conta' : 'Entrar na sua conta';
  return (
    <Link
      href={logado ? '/conta' : '/conta/entrar'}
      prefetch={false}
      className={comRotulo ? undefined : `cabecalho__icone cabecalho__conta${logado ? ' is-logado' : ''}`}
      aria-label={comRotulo ? undefined : rotulo}
      title={comRotulo ? undefined : rotulo}
    >
      {comRotulo ? (logado ? 'Minha conta' : 'Entrar') : <Pessoa />}
    </Link>
  );
}
