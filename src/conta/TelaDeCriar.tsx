'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Arrow } from '../components/Icons';
import { confirmarConta, criarConta, type AccountConfigData } from '../engine/conta';
import { enderecoDaPolitica, versaoDosTermos } from '../site';
import { ouvirConta, talvezLogado } from './aviso';
import { CampoDeSenha, Recusado, useFocoDepois } from './Campos';
import { codigoEmCurso, esquecerCodigo, lembrarCodigo } from './codigo-em-curso';
import { EtapaDoCodigo } from './EtapaDoCodigo';
import { AvisoDoLaboratorio } from './laboratorio';
import { emailValido, recusaDe, type Recusa } from './mensagens';
import { Quadro } from './Quadro';

/* Só é baixado quando o Engine manda a chave do desafio. */
const Desafio = dynamic(() => import('./Desafio'), { ssr: false });

/*
 * Criar conta (/conta/criar): os dados, depois o código de 8 dígitos que chega
 * por e-mail. A resposta é a mesma se o e-mail já tiver conta (o e-mail que
 * chega é que avisa), e a tela diz isso sem revelar nada.
 *
 * `cadastro`: 'em-breve' enquanto a política nova não está no ar
 * (`politicaDeContasNoAr`, src/site.ts); 'fechado' quando a casa fechou os
 * cadastros no Engine. Nos dois, a tela não tem formulário.
 */
