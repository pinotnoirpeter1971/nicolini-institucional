import Link from 'next/link';
import { Arrow } from '../components/Icons';
import { CasaFotos } from '../components/CasaFotos';
import { Reveal } from '../components/Reveal';
import { casa, setores } from '../data/casa';
import { conteudoAConfirmar, modulos } from '../menu-do-site';
import { CartaoDeProduto } from '../ui/CartaoDeProduto';
import { FotoDoDepartamento } from './Produtos';
import { CapaNoCartao, enderecoDaMateria } from '../ui/CartaoDeMateria';
import { Abertura } from '../ui/Abertura';

/*
 * A home (DESIGN-BRIEF §7, refeita em 19/11/2026 no desenho do protótipo do
 * e-commerce, a pedido do cliente). A abertura continua a do site no ar. O
 * destaque e o Blog só aparecem com o módulo aceso e com conteúdo; a página
 * não pede nada ao Engine quando eles estão apagados.
 */

/*
 * A abertura: a de sempre (o vídeo) e, desde 24/11/2026, as fotos que a casa
 * escolhe no painel do Engine (Sites → Abertura do site), em carrossel
 * (src/ui/Abertura.tsx). Com só a de sempre, é a mesma de antes.
 */

/* O bloco vermelho do e-commerce: a exceção de cor, uma por página (§10). */
function TabuaDeFrios() {
  const conversa = `https://wa.me/${casa.whatsapp.link}?text=${encodeURIComponent('Olá! Quero saber da tábua de frios da Nicolini.')}`;
  return (
    <section className="destaque-vermelho" aria-labelledby="tabua-de-frios" data-secao="tabua-de-frios">
      <div className="wrap destaque-vermelho__grade">
        <Reveal className="destaque-vermelho__foto">
          <img src="/media/blog/cestas.jpg" alt="Caixa vermelha da Nicolini com a seleção de frios" width="1000" height="1500" loading="lazy" decoding="async" />
        </Reveal>
        <Reveal className="destaque-vermelho__texto" delay={90}>
          <p className="eyebrow">Seleção de frios</p>
          <h2 id="tabua-de-frios">
            Conheça nossa
            <br />
            selecionada
            <br />
            <em>tábua de frios.</em>
          </h2>
          <p>Monte sua caixa sob medida ou escolha o padrão da casa. Com aparência Nicolini.</p>
          <div className="acoes">
            <a className="botao botao--claro" href={conversa} target="_blank" rel="noreferrer">
              Fale com a casa <Arrow direction="upRight" />
            </a>
            {modulos.produtos && (
              <Link className="link" href="/produtos/charcutaria">
                Ver a charcutaria <Arrow />
              </Link>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/*
 * Os departamentos na home (protótipo: "A casa tem muitos caminhos"): um
 * cartão com foto por departamento. Vêm do Engine com o módulo Produtos
 * aceso: os escolhidos no painel (Sites → Departamentos na home, D-154), na
 * ordem de lá e com a foto do cartão, ou, sem escolha, todos, na ordem de
 * Produtos. Sem o módulo (ou com o Engine fora), os cinco balcões da loja,
 * sem link.
 *
 * A grade se ajusta à quantidade (o painel deixa escolher de 2 a 7): no
 * tablet, 4 cabem numa linha e 7 viram 4 + 3, sem cartão sozinho embaixo; no
 * celular, o primeiro cartão ocupa duas linhas só quando a conta é ímpar (com
 * par, sobraria um buraco no fim).
 */
const colunasNoTablet = (n) => (n <= 4 ? n : n === 7 ? 4 : 3);

function Departamentos({ departamentos }) {
  const cartoes = departamentos.length
    ? departamentos.map((d) => ({ chave: d.slug, nome: d.name, href: `/produtos/${d.slug}`, foto: <FotoDoDepartamento departamento={d} sizes="(max-width: 760px) 50vw, 16vw" /> }))
    : setores.map((s) => ({ chave: s.id, nome: s.nome, href: null, foto: <img src={s.foto} alt="" loading="lazy" decoding="async" /> }));
  return (
    <section className="home-departamentos" aria-labelledby="nossos-produtos" data-secao="departamentos">
      <div className="wrap">
        <Reveal className="home-cabeca">
          <div>
            <p className="eyebrow">Nossos produtos</p>
            <h2 id="nossos-produtos">
              A casa tem muitos <em>caminhos.</em>
            </h2>
          </div>
          <p className="home-cabeca__nota">Para preparar um jantar especial ou encontrar um ingrediente que não se vê por aí.</p>
        </Reveal>
        <Reveal delay={80}>
          <div
            className={['home-departamentos__grade', cartoes.length % 2 === 0 && 'is-par'].filter(Boolean).join(' ')}
            style={{ '--n': cartoes.length, '--n-meio': colunasNoTablet(cartoes.length) }}
          >
          {cartoes.map((c, i) => {
            const miolo = (
              <>
                <span className="departamento-cartao__foto">{c.foto}</span>
                <span className="departamento-cartao__numero">{String(i + 1).padStart(2, '0')}</span>
                <h3>{c.nome}</h3>
                {c.href && (
                  <i aria-hidden="true">
                    <Arrow />
                  </i>
                )}
              </>
            );
            return c.href ? (
              <Link key={c.chave} href={c.href} className="departamento-cartao">
                {miolo}
              </Link>
            ) : (
              <div key={c.chave} className="departamento-cartao">
                {miolo}
              </div>
            );
          })}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/**
 * A home no desenho do protótipo do e-commerce (pedido do cliente, 19/11/2026):
 * a abertura do site no ar (validada com o header 1+), os departamentos, a
 * seleção da semana, a tábua de frios, o Blog e "A loja" em fundo escuro, com
 * o texto e as fotos de "A casa". Destaques e Blog só aparecem com o módulo
 * aceso e com conteúdo.
 *
 * @param {{
 *   departamentos?: Pick<import('../engine/sdk-0.10.0/index.js').PublicProductCategoryData, 'slug' | 'name' | 'photo'>[] | null,
 *   destaques?: import('../engine/sdk-0.10.0/index.js').PublicProductCardData[],
 *   recentes?: import('../engine/sdk-0.10.0/index.js').BlogCardData[],
 *   aberturas?: import('../engine/fonte').AberturaDaHome[],
 * }} props
 */
export default function Home({ departamentos = [], destaques = [], recentes = [], aberturas = [{ kind: 'default' }] }) {
  return (
    <>
      <Abertura aberturas={aberturas} ctaPadrao={modulos.produtos} />
      {departamentos && <Departamentos departamentos={departamentos} />}
      {destaques.length > 0 && (
        <section className="home-selecao" aria-labelledby="selecao-da-semana" data-secao="selecao-da-semana">
          <div className="wrap">
            <Reveal className="home-cabeca">
              <div>
                <p className="eyebrow">Seleção da semana</p>
                <h2 id="selecao-da-semana">
                  O que a casa
                  <br />
                  <em>recomenda.</em>
                </h2>
              </div>
              <Link className="link" href="/produtos">
                Ver a seleção <Arrow />
              </Link>
            </Reveal>
            <div className="grade-de-produtos grade-de-produtos--quatro">
              {destaques.map((produto) => (
                <CartaoDeProduto key={produto.id} produto={produto} />
              ))}
            </div>
            <Link className="link home-selecao__todos" href="/produtos">
              Ver todos os produtos <Arrow />
            </Link>
          </div>
        </section>
      )}
      {conteudoAConfirmar.tabuaDeFrios && <TabuaDeFrios />}
      {recentes.length > 0 && (
        <section id="blog" className="band band--soft section section--blog" data-secao="blog">
          <div className="wrap blog__layout">
            <Reveal className="blog__intro">
              <p className="eyebrow">Blog Nicolini</p>
              <h2>
                Você cozinha,
                <br />
                com mais <em>repertório.</em>
              </h2>
              <p>
                Histórias de origem, ideias para cozinhar, produtos que merecem contexto e conversas que continuam depois
                da sobremesa.
              </p>
              <Link className="link blog__todas" href="/blog">
                Ver todas as matérias <Arrow />
              </Link>
            </Reveal>
            {recentes.map((materia, indice) => (
              <Reveal as="article" className="materia" key={materia.id} delay={80 + indice * 100}>
                <Link href={enderecoDaMateria(materia)} className="materia__link">
                  <div className="materia__figure">
                    <CapaNoCartao capa={materia.cover} sizes="(max-width: 760px) 100vw, 30vw" />
                  </div>
                  <p className="eyebrow">{materia.category?.name ?? 'Blog Nicolini'}</p>
                  <h3>{materia.title}</h3>
                  <p className="materia__resumo">{materia.excerpt}</p>
                </Link>
              </Reveal>
            ))}
          </div>
        </section>
      )}
      {/* "A loja" do protótipo, com o texto e as fotos de "A casa" do site no ar. */}
      <section id="a-casa" className="home-loja" aria-labelledby="a-loja" data-secao="a-loja">
        <div className="wrap home-loja__grade">
          <Reveal className="home-loja__fotos">
            <CasaFotos />
          </Reveal>
          <Reveal className="home-loja__texto" delay={90}>
            <p className="eyebrow">A loja</p>
            <h2 id="a-loja">
              Para nós, a boa
              <br />
              gastronomia começa
              <br />
              <em>pelo ingrediente.</em>
            </h2>
            <p>
              A Nicolini foi criada para quem aprecia a boa cozinha e busca pelos melhores ingredientes. Nossa seleção reúne
              produtos renomados dos quatro cantos do mundo, cada um com uma história única e o melhor padrão de qualidade.
            </p>
            <p className="home-loja__endereco">
              Visite-nos em Caxias do Sul
              <br />
              <span>
                {casa.endereco.linha1}, {casa.endereco.bairro}
              </span>
              {casa.horarios.map((h) => (
                <span key={h.dia}>
                  <br />
                  {h.dia}: {h.hora.toLowerCase()}
                </span>
              ))}
            </p>
            <div className="acoes">
              <Link className="link" href="/a-loja">
                Conhecer a loja <Arrow />
              </Link>
              <a className="link" href={casa.mapsBusca} target="_blank" rel="noreferrer">
                Abrir no Google Maps <Arrow direction="upRight" />
              </a>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
