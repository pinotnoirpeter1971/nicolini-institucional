/*
 * A camada única entre as páginas e o Engine, no servidor (SPEC-SITE §3.1).
 * Nenhuma página chama o Engine por conta própria: passa por aqui.
 *
 * Blog, eventos e páginas: lidos do Engine pelo SDK, no laboratório e em
 * produção (o laboratório aponta para o staging por NEXT_PUBLIC_ENGINE_URL e
 * NEXT_PUBLIC_ENGINE_CASA).
 *
 * Produtos (Etapa 3, catálogo): lê do Engine pelo SDK, com tempo limite, o
 * índice e as categorias guardados por 60 s e compartilhados (404 barato,
 * SPEC-SITE §3.3). Só o laboratório (`next dev`) responde com dados simulados,
 * e só se `NEXT_PUBLIC_SITE_DADOS` não for `engine` (com `engine`, o `next dev`
 * lê o Engine de verdade, como o build). Módulo desligado (404 do Engine) vira
 * `null`/lista vazia: a página dá 404.
 */
import { unstable_cache } from 'next/cache';
import { cache } from 'react';
import type {
  AccountConfigData,
  BlogPageData,
  BlogPostData,
  BlogPostKind,
  BlogPostsPage,
  PublicProductCardData,
  PublicProductCategoryData,
  PublicProductData,
  PublicProductIndexEntry,
  PublicProductPageData,
  PublicMediaData,
} from './sdk-0.10.0/index.js';
import {
  RestaurantsAccountError,
  RestaurantsPublicError,
  fetchAccountConfig,
  fetchBlogCategories,
  fetchBlogIndex,
  fetchBlogPage,
  fetchBlogPages,
  fetchBlogPost,
  fetchBlogPosts,
  fetchPublicProduct,
  fetchPublicProductCategories,
  fetchPublicProductIndex,
  fetchPublicProducts,
} from './sdk-0.10.0/index.js';
import { casaNoEngine, engineUrl, laboratorio } from '../site';

export type Cenario = { vazio?: boolean; conta?: 'desligada' | 'cadastro-fechado' | 'desafio' };
type Simulado = typeof import('./simulado/servidor');

const base = { apiBaseUrl: engineUrl, restaurantKey: casaNoEngine };

/** O `?simular=` do laboratório. No build de produção nem lê o endereço (a página continua estática). */
export async function cenarioDoLaboratorio(searchParams: Promise<Record<string, string | string[] | undefined>>): Promise<Cenario> {
  if (!laboratorio) return {};
  const { simular } = await searchParams;
  return { vazio: simular === 'vazio', conta: simular === 'desligada' || simular === 'cadastro-fechado' || simular === 'desafio' ? simular : undefined };
}

/* ── Produtos ─────────────────────────────────────────────────────────────── */

/** Itens por página na grade da categoria; o resto entra pelo "ver mais". */
export const PRODUTOS_POR_PAGINA = 12;

/* No laboratório com dados simulados (o padrão do `next dev`). A condição
 * precisa estar escrita aqui para o build de produção cortar o import. */
async function simulado(): Promise<Simulado | null> {
  if (process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_SITE_DADOS !== 'engine') return import('./simulado/servidor');
  return null;
}

const TEMPO_LIMITE_MS = 5000;
const sinal = () => AbortSignal.timeout(TEMPO_LIMITE_MS);

/* A falha do Engine fica guardada por alguns segundos (SPEC-SITE §3.3): com ele fora do ar, página vencida ou
 * slug inventado não geram uma chamada nova a cada visita. Erro 4xx não conta (é resposta, não falha).
 * Cada disjuntor guarda a própria falha: quem lê por um não é barrado pela falha de outro. */
const FALHA_GUARDADA_MS = 15_000;
function disjuntor() {
  let falhaGuardada: { erro: unknown; ate: number } | null = null;
  return async function ler<T>(leitura: () => Promise<T>): Promise<T> {
    if (falhaGuardada && Date.now() < falhaGuardada.ate) throw falhaGuardada.erro;
    try {
      return await leitura();
    } catch (erro) {
      const resposta = (erro instanceof RestaurantsPublicError || erro instanceof RestaurantsAccountError) && erro.status >= 400 && erro.status < 500;
      if (!resposta) falhaGuardada = { erro, ate: Date.now() + FALHA_GUARDADA_MS };
      throw erro;
    }
  };
}
/* O do conteúdo: produtos, blog e páginas. A conta tem o dela (no fim do arquivo). */
const noEngine = disjuntor();

