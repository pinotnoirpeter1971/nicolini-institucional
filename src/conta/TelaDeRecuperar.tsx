'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Arrow } from '../components/Icons';
import { pedirRecuperacao, trocarSenhaComCodigo, type AccountConfigData } from '../engine/conta';
import { CampoDeSenha, Recusado, useFocoDepois } from './Campos';
import { codigoEmCurso, esquecerCodigo, lembrarCodigo } from './codigo-em-curso';
import { EtapaDoCodigo } from './EtapaDoCodigo';
import { AvisoDoLaboratorio } from './laboratorio';
import { emailValido, recusaDe, type Recusa } from './mensagens';
import { Quadro } from './Quadro';

/* Só é baixado quando o Engine manda a chave do desafio. */
const Desafio = dynamic(() => import('./Desafio'), { ssr: false });

/*
 * Recuperar a senha (/conta/recuperar): o e-mail, depois o código que chega
 * por ele e a senha nova. A resposta é a mesma se o e-mail não tiver conta, e
 * a tela nunca diz qual foi o caso.
 */
export function TelaDeRecuperar({ chaveDoDesafio, limites }: { chaveDoDesafio: string | null; limites: AccountConfigData['limits'] }) {
  const router = useRouter();
  const [pronto, setPronto] = useState(false);
  const [etapa, setEtapa] = useState<'email' | 'codigo'>('email');
  const [enviadoEm, setEnviadoEm] = useState(0);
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

  useEffect(() => {
    const marca = codigoEmCurso('recuperar');
    if (marca) {
      setEnviadoEm(marca.enviadoEm);
      setEtapa('codigo');
    }
    setPronto(true);
  }, []);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const novo: typeof erros = {};
    if (!emailValido(email)) novo.email = 'Escreva o e-mail da sua conta, como nome@exemplo.com.';
    if (chaveDoDesafio && !desafio) novo.desafio = 'Espere a verificação contra robôs terminar e tente de novo.';
    setErros(novo);
    if (novo.email) campoEmail.current?.focus();
    if (novo.email || novo.desafio) return;
    setRecusa(null);
    setEnviando(true);
    try {
      await pedirRecuperacao(email.trim(), desafio ?? undefined);
      lembrarCodigo('recuperar');
      setEnviadoEm(Date.now());
      setEtapa('codigo');
    } catch (falha) {
      setRecusa(recusaDe(falha));
      setRodada((x) => x + 1);
    } finally {
      setEnviando(false);
    }
  }

  function senhaCerta() {
    const problema =
      senha.length < limites.passwordMin
        ? `A senha precisa ter pelo menos ${limites.passwordMin} caracteres.`
        : senha.length > limites.passwordMax
          ? `Use até ${limites.passwordMax} caracteres.`
          : undefined;
    setErros({ senha: problema });
    if (problema) campoSenha.current?.focus();
    return !problema;
  }

  function recomecar() {
    esquecerCodigo();
    setSenha('');
    setErros({});
    setRecusa(null);
    setEtapa('email');
  }

  const titulo = (
    <>
      Esqueceu
      <br />a <em>senha?</em>
    </>
  );

  if (etapa === 'codigo') {
    return (
      <Quadro migalha="Recuperar a senha" sobre="Sua conta · etapa 2 de 2" titulo={titulo}>
        <div className="conta__form">
          <h2 className="conta__titulo">Código e senha nova</h2>
          {AvisoDoLaboratorio && <AvisoDoLaboratorio lugar="codigo" />}
        </div>
        <EtapaDoCodigo
          fluxo="recuperar"
          limites={limites}
          enviadoEm={enviadoEm}
          acao="Trocar a senha e entrar"
          texto={
            <>
              Se {email.trim() ? <b>{email.trim()}</b> : 'o e-mail informado'} tem conta na Nicolini, enviamos um código de {limites.codeDigits} dígitos para ele.
            </>
          }
          conferirAntes={senhaCerta}
          confirmar={async (codigo) => {
            try {
              await trocarSenhaComCodigo(codigo, senha);
            } catch (falha) {
              /* A senha fraca é do campo da senha, não do código. */
              const r = recusaDe(falha);
              if (r.motivo === 'weak_password') {
                setErros({ senha: r.texto });
                focarDepois(campoSenha);
              }
              throw falha;
            }
            esquecerCodigo();
            setSenha('');
            router.replace('/conta');
          }}
          recomecar={recomecar}
        >
          {/* Para o gerenciador de senhas saber de qual conta é a senha nova. */}
          {email.trim() && <input className="sr-only" type="email" name="email" autoComplete="email" value={email.trim()} readOnly tabIndex={-1} aria-hidden="true" />}
          <CampoDeSenha
            id="recuperar-senha"
            rotulo="Senha nova"
            valor={senha}
            onChange={setSenha}
            autoComplete="new-password"
            erro={erros.senha}
            ajuda={`Pelo menos ${limites.passwordMin} caracteres. Ao trocar, a conta sai dos outros aparelhos.`}
            max={limites.passwordMax}
            refCampo={campoSenha}
          />
        </EtapaDoCodigo>
      </Quadro>
    );
  }

  return (
    <Quadro migalha="Recuperar a senha" sobre="Sua conta" titulo={titulo}>
      <form className="conta__form" method="post" onSubmit={enviar} noValidate>
        <h2 className="conta__titulo">Recuperar a senha</h2>
        <p className="conta__texto">Escreva o e-mail da conta. Mandamos um código para você criar uma senha nova.</p>
        <Recusado recusa={recusa} />
        <fieldset className="conta__campos" disabled={enviando}>
          <legend className="sr-only">O e-mail da sua conta</legend>
          <div className={`campo ${erros.email ? 'is-erro' : ''}`}>
            <label htmlFor="recuperar-email">E-mail</label>
            <input
              id="recuperar-email"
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
              aria-describedby={erros.email ? 'recuperar-email-erro' : undefined}
              required
            />
            {erros.email && (
              <p className="campo__erro" id="recuperar-email-erro">
                {erros.email}
              </p>
            )}
          </div>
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
          {enviando ? 'Enviando…' : 'Enviar o código'} <Arrow />
        </button>

        <div className="conta__depois">
          <p>
            Lembrou?{' '}
            <Link href="/conta/entrar" prefetch={false}>
              Entrar
            </Link>
          </p>
        </div>
      </form>
    </Quadro>
  );
}
