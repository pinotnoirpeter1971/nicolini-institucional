'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Arrow } from '../components/Icons';
import { reenviarCodigo, type AccountConfigData } from '../engine/conta';
import { lembrarCodigo, type Fluxo } from './codigo-em-curso';
import { Feito, Recusado, useFocoDepois } from './Campos';
import { recusaDe, type Recusa } from './mensagens';

/*
 * A etapa do código, de criar conta e de recuperar a senha: o código de 8
 * dígitos que chegou por e-mail, o reenvio (um por minuto, com a contagem à
 * vista) e a saída para recomeçar. O código só existe no campo e no corpo da
 * chamada.
 */
export function EtapaDoCodigo({
  fluxo,
  limites,
  enviadoEm,
  texto,
  acao,
  confirmar,
  conferirAntes,
  recomecar,
  children,
}: {
  fluxo: Fluxo;
  limites: AccountConfigData['limits'];
  /** Quando o código saiu (relógio do navegador), para a contagem do reenvio. */
  enviadoEm: number;
  /** A frase que diz para onde o código foi, sem revelar se o e-mail tem conta. */
  texto: ReactNode;
  acao: string;
  /** Lança a recusa do Engine; se der certo, quem chama leva a pessoa adiante. */
  confirmar: (codigo: string) => Promise<void>;
  /** Os campos a mais (a senha nova) estão certos? Quem chama marca o erro e põe o foco. */
  conferirAntes?: () => boolean;
  recomecar: () => void;
  children?: ReactNode;
}) {
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState<string>();
  const [estado, setEstado] = useState<'parado' | 'enviando' | 'reenviando'>('parado');
  const [recusa, setRecusa] = useState<Recusa | null>(null);
  const [reenviado, setReenviado] = useState(false);
  const [saiuEm, setSaiuEm] = useState(enviadoEm);
  const [agora, setAgora] = useState(() => Date.now());
  const campo = useRef<HTMLInputElement>(null);
  const focarDepois = useFocoDepois();

  const falta = Math.max(0, Math.ceil((saiuEm + limites.resendSeconds * 1000 - agora) / 1000));
  const contando = falta > 0;
  useEffect(() => {
    if (!contando) return;
    const relogio = window.setInterval(() => setAgora(Date.now()), 1000);
    return () => window.clearInterval(relogio);
  }, [contando]);

  /* A etapa abre do alto, com o cursor no código. */
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    campo.current?.focus({ preventScroll: true });
  }, []);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (estado !== 'parado') return;
    setReenviado(false);
    const digitos = codigo.replace(/\D/g, '');
    const falhouAqui = digitos.length !== limites.codeDigits;
    setErro(falhouAqui ? `O código tem ${limites.codeDigits} dígitos.` : undefined);
    const restoCerto = conferirAntes ? conferirAntes() : true;
    if (falhouAqui) campo.current?.focus();
    if (falhouAqui || !restoCerto) return;
    setRecusa(null);
    setEstado('enviando');
    try {
      await confirmar(digitos);
    } catch (falha) {
      const r = recusaDe(falha);
      /* A senha fraca é do campo da senha nova: quem chama marca o campo. */
      setRecusa(r.motivo === 'weak_password' ? null : r);
      setEstado('parado');
      if (r.motivo === 'invalid_code') focarDepois(campo, true);
    }
  }

  async function reenviar() {
    if (estado !== 'parado' || falta > 0) return;
    setRecusa(null);
    setReenviado(false);
    setEstado('reenviando');
    try {
      await reenviarCodigo();
      lembrarCodigo(fluxo, true);
      setSaiuEm(Date.now());
      setAgora(Date.now());
      setCodigo('');
      setErro(undefined);
      setReenviado(true);
      focarDepois(campo);
    } catch (falha) {
      const r = recusaDe(falha);
      if (r.motivo === 'resend_wait' && r.espera) {
        setSaiuEm(Date.now() - (limites.resendSeconds - r.espera) * 1000);
        setAgora(Date.now());
      }
      setRecusa(r);
    } finally {
      setEstado('parado');
    }
  }

  const venceu = recusa?.motivo === 'code_expired';
  const errado = recusa?.motivo === 'invalid_code';
  const ocupado = estado !== 'parado';

  return (
    <form className="conta__form" method="post" onSubmit={enviar} noValidate>
      <p className="conta__texto" id="conta-codigo-texto">
        {texto} O código vale por 15 minutos, neste navegador.
      </p>

      <Recusado recusa={recusa}>
        {venceu && (
          <button type="button" className="link" onClick={recomecar}>
            Pedir um código novo <Arrow />
          </button>
        )}
      </Recusado>
      {reenviado && <Feito>Enviamos outro código. O anterior deixou de valer.</Feito>}

      <fieldset className="conta__campos" disabled={ocupado}>
        <legend className="sr-only">Código de confirmação</legend>
        <div className={`campo campo--codigo ${erro || errado ? 'is-erro' : ''}`}>
          <label htmlFor="conta-codigo">Código de {limites.codeDigits} dígitos</label>
          <input
            id="conta-codigo"
            ref={campo}
            name="codigo"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.replace(/\D/g, '').slice(0, limites.codeDigits))}
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="one-time-code"
            maxLength={limites.codeDigits + 4}
            aria-invalid={Boolean(erro) || errado}
            aria-describedby={`conta-codigo-texto${erro ? ' conta-codigo-erro' : ''}`}
            required
          />
          {erro && (
            <p className="campo__erro" id="conta-codigo-erro">
              {erro}
            </p>
          )}
        </div>
        {children}
      </fieldset>

      <button type="submit" className="botao botao--marca botao--largo conta__enviar" disabled={ocupado || venceu} aria-busy={estado === 'enviando'}>
        {estado === 'enviando' ? 'Conferindo…' : acao} <Arrow />
      </button>

      <div className="conta__depois">
        {!venceu && (
          <p>
            Não chegou? Olhe a caixa de spam.{' '}
            <span className="conta__junto">
              <button type="button" className="conta__inline" onClick={reenviar} disabled={ocupado || falta > 0}>
                {estado === 'reenviando' ? 'Enviando…' : 'Enviar outro código'}
              </button>
              {falta > 0 && (
                <span className="conta__contagem">
                  {' '}
                  em {Math.floor(falta / 60)}:{String(falta % 60).padStart(2, '0')}
                </span>
              )}
            </span>
          </p>
        )}
        <p>
          <button type="button" className="conta__inline" onClick={recomecar} disabled={ocupado}>
            Usar outro e-mail
          </button>
        </p>
      </div>
    </form>
  );
}