/* No build, uma leitura que falha vale como "sem este conteúdo": o deploy não cai e a revalidação corrige. */
async function ouVazioNoBuild<T>(ler: () => Promise<T>, vazio: T): Promise<T> {
  try {
    return await ler();
  } catch (erro) {
    if (process.env.NEXT_PHASE === 'phase-production-build') return vazio;
    throw erro;
  }
}

/* Módulo desligado ou casa inexistente: o Engine responde 404. */
async function ou404<T>(leitura: Promise<T>): Promise<T | null> {
  try {
    return await leitura;
  } catch (erro) {
    if (erro instanceof RestaurantsPublicError && erro.status === 404) return null;
    throw erro;
  }
}

/* O build não depende do Engine (SPEC-SITE §3.3): se ele não responder durante
 * o build, a página nasce como "módulo desligado" e se refaz na primeira
 * visita depois de 60 s. Em execução o erro sobe: a página mantém a última
 * versão boa e o erro não é guardado. */
async function tolerandoOBuild<T>(leitura: Promise<T | null>): Promise<T | null> {
  try {
    return await leitura;
  } catch (erro) {
    if (process.env.NEXT_PHASE === 'phase-production-build') return null;
    throw erro;
  }
}

const chaveDoCache = [engineUrl, casaNoEngine];

/* Uma chamada por minuto, para todas as páginas e visitantes. */
const categoriasEmCache = unstable_cache(
  () => ou404(noEngine(() => fetchPublicProductCategories({ ...base, signal: sinal() }))),
  ['produtos-categorias', ...chaveDoCache],
  { revalidate: 60 },
);
const indiceEmCache = unstable_cache(
  () => ou404(noEngine(() => fetchPublicProductIndex({ ...base, signal: sinal() }))),
  ['produtos-indice', ...chaveDoCache],
  { revalidate: 60 },
);

/** As categorias com produto no ar, ou `null` se o módulo Produtos está desligado. */
export async function categoriasDeProdutos(): Promise<PublicProductCategoryData[] | null> {
  const s = await simulado();
  if (s) return s.fetchPublicProductCategories(base);
  return tolerandoOBuild(categoriasEmCache());
}

/**
 * Onde um slug de /produtos/[categoria] mora: num departamento (ele mesmo) ou
 * dentro dele (D-141). `null` se não há categoria com produto no ar com esse slug.
 */
export async function localizarCategoria(slug: string) {
  const categorias = await categoriasDeProdutos();
  if (!categorias) return null;
  for (const departamento of categorias) {
    if (departamento.slug === slug) return { categorias, departamento, filha: null };
    const filha = (departamento.children ?? []).find((c) => c.slug === slug);
    if (filha) return { categorias, departamento, filha };
  }
  return null;
}

export async function produtos(
  filtro: { category?: string; origin?: string; featured?: boolean; cursor?: string | null; limit?: number },
  cenario?: Cenario,
): Promise<PublicProductPageData> {
  const s = await simulado();
  if (s) return s.fetchPublicProducts({ ...base, ...filtro }, cenario);
  /* O `?simular=vazio` só chega aqui no laboratório (em produção `cenario` é sempre vazio). */
  if (cenario?.vazio) return { items: [], nextCursor: null };
  return ouVazioNoBuild(() => noEngine(() => fetchPublicProducts({ ...base, ...filtro, signal: sinal() })), { items: [], nextCursor: null });
}

/*
 * PROVISÓRIO (busca do header, demonstração de 12/11/2026; Pedro desfaz depois): o catálogo inteiro,
 * lido do Engine no máximo uma vez por minuto e compartilhado. A busca filtra esta cópia, então um
 * termo novo não vira chamada ao Engine. Até 15 páginas de 48 (720 produtos; 513 desde 19/11/2026); acima disso a busca
 * pede um endpoint próprio no Engine.
 */
const CATALOGO_PAGINAS_MAX = 15;
const catalogoEmCache = unstable_cache(
  async (): Promise<PublicProductCardData[]> => {
    const itens: PublicProductCardData[] = [];
    let cursor: string | null = null;
    for (let i = 0; i < CATALOGO_PAGINAS_MAX; i++) {
      const pagina: PublicProductPageData = await produtos({ limit: 48, cursor });
      itens.push(...pagina.items);
      if (!pagina.nextCursor) break;
      cursor = pagina.nextCursor;
    }
    return itens;
  },
  ['produtos-catalogo-busca', ...chaveDoCache],
  { revalidate: 60 },
);

/** Todos os produtos no ar, para a busca provisória do header (guardados por 60 s). */
export const catalogoParaBusca = cache(() => catalogoEmCache());

