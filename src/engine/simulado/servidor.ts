/*
 * LABORATÓRIO: as leituras de Produtos do SDK, respondidas com os dados
 * simulados. Mesmos nomes, mesmas entradas e mesmas saídas das funções do SDK
 * (src/engine/sdk-0.10.0), inclusive o 404 como `RestaurantsPublicError`.
 * O `cenario` é só do laboratório (`?simular=vazio`): o SDK não tem.
 */
import {
  RestaurantsPublicError,
  type AccountConfigData,
  type PublicProductCardData,
  type PublicProductData,
  type PublicProductPageData,
} from '../sdk-0.10.0/index.js';
import { categoriasDeProdutos, departamentoDoProduto, produtos, slugDaOrigem, subcategoriasDeProdutos } from './dados';

export type Cenario = { vazio?: boolean; conta?: 'desligada' | 'cadastro-fechado' | 'desafio' };
type Base = { apiBaseUrl: string; restaurantKey: string; signal?: AbortSignal };

/* O cursor do laboratório é só a posição; o do Engine é opaco. */
function pagina<T>(lista: T[], cursor: string | null | undefined, limite: number) {
  const inicio = cursor ? Number(cursor.replace(/^p/, '')) || 0 : 0;
  const fim = inicio + limite;
  return { items: lista.slice(inicio, fim), nextCursor: fim < lista.length ? `p${fim}` : null };
}

const ordemPt = new Intl.Collator('pt-BR');

export function cartao(produto: PublicProductData): PublicProductCardData {
  const { description: _d, origin: _o, photos: _p, category: _c, department: _dep, ...cartao } = produto;
  return cartao;
}

/* ── Produtos ─────────────────────────────────────────────────────────────── */

export async function fetchPublicProducts(
  input: Base & { category?: string; origin?: string; featured?: boolean; cursor?: string | null; limit?: number },
  cenario: Cenario = {},
): Promise<PublicProductPageData> {
  if (input.category && !categoriasDeProdutos.some((c) => c.slug === input.category) && !subcategoriasDeProdutos.some((c) => c.slug === input.category))
    throw new RestaurantsPublicError('Categoria não encontrada.', 404);
  if (cenario.vazio) return { items: [], nextCursor: null };
  const lista = produtos
    .filter((p) => !input.category || p.categorySlug === input.category || departamentoDoProduto(p) === input.category)
    .filter((p) => (!input.origin || slugDaOrigem(p) === input.origin) && (!input.featured || p.featured))
    .sort((a, b) => Number(b.featured) - Number(a.featured) || ordemPt.compare(a.name, b.name))
    .map(cartao);
  return pagina(lista, input.cursor, Math.min(input.limit ?? 24, 48));
}

export async function fetchPublicProduct(input: Base & { slug: string }): Promise<PublicProductData | null> {
  return produtos.find((p) => p.slug === input.slug) ?? null;
}

export async function fetchPublicProductCategories(_input: Base) {
  return categoriasDeProdutos.filter((c) => c.count > 0);
}

export async function fetchPublicProductIndex(_input: Base) {
  return produtos.map((p) => ({ slug: p.slug, category: p.categorySlug, updatedAt: '2026-11-10T12:00:00.000Z' }));
}

/* ── Abertura da home (Engine D-152) ──────────────────────────────────────── */

/* Duas fotos depois da abertura de sempre, para ver o carrossel no laboratório
 * (`?simular=vazio` não se aplica: a home sempre tem abertura). */
export async function aberturaDaHome() {
  const foto = (url: string, alt: string, width: number, height: number, x = 0.5, y = 0.5) => ({
    kind: 'image' as const, url, width, height, alt, focus: { x, y }, sources: [],
  });
  return [
    { kind: 'default' as const },
    {
      kind: 'photo' as const, id: 'lab-queijaria', photo: foto('/media/loja/queijaria.jpg', 'O balcão de queijos da Nicolini', 1200, 1500, 0.5, 0.55),
      eyebrow: 'Queijaria', title: 'Queijos curados', titleEmphasis: 'com tempo e calma.',
      subtitle: 'Da serra gaúcha à Itália, escolhidos peça por peça.', cta: { label: 'Ver os queijos', href: '/produtos/queijos' },
    },
    {
      kind: 'photo' as const, id: 'lab-prateleira', photo: foto('/media/loja/prateleira.jpg', 'Prateleira da loja com conservas e azeites', 1200, 1500),
      eyebrow: null, title: 'A despensa', titleEmphasis: 'de quem cozinha bem.', subtitle: null, cta: null,
    },
  ];
}

/* ── Departamentos na home (Engine D-154) ─────────────────────────────────── */

/* Uma escolha de exemplo, para ver a seção como a casa a monta no painel:
 * quatro dos cinco departamentos, em outra ordem, e Vinhos com foto própria
 * no cartão. Os outros usam a foto do balcão (sem foto no Engine). */
export async function departamentosDaHome() {
  const foto = (url: string, alt: string, x = 0.5, y = 0.5) => ({ kind: 'image' as const, url, width: 1200, height: 1500, alt, focus: { x, y }, sources: [] });
  return [
    { slug: 'vinhos', name: 'Vinhos', photo: foto('/media/loja/loja-3.jpg', 'Rótulos de vinho na estante da loja') },
    { slug: 'queijos', name: 'Queijos', photo: null },
    { slug: 'charcutaria', name: 'Charcutaria', photo: null },
    { slug: 'massas', name: 'Massas', photo: null },
  ];
}

/* ── Conta de cliente (Engine D-162) ──────────────────────────────────────── */

/*
 * No laboratório a casa tem conta de cliente e aceita cadastros. `?simular=`
 * nas telas da conta mostra os outros estados: `desligada` (o recurso
 * desligado no Engine: 404), `cadastro-fechado` e `desafio` (o desafio contra
 * robô, com a chave pública de teste da Cloudflare, que sempre passa).
 */
export async function fetchAccountConfig(cenario: Cenario = {}): Promise<AccountConfigData | null> {
  if (cenario.conta === 'desligada') return null;
  return {
    signupOpen: cenario.conta !== 'cadastro-fechado',
    captchaSiteKey: cenario.conta === 'desafio' ? '1x00000000000000000000AA' : null,
    limits: { passwordMin: 8, passwordMax: 128, codeDigits: 8, resendSeconds: 60 },
  };
}