export function TelaDeCriar({ cadastro, chaveDoDesafio, limites }: { cadastro: 'aberto' | 'fechado' | 'em-breve'; chaveDoDesafio: string | null; limites: AccountConfigData['limits'] }) {
  const router = useRouter();
  const logado = useSyncExternalStore(ouvirConta, talvezLogado, () => false);
  const [pronto, setPronto] = useState(false);
  const [etapa, setEtapa] = useState<'dados' | 'codigo'>('dados');
  const [enviadoEm, setEnviadoEm] = useState(0);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [novidades, setNovidades] = useState(false);
  const [desafio, setDesafio] = useState<string | null>(null);
  const [rodada, setRodada] = useState(0);
  const [erros, setErros] = useState<{ nome?: string; email?: string; senha?: string; desafio?: string }>({});
  const [enviando, setEnviando] = useState(false);
  const [recusa, setRecusa] = useState<Recusa | null>(null);
  const campoNome = useRef<HTMLInputElement>(null);
  const campoEmail = useRef<HTMLInputElement>(null);
  const campoSenha = useRef<HTMLInputElement>(null);
  const focarDepois = useFocoDepois();

  /* O celular recarregou a aba na volta do e-mail: a etapa do código reabre (o pedido está no Engine, preso a este navegador). */
  useEffect(() => {
    const marca = codigoEmCurso('criar');
    if (marca && cadastro === 'aberto') {
      setEnviadoEm(marca.enviadoEm);
      setEtapa('codigo');
    }
    setPronto(true);
  }, [cadastro]);
  useEffect(() => {
    if (logado) router.replace('/conta');
  }, [logado, router]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const novo: typeof erros = {};
    const n = nome.trim();
    if (n.length < 2) novo.nome = 'Escreva o seu nome.';
    else if (n.length > 120) novo.nome = 'Use até 120 caracteres.';
    if (!emailValido(email)) novo.email = 'Confira o e-mail: é para ele que vai o código, como nome@exemplo.com.';
    if (senha.length < limites.passwordMin) novo.senha = `A senha precisa ter pelo menos ${limites.passwordMin} caracteres.`;
    else if (senha.length > limites.passwordMax) novo.senha = `Use até ${limites.passwordMax} caracteres.`;
    if (chaveDoDesafio && !desafio) novo.desafio = 'Espere a verificação contra robôs terminar e tente de novo.';
    setErros(novo);
    if (novo.nome) campoNome.current?.focus();
    else if (novo.email) campoEmail.current?.focus();
    else if (novo.senha) campoSenha.current?.focus();
    if (novo.nome || novo.email || novo.senha || novo.desafio) return;
    setRecusa(null);
    setEnviando(true);
    try {
      await criarConta({ name: n, email: email.trim(), password: senha, marketing: novidades, termsVersion: versaoDosTermos, ...(desafio ? { captcha: desafio } : {}) });
      lembrarCodigo('criar');
      setSenha('');
      setEnviadoEm(Date.now());
      setEtapa('codigo');
    } catch (falha) {
      const r = recusaDe(falha);
      if (r.motivo === 'weak_password') {
        setErros({ senha: r.texto });
        focarDepois(campoSenha);
      } else setRecusa(r);
      /* A resposta do desafio vale uma vez: pede outra. */
      setRodada((x) => x + 1);
    } finally {
      setEnviando(false);
    }
  }

  function recomecar() {
    esquecerCodigo();
    setRecusa(null);
    setEtapa('dados');
  }

  if (cadastro !== 'aberto') {
    return (
      <Quadro
        migalha="Criar conta"
        sobre="Conta nova"
        titulo={
          <>
            Crie a
            <br />
            sua <em>conta.</em>
          </>
        }
      >
        <div className="conta__form">
          <h2 className="conta__titulo">{cadastro === 'em-breve' ? 'Em breve' : 'Cadastros fechados'}</h2>
          <p className="conta__texto">
            {cadastro === 'em-breve'
              ? 'Em breve você poderá criar a sua conta por aqui. Enquanto isso, comprar e reservar continuam como sempre, sem cadastro.'
              : 'A casa não está aceitando cadastros novos agora. Comprar e reservar continuam como sempre, sem cadastro.'}
          </p>
          <div className="conta__depois">
            <p>
              Já tem conta?{' '}
              <Link href="/conta/entrar" prefetch={false}>
                Entrar
              </Link>
            </p>
          </div>
        </div>
      </Quadro>
    );
  }

  if (etapa === 'codigo') {
    return (
      <Quadro
        migalha="Criar conta"
        sobre="Conta nova · etapa 2 de 2"
        titulo={
          <>
            Confira o
            <br />
            seu <em>e-mail.</em>
          </>
        }
      >
        <div className="conta__form">
          <h2 className="conta__titulo">Digite o código</h2>
          {AvisoDoLaboratorio && <AvisoDoLaboratorio lugar="codigo" />}
        </div>
        <EtapaDoCodigo
          fluxo="criar"
          limites={limites}
          enviadoEm={enviadoEm}
          acao="Confirmar e entrar"
          texto={
            <>
              Enviamos um código de {limites.codeDigits} dígitos para {email.trim() ? <b>{email.trim()}</b> : 'o seu e-mail'}. Se você já tem conta, o e-mail avisa.
            </>
          }
          confirmar={async (codigo) => {
            await confirmarConta(codigo);
            esquecerCodigo();
            router.replace('/conta');
          }}
          recomecar={recomecar}
        />
      </Quadro>
    );
  }

  return (
    <Quadro
      migalha="Criar conta"
      sobre="Conta nova"
      titulo={
        <>
          Crie a
          <br />
          sua <em>conta.</em>
        </>
      }
    >
      <form className="conta__form" method="post" onSubmit={enviar} noValidate>
        <h2 className="conta__titulo">Criar conta</h2>
        <Recusado recusa={recusa} />
        <fieldset className="conta__campos" disabled={enviando}>
          <legend className="sr-only">Seus dados para a conta</legend>
          <div className={`campo ${erros.nome ? 'is-erro' : ''}`}>
            <label htmlFor="criar-nome">Seu nome</label>
            <input
              id="criar-nome"
              ref={campoNome}
              name="nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              autoComplete="name"
              maxLength={120}
              aria-invalid={Boolean(erros.nome)}
              aria-describedby={erros.nome ? 'criar-nome-erro' : undefined}
              required
            />
            {erros.nome && (
              <p className="campo__erro" id="criar-nome-erro">
                {erros.nome}
              </p>
            )}
          </div>
          <div className={`campo ${erros.email ? 'is-erro' : ''}`}>
            <label htmlFor="criar-email">E-mail</label>
            <input
              id="criar-email"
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
              aria-describedby={`criar-email-ajuda${erros.email ? ' criar-email-erro' : ''}`}
              required
            />
            <p className="campo__ajuda" id="criar-email-ajuda">
              Mandamos um código para este e-mail, para confirmar que ele é seu.
            </p>
            {erros.email && (
              <p className="campo__erro" id="criar-email-erro">
                {erros.email}
              </p>
            )}
          </div>
          <CampoDeSenha
            id="criar-senha"
            rotulo="Crie uma senha"
            valor={senha}
            onChange={setSenha}
            autoComplete="new-password"
            erro={erros.senha}
            ajuda={`Pelo menos ${limites.passwordMin} caracteres. Uma frase curta funciona bem.`}
            max={limites.passwordMax}
            refCampo={campoSenha}
          />
          <label className="conta__marcar">
            <input type="checkbox" name="novidades" checked={novidades} onChange={(e) => setNovidades(e.target.checked)} />
            <span>
              Quero receber novidades da Nicolini por <span className="conta__junto">e-mail</span>. <small>Opcional: você pode mudar isso quando quiser em Minha conta.</small>
            </span>
          </label>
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

        <p className="conta__termos">
          Ao criar a conta, você aceita os{' '}
          <Link href="/termos-de-uso" target="_blank">
            Termos de uso
          </Link>{' '}
          e a{' '}
          <Link href={enderecoDaPolitica} target="_blank">
            Política de privacidade
          </Link>
          .
        </p>

        <button type="submit" className="botao botao--marca botao--largo conta__enviar" disabled={!pronto || enviando} aria-busy={enviando}>
          {enviando ? 'Enviando…' : 'Criar conta'} <Arrow />
        </button>

        <div className="conta__depois">
          <p>
            Já tem conta?{' '}
            <Link href="/conta/entrar" prefetch={false}>
              Entrar
            </Link>
          </p>
        </div>
      </form>
    </Quadro>
  );
}
