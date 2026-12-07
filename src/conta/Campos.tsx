'use client';

import { useCallback, useEffect, useState, type ReactNode, type Ref, type RefObject } from 'react';
import { Alerta } from '../components/Icons';
import type { Recusa } from './mensagens';

/*
 * As peças de formulário das telas da conta, no desenho dos campos da sacola
 * (`.campo`, src/styles/pedido.css).
 */

/*
 * Põe o foco num campo DEPOIS que a tela se redesenha. Enquanto o formulário
 * envia, os campos ficam desabilitados e não aceitam foco: pedir o foco direto
 * na volta do Engine não faria nada.
 */
export function useFocoDepois() {
  const [pedido, setPedido] = useState<{ campo: RefObject<HTMLElement | null>; selecionar: boolean } | null>(null);
  useEffect(() => {
    if (!pedido) return;
    const alvo = pedido.campo.current;
    alvo?.focus();
    if (pedido.selecionar && alvo instanceof HTMLInputElement) alvo.select();
    setPedido(null);
  }, [pedido]);
  return useCallback((campo: RefObject<HTMLElement | null>, selecionar = false) => setPedido({ campo, selecionar }), []);
}

/** A senha, com "Mostrar". O valor só existe no campo e na memória da tela. */
export function CampoDeSenha({
  id,
  rotulo,
  valor,
  onChange,
  autoComplete,
  erro,
  ajuda,
  max = 128,
  refCampo,
}: {
  id: string;
  rotulo: string;
  valor: string;
  onChange: (valor: string) => void;
  autoComplete: 'current-password' | 'new-password';
  erro?: string;
  ajuda?: string;
  max?: number;
  refCampo?: Ref<HTMLInputElement>;
}) {
  const [visivel, setVisivel] = useState(false);
  const descricao = [ajuda && `${id}-ajuda`, erro && `${id}-erro`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`campo ${erro ? 'is-erro' : ''}`}>
      <label htmlFor={id}>{rotulo}</label>
      <div className="campo__senha">
        <input
          id={id}
          ref={refCampo}
          name={autoComplete === 'new-password' ? 'nova-senha' : 'senha'}
          type={visivel ? 'text' : 'password'}
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={max}
          aria-invalid={Boolean(erro)}
          aria-describedby={descricao}
          required
        />
        {/* Quem diz o estado é o nome, que acompanha o texto do botão. Sem `aria-pressed`: os dois juntos se anulam
          * no leitor de tela ("Ocultar a senha, pressionado"). */}
        <button type="button" className="campo__olho" onClick={() => setVisivel((v) => !v)} aria-label={visivel ? 'Ocultar a senha' : 'Mostrar a senha'}>
          {visivel ? 'Ocultar' : 'Mostrar'}
        </button>
      </div>
      {ajuda && (
        <p className="campo__ajuda" id={`${id}-ajuda`}>
          {ajuda}
        </p>
      )}
      {erro && (
        <p className="campo__erro" id={`${id}-erro`}>
          {erro}
        </p>
      )}
    </div>
  );
}

/*
 * O aviso do formulário: a recusa do Engine ou a falha. A caixa está sempre na
 * página (`role="alert"`), para o leitor de tela anunciar o texto quando entra.
 */
export function Recusado({ recusa, children, refCaixa }: { recusa: Recusa | null; children?: ReactNode; refCaixa?: Ref<HTMLDivElement> }) {
  return (
    <div className="conta__recusa" role="alert" ref={refCaixa} tabIndex={-1}>
      {recusa && (
        <div className="aviso aviso--estado">
          <Alerta />
          <div>
            <p>{recusa.texto}</p>
            {children}
          </div>
        </div>
      )}
    </div>
  );
}

/** O que deu certo, dito sem interromper (`aria-live="polite"`). */
export function Feito({ children }: { children: ReactNode }) {
  return (
    <p className="conta__feito" role="status">
      {children}
    </p>
  );
}
