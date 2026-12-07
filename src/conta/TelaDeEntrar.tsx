'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Arrow } from '../components/Icons';
import { entrar } from '../engine/conta';
import { ouvirConta, talvezLogado } from './aviso';
import { CampoDeSenha, Recusado, useFocoDepois } from './Campos';
import { AvisoDoLaboratorio } from './laboratorio';
import { emailValido, recusaDe, type Recusa } from './mensagens';
import { Quadro } from './Quadro';

/* Só é baixado quando o Engine manda a chave do desafio. */
const Desafio = dynamic(() => import('./Desafio'), { ssr: false });

/*
 * Entrar (/conta/entrar). E-mail ou senha errados respondem igual
 * (`invalid_credentials`): a tela nunca diz se um e-mail tem conta. Com o
 * desafio contra robô ligado no Engine, entrar também passa por ele (é o que
 * segura quem testa senhas vazadas em massa).
 */
export function TelaDeEntrar({ cadastro, chaveDoDesafio }: { cadastro: 'aberto' | 'fechado' | 'em-breve'; chaveDoDesafio: string | null }) {
  const router = useRouter();
  const logado = useSyncExternalStore(ouvirConta, talvezLogado, () => false);
  const [pronto, setPronto] = useState(false);
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [desafio, setDesafio] = useState<string | null>(null);
  const [rodada, setRodada] = useState(0);
  const [erros, setErros] = useState<{ email?: string; senha?: string; desafio?: string }>({});
  const [enviando, setEnviando] = useState(false);
  const [recusa, setRecusa] = useState<Recusa | null>(null);
  const campoEmail = useRef<HTMLInputElement>(null);
  const campoSenha = useRef<HTMLInputElement>(null);
  const focarDepois = useFocoDepois();

  useEffect(() => setPronto(true), []);
  /* Quem já entrou não vê o formulário: vai para Minha conta. */
  useEffect(() => {
    if (logado) router.replace('/conta');
  }, [logado, router]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const novo: typeof erros = {};
    if (!emailValido(email)) novo.email = 'Escreva o e-mail da sua conta, como nome@exemplo.com.';
    if (!senha) novo.senha = 'Escreva a sua senha.';
    if (chaveDoDesafio && !desafio) novo.desafio = 'Espere a verificação contra robôs terminar e tente de novo.';
    setErros(novo);
    if (novo.email) campoEmail.current?.focus();
    else if (novo.senha) campoSenha.current?.focus();
    if (novo.email || novo.senha || novo.desafio) return;
    setRecusa(null);
    setEnviando(true);
    try {
      await entrar(email.trim(), senha, desafio ?? undefined);
      setSenha('');
      router.replace('/conta');
    } catch (falha) {
      setRecusa(recusaDe(falha));
      setEnviando(false);
      /* A resposta do desafio vale uma vez: pede outra. */
      setDesafio(null);
      setRodada((n) => n + 1);
      focarDepois(campoSenha);
    }
  }

  return (
    <Quadro
      migalha="Entrar"
      sobre="Sua conta"
      titulo={
        <>
          Entre na
          <br />
          sua <em>conta.</em>
        </>
      }
    >
      <form className="conta__form" method="post" onSubmit={enviar} noValidate>
        <h2 className="conta__titulo">Entrar</h2>
        {AvisoDoLaboratorio && <AvisoDoLaboratorio lugar="entrar" />}
        <Recusado recusa={recusa} />
        <fieldset className="conta__campos" disabled={enviando}>
          <legend className="sr-only">Seus dados para entrar</legend>
          <div className={`campo ${erros.email ? 'is-erro' : ''}`}>
            <label htmlFor="entrar-email">E-mail</label>
            <input
              id="entrar-email"
              ref={campoEmail}
              name="email"
              type="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={254}
              aria-invalid={Boolean(erros.email)}
              aria-describedby={erros.email ? 'entrar-email-erro' : undefined}
              required
            />
            {erros.email && (
              <p className="campo__erro" id="entrar-email-erro">
                {erros.email}
              </p>
            )}
          </div>
          <CampoDeSenha id="entrar-senha" rotulo="Senha" valor={senha} onChange={setSenha} autoComplete="current-password" erro={erros.senha} refCampo={campoSenha} />
          {chaveDoDesafio && (
            <>
              <Desafio chave={chaveDoDesafio} rodada={rodada} onResposta={setDesafio} />
              {erros.desafio && !desafio && (
                <p className="campo__erro" role="alert">
                  {erros.desafio}
                </p>
              )}
            </>
          )}
        </fieldset>

        <button type="submit" className="botao botao--marca botao--largo conta__enviar" disabled={!pronto || enviando} aria-busy={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'} <Arrow />
        </button>

        <div className="conta__depois">
          <p>
            <Link href="/conta/recuperar" prefetch={false}>
              Esqueci a senha
            </Link>
          </p>
          {cadastro === 'aberto' ? (
            <p>
              Ainda não tem conta?{' '}
              <Link href="/conta/criar" prefetch={false}>
                Criar conta
              </Link>
            </p>
          ) : (
            <p>{cadastro === 'em-breve' ? 'Em breve você poderá criar a sua conta por aqui.' : 'A casa não está aceitando cadastros novos agora.'}</p>
          )}
        </div>
      </form>
    </Quadro>
  );
}
