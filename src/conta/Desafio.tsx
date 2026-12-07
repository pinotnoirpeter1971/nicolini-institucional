'use client';

import { useEffect, useRef, useState } from 'react';

/*
 * O desafio contra robô (Cloudflare Turnstile). Só existe em criar conta, em
 * entrar e em recuperar a senha, e só quando o Engine manda a chave pública
 * (`captchaSiteKey`): sem ela, este arquivo não é baixado e nada de fora do
 * site é carregado. A resposta vale uma vez: depois de cada envio a tela pede
 * outra (`rodada`).
 */
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

type Turnstile = {
  render(caixa: HTMLElement, opcoes: Record<string, unknown>): string;
  remove(id: string): void;
};

let carregando: Promise<void> | null = null;
function carregar() {
  carregando ??= new Promise<void>((pronto, falhou) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => pronto();
    script.onerror = () => {
      carregando = null;
      script.remove();
      falhou(new Error('desafio indisponível'));
    };
    document.head.append(script);
  });
  return carregando;
}

export default function Desafio({ chave, rodada, onResposta }: { chave: string; rodada: number; onResposta: (resposta: string | null) => void }) {
  const caixa = useRef<HTMLDivElement>(null);
  const responder = useRef(onResposta);
  responder.current = onResposta;
  const [falhou, setFalhou] = useState(false);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let vivo = true;
    let id: string | undefined;
    const turnstile = () => (window as unknown as { turnstile?: Turnstile }).turnstile;
    setFalhou(false);
    responder.current(null);
    carregar()
      .then(() => {
        const t = turnstile();
        if (!vivo || !caixa.current || !t) return;
        id = t.render(caixa.current, {
          sitekey: chave,
          language: 'pt-br',
          theme: 'light',
          size: 'flexible',
          callback: (resposta: string) => responder.current(resposta),
          'expired-callback': () => responder.current(null),
          'error-callback': () => responder.current(null),
        });
      })
      .catch(() => vivo && setFalhou(true));
    return () => {
      vivo = false;
      if (id) turnstile()?.remove(id);
    };
  }, [chave, rodada, tentativa]);

  return (
    <div className="conta__desafio">
      <div ref={caixa} />
      {falhou && (
        <p className="campo__erro">
          Não foi possível carregar a verificação contra robôs.{' '}
          <button type="button" className="conta__inline" onClick={() => setTentativa((n) => n + 1)}>
            Tentar de novo
          </button>
        </p>
      )}
    </div>
  );
}