/* O índice é a porta do 404 barato: slug que não está nele não chega ao Engine. */
export const indiceDeProdutos = cache(async (): Promise<PublicProductIndexEntry[]> => {
  const s = await simulado();
  if (s) return s.fetchPublicProductIndex(base);
  return (await tolerandoOBuild(indiceEmCache())) ?? [];
});

export const produto = cache(async (slug: string): Promise<PublicProductData | null> => {
  const s = await simulado();
  if (s) return s.fetchPublicProduct({ ...base, slug });
  if (!(await indiceDeProdutos()).some((p) => p.slug === slug)) return null;
  return ouVazioNoBuild(() => noEngine(() => fetchPublicProduct({ ...base, slug, signal: sinal() })), null);
});

/* ── Blog e eventos ───────────────────────────────────────────────────────── */

export const MATERIAS_NA_PRIMEIRA_PAGINA = 7;
export const MATERIAS_POR_PAGINA = 6;

/* Por quanto tempo o servidor guarda o índice e as categorias do Blog. */
const GUARDA_S = 60;
const emBuild = process.env.NEXT_PHASE === 'phase-production-build';

const doBlog = () => ({ ...base, signal: sinal() });

/* O `null` do 404 também é guardado: com o Blog desligado, endereço inventado não vira chamada nova ao Engine. */
const indiceGuardado = unstable_cache(() => ou404(noEngine(() => fetchBlogIndex(doBlog()))), ['blog-indice', engineUrl, casaNoEngine], { revalidate: GUARDA_S });
const categoriasGuardadas = unstable_cache(() => ou404(noEngine(() => fetchBlogCategories(doBlog()))), ['blog-categorias', engineUrl, casaNoEngine], {
  revalidate: GUARDA_S,
});

/* No build, o Engine fora do ar vale como Blog desligado: o build não depende dele (SPEC-SITE §3.3). A página
 * nasce 404 e a revalidação a corrige; em execução, o erro sobe e o Next segue servindo a última versão boa. */
async function noBuildSemEngine<T>(ler: () => Promise<T | null>): Promise<T | null> {
  try {
    return await ler();
  } catch (erro) {
    if (emBuild) return null;
    throw erro;
  }
}

/** Todas as matérias e eventos no ar. `null`: o Blog está desligado para a casa (a página repassa o 404). */
export const indiceDoBlog = cache(() => noBuildSemEngine(indiceGuardado));

/** As categorias com matéria no ar. `null`: Blog desligado. */
export const categoriasDoBlog = cache(() => noBuildSemEngine(categoriasGuardadas));

export async function materias(filtro: { kind: BlogPostKind; category?: string; when?: 'upcoming' | 'past'; cursor?: string; limit?: number }): Promise<BlogPostsPage> {
  return ouVazioNoBuild(() => noEngine(() => fetchBlogPosts({ ...doBlog(), ...filtro })), { items: [], nextCursor: null });
}

/** A matéria inteira (uma chamada por renderização, mesmo lida pelos metadados e pela página). */
export const materia = cache(async (slug: string): Promise<BlogPostData | null> => ouVazioNoBuild(() => noEngine(() => fetchBlogPost({ ...doBlog(), slug })), null));

/* ── Páginas (Engine D-157) ───────────────────────────────────────────────── */

/*
 * Páginas próprias do site (ex.: /bistro/eventos), escritas no painel em Sites
 * → Páginas. Moram no Blog do Engine, mas fora das listas e do índice dele. O
 * índice delas é a porta do 404 barato da rota que pega todo endereço que não
 * é página fixa: caminho fora dele não chega ao Engine. 404 do Engine (Blog
 * desligado, ou Engine anterior às páginas) vira `null`, guardado como o resto.
 */
const paginasGuardadas = unstable_cache(() => ou404(noEngine(() => fetchBlogPages(doBlog()))), ['blog-paginas', engineUrl, casaNoEngine], { revalidate: GUARDA_S });

/** As páginas no ar (caminho, título e a última alteração). `null`: Blog desligado ou Engine sem páginas. */
export const indiceDePaginas = cache(() => noBuildSemEngine(paginasGuardadas));

/** A página inteira pelo caminho, ou `null` se ela não está no ar (sem chamar o Engine fora do índice). */
export const paginaDoSite = cache(async (caminho: string): Promise<BlogPageData | null> => {
  const indice = await indiceDePaginas();
  if (!indice?.some((p) => p.path === caminho)) return null;
  return ouVazioNoBuild(() => noEngine(() => fetchBlogPage({ ...doBlog(), path: caminho })), null);
});

/* ── Abertura da home (Engine D-152) ──────────────────────────────────────── */

