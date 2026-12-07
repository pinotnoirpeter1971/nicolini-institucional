import type { BlogPageData } from '../engine/sdk-0.10.0/index.js';
import { WhatsappGlyph } from '../components/Icons';
import { Blocos } from '../ui/Blocos';
import { Foto } from '../ui/Foto';
import { VideoDoYoutube } from '../ui/VideoDoYoutube';
import { BarraDoWhatsapp } from '../ui/BarraDoWhatsapp';

/*
 * Página própria do site (Engine D-157; ex.: /bistro/eventos, a de eventos
 * privados): texto e fotos escritos no painel em Sites → Páginas. A capa é a
 * abertura: foto larga com o título por cima; com vídeo (ou sem capa), o título
 * vem em cima e o vídeo abaixo. O corpo usa os blocos do Blog.
 *
 * O botão do WhatsApp (quando a página tem um): no fim da página, sempre; no
 * computador, também na abertura; no celular, numa barra que aparece depois da
 * abertura e some quando o botão do fim aparece. Nunca um botão flutuante: a
 * bolha do WhatsApp da moldura some nesta página (pagina.css).
 */
export function PaginaPropria({ pagina }: { pagina: BlogPageData }) {
  const wa = pagina.whatsapp;
  const capa = pagina.cover;
  const comFoto = capa?.type === 'photo';
  const botao = (classe: string) =>
    wa && (
      <a className={`botao pagina__whatsapp ${classe}`} href={wa.url} target="_blank" rel="noreferrer">
        <WhatsappGlyph />
        <span>{wa.label}</span>
      </a>
    );
  return (
    <article className={`pagina-propria${wa ? ' pagina-propria--whatsapp' : ''}`}>
      <header id="abertura-da-pagina" className={`pagina__abertura${comFoto ? ' pagina__abertura--foto' : ''}`}>
        {comFoto && (
          <div className="pagina__foto">
            <Foto foto={capa.photo} sizes="100vw" prioridade />
          </div>
        )}
        <div className="pagina__texto wrap">
          <h1>{pagina.title}</h1>
          {pagina.excerpt && <p className="pagina__linha-fina">{pagina.excerpt}</p>}
          {botao(comFoto ? 'botao--claro pagina__whatsapp--abertura' : 'botao--escuro pagina__whatsapp--abertura')}
        </div>
      </header>
      {capa?.type === 'video' && (
        <div className="materia__capa wrap">
          <VideoDoYoutube videoId={capa.videoId} titulo={pagina.title} foto={capa.photo} sizes="(max-width: 760px) 100vw, 1360px" prioridade />
        </div>
      )}
      <div className="materia__corpo pagina__corpo">
        <Blocos blocos={pagina.blocks} />
      </div>
      {wa && (
        <section id="whatsapp-da-pagina" className="pagina__fim" aria-label="Conversar pelo WhatsApp">
          {botao('botao--marca pagina__whatsapp--fim')}
        </section>
      )}
      {wa && <BarraDoWhatsapp url={wa.url} rotulo={wa.label} />}
    </article>
  );
}
