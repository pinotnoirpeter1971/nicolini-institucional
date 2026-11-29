'use client';

import { useEffect, useState } from 'react';
import { WhatsappGlyph } from '../components/Icons';

/*
 * A barra do WhatsApp da página própria, só no celular (pagina.css): aparece
 * depois que a abertura sai da tela e some quando o botão do fim entra nela
 * (e dali para baixo), para nunca haver dois botões à vista. Fora da vista, sai
 * também do teclado e do leitor de tela.
 */
export function BarraDoWhatsapp({ url, rotulo }: { url: string; rotulo: string }) {
  const [visivel, setVisivel] = useState(false);
  useEffect(() => {
    const abertura = document.getElementById('abertura-da-pagina');
    const fim = document.getElementById('whatsapp-da-pagina');
    if (!abertura || !fim) return undefined;
    let quadro = 0;
    const decidir = () => {
      quadro = 0;
      setVisivel(abertura.getBoundingClientRect().bottom < 0 && fim.getBoundingClientRect().top > window.innerHeight);
    };
    const agendar = () => {
      if (!quadro) quadro = window.requestAnimationFrame(decidir);
    };
    decidir();
    window.addEventListener('scroll', agendar, { passive: true });
    window.addEventListener('resize', agendar);
    return () => {
      window.removeEventListener('scroll', agendar);
      window.removeEventListener('resize', agendar);
      if (quadro) window.cancelAnimationFrame(quadro);
    };
  }, []);
  return (
    <div className={`barra-do-whatsapp${visivel ? ' is-visivel' : ''}`} aria-hidden={!visivel} inert={!visivel || undefined}>
      <a className="botao botao--marca pagina__whatsapp" href={url} target="_blank" rel="noreferrer">
        <WhatsappGlyph />
        <span>{rotulo}</span>
      </a>
    </div>
  );
}