/*
 * As aberturas da página inicial, editadas no painel (Sites → Abertura do
 * site): `default` é a abertura do desenho do site (o vídeo), as outras são
 * fotos com textos e botão, na ordem em que aparecem. Nunca vazia. Lida ao
 * vivo do Engine, guardada por 60 s e dividida por todos os visitantes. Sem
 * SDK por enquanto: uma leitura só, conferida aqui. Engine fora, rota ainda
 * não publicada ou resposta estranha: a abertura de sempre, e a home não cai.
 */
export type AberturaDaHome =
  | { kind: 'default' }
  | {
      kind: 'photo';
      id: string;
      photo: PublicMediaData;
      eyebrow: string | null;
      title: string;
      titleEmphasis: string | null;
      subtitle: string | null;
      cta: { label: string; href: string } | null;
    };

const ABERTURA_PADRAO: AberturaDaHome[] = [{ kind: 'default' }];

const texto = (valor: unknown) => (typeof valor === 'string' && valor.trim() ? valor.trim() : null);
const linkSeguro = (href: string) => (href.startsWith('/') && !href.startsWith('//') && !href.startsWith('/\\')) || /^https:\/\/[^\s/]+\.[^\s]+$/.test(href);

/* Confere cada abertura; a que não passa sai (as outras ficam). */
export function lerAberturas(corpo: unknown): AberturaDaHome[] {
  const slides = (corpo as { data?: { slides?: unknown } } | null)?.data?.slides;
  if (!Array.isArray(slides)) return ABERTURA_PADRAO;
  const lidas = slides.flatMap((bruto): AberturaDaHome[] => {
    const s = bruto as Record<string, unknown>;
    if (s?.kind === 'default') return [{ kind: 'default' }];
    const foto = s?.photo as PublicMediaData | undefined;
    const titulo = texto(s?.title);
    if (s?.kind !== 'photo' || !titulo || foto?.kind !== 'image' || typeof foto.url !== 'string' || !/^https:\/\//.test(foto.url)) return [];
    const cta = s.cta as { label?: unknown; href?: unknown } | null;
    const rotulo = texto(cta?.label);
    const href = texto(cta?.href);
    return [{
      kind: 'photo',
      id: String(s.id),
      photo: { ...foto, alt: typeof foto.alt === 'string' ? foto.alt : '', sources: Array.isArray(foto.sources) ? foto.sources : [] },
      eyebrow: texto(s.eyebrow),
      title: titulo,
      titleEmphasis: texto(s.titleEmphasis),
      subtitle: texto(s.subtitle),
      cta: rotulo && href && linkSeguro(href) ? { label: rotulo, href } : null,
    }];
  });
  return lidas.length ? lidas : ABERTURA_PADRAO;
}

const aberturaEmCache = unstable_cache(
  async (): Promise<AberturaDaHome[]> => {
    const resposta = await fetch(`${engineUrl}/api/v1/public/restaurants/${encodeURIComponent(casaNoEngine)}/site/hero`, {
      headers: { accept: 'application/json' },
      signal: sinal(),
    });
    /* 404: casa sem a abertura (ou o Engine anterior, sem a rota). É resposta: a padrão, guardada. */
    if (resposta.status === 404) return ABERTURA_PADRAO;
    if (!resposta.ok) throw new Error(`Engine respondeu ${resposta.status} na abertura.`);
    return lerAberturas(await resposta.json());
  },
  ['abertura-da-home', ...chaveDoCache],
  { revalidate: 60 },
);

export async function aberturaDaHome(): Promise<AberturaDaHome[]> {
  const s = await simulado();
  if (s) return s.aberturaDaHome();
  try {
    return await aberturaEmCache();
  } catch {
    return ABERTURA_PADRAO;
  }
}

/* ── Departamentos na home (Engine D-154) ─────────────────────────────────── */

/*
 * Os cartões da seção de departamentos da home ("A casa tem muitos
 * caminhos"), escolhidos no painel (Sites → Departamentos na home): quais, em
 * que ordem e com que foto (a própria do cartão ou a do departamento). O
 * Engine já manda só os visíveis com produto no ar. `null` é o padrão: a home
 * mostra todos os departamentos, como sempre. Lista vazia: a casa escolheu,
 * mas menos de 2 têm produto no ar, e a seção sai da home. Lida ao vivo, guardada por 60 s
 * e dividida por todos os visitantes. Sem SDK por enquanto, como a abertura:
 * uma leitura só, conferida aqui. Engine fora, rota ainda não publicada ou
 * resposta estranha: o padrão, e a home não cai.
 */
export type DepartamentoDaHome = { slug: string; name: string; photo: PublicMediaData | null };

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/* Confere cada cartão; o que não passa sai. Vazia é resposta (a seção sai); com cartões e nenhum que passe, o padrão. */
export function lerDepartamentosDaHome(corpo: unknown): DepartamentoDaHome[] | null {
  const lista = (corpo as { data?: { departments?: unknown } } | null)?.data?.departments;
  if (!Array.isArray(lista)) return null;
  if (lista.length === 0) return [];
  const lidos = lista.flatMap((bruto): DepartamentoDaHome[] => {
    const d = bruto as Record<string, unknown>;
    const nome = texto(d?.name);
    if (typeof d?.slug !== 'string' || !SLUG.test(d.slug) || !nome) return [];
    const foto = d.photo as PublicMediaData | null | undefined;
    const fotoBoa = foto?.kind === 'image' && typeof foto.url === 'string' && /^https:\/\//.test(foto.url)
      ? { ...foto, alt: typeof foto.alt === 'string' ? foto.alt : '', sources: Array.isArray(foto.sources) ? foto.sources : [] }
      : null;
    return [{ slug: d.slug, name: nome, photo: fotoBoa }];
  });
  return lidos.length ? lidos : null;
}

const departamentosDaHomeEmCache = unstable_cache(
  async (): Promise<DepartamentoDaHome[] | null> => {
    const resposta = await fetch(`${engineUrl}/api/v1/public/restaurants/${encodeURIComponent(casaNoEngine)}/site/home-departments`, {
      headers: { accept: 'application/json' },
      signal: sinal(),
    });
    /* 404: Produtos desligado, ou o Engine anterior, sem a rota. É resposta: o padrão, guardado. */
    if (resposta.status === 404) return null;
    if (!resposta.ok) throw new Error(`Engine respondeu ${resposta.status} nos departamentos da home.`);
    return lerDepartamentosDaHome(await resposta.json());
  },
  ['departamentos-da-home', ...chaveDoCache],
  { revalidate: 60 },
);

export async function departamentosDaHome(): Promise<DepartamentoDaHome[] | null> {
  const s = await simulado();
  if (s) return s.departamentosDaHome();
  try {
    return await departamentosDaHomeEmCache();
  } catch {
    return null;
  }
}

/* ── Conta de cliente (Engine D-162) ──────────────────────────────────────── */

/*
 * Se a casa tem conta de cliente (o recurso Clientes ligado no Engine), se
 * aceita cadastros e os limites. `null`: a casa não tem o recurso, e o site
 * mostra o ícone travado e responde 404 em /conta…, sem deploy. É a única
 * leitura da conta que o servidor do site faz (o resto é do navegador, por
 * /conta-api): guardada por 60 s e dividida por todas as páginas, como o
 * índice do Blog; o `null` também é guardado.
 *
 * A conta tem o próprio disjuntor, separado do de produtos e blog: a Moldura lê
 * esta configuração em toda página, e uma falha só dela (o Engine respondendo
 * 5xx ou demorando só em /account/config) não pode barrar as outras leituras.
 * E a falha nunca sobe: vale como conta desligada, por pouco tempo (os 15 s do
 * disjuntor, sem nova chamada, mais a guarda da página), e volta sozinha. As
 * páginas seguem no ar, só sem o ícone e sem /conta….
 */
const naConta = disjuntor();
const contaGuardada = unstable_cache(
  () => naConta(() => fetchAccountConfig({ accountBaseUrl: `${engineUrl}/api/v1/public/restaurants/${encodeURIComponent(casaNoEngine)}/account`, signal: sinal() })),
  ['conta-config', ...chaveDoCache],
  { revalidate: GUARDA_S },
);

/* Por renderização, uma leitura só: a Moldura da página e a da página 404 (que o Next desenha junto
 * com toda página) dividem a mesma, em vez de chamarem o Engine as duas ao mesmo tempo. */
const contaDaVez = cache(() => contaGuardada());

/* Uma linha no log por falha nova (a guardada pelo disjuntor volta igual, e não repete o aviso). */
let falhaDaContaAvisada: unknown = null;

export async function configDeContas(cenario?: Cenario): Promise<AccountConfigData | null> {
  const s = await simulado();
  if (s) return s.fetchAccountConfig(cenario);
  try {
    return await contaDaVez();
  } catch (erro) {
    if (!emBuild && erro !== falhaDaContaAvisada) {
      falhaDaContaAvisada = erro;
      console.error('Conta de cliente: a configuração não veio do Engine; vale como desligada por alguns segundos', erro);
    }
    return null;
  }
}
