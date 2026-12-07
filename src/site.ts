/*
 * Configuração pública do site. Tudo aqui vem de variáveis de ambiente
 * públicas (NEXT_PUBLIC_*), com padrão no próprio código: o site não tem segredo.
 *
 * - NEXT_PUBLIC_SITE_URL: origem pública, base dos endereços canônicos, do
 *   sitemap e das imagens de compartilhamento.
 * - NEXT_PUBLIC_SITE_INDEXAVEL: a chave única de indexação. Ausente, "true" ou
 *   "1": indexável (o padrão, como sempre foi), e o robots.txt aponta o sitemap.
 *   "false" ou "0": todas as páginas levam noindex; o robots.txt continua
 *   liberando a leitura, para o buscador conseguir ler o noindex. Qualquer
 *   outro valor derruba o build: um erro de digitação não pode deixar o site
 *   indexável (ou fora do Google) por engano.
 * - NEXT_PUBLIC_ENGINE_URL: endereço do Restaurants Engine, para onde o
 *   /menu-engine/... é repassado. Vai trocar com a mudança de domínio do Engine.
 */
export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.emporionicolini.com.br').replace(/\/+$/, '');

function lerChaveDeIndexacao(valor: string | undefined): boolean {
  const v = (valor ?? '').trim();
  if (v === '' || v === 'true' || v === '1') return true;
  if (v === 'false' || v === '0') return false;
  throw new Error(
    `NEXT_PUBLIC_SITE_INDEXAVEL="${v}" não é um valor conhecido. Use "true" ou "1" (indexável), "false" ou "0" (noindex), ou deixe a variável vazia (indexável).`,
  );
}

export const indexavel = lerChaveDeIndexacao(process.env.NEXT_PUBLIC_SITE_INDEXAVEL);

export const engineUrl = (process.env.NEXT_PUBLIC_ENGINE_URL || 'https://gestao.capilanocreative.com').replace(/\/+$/, '');

/* A chave da casa no Engine (o mesmo `nicolini` do /menu). Blog, Produtos e
 * Pedidos são lidos por ela (SPEC-SITE §3.1). */
export const casaNoEngine = process.env.NEXT_PUBLIC_ENGINE_CASA || 'nicolini';

/* Laboratório: `next dev`. Só nele os módulos novos aparecem, com dados
 * simulados (src/engine/simulado). No build de produção esta constante é
 * `false` já na compilação, e o código simulado nem entra no pacote. */
export const laboratorio = process.env.NODE_ENV === 'development';

/*
 * Conta de cliente (Engine D-162): a chave da política. É O PASSO DE PEDRO.
 *
 * `politicaDeContasNoAr` fica `false` até Pedro aprovar a política de
 * privacidade nova e os termos de uso da conta (rascunhos em src/legal/).
 * Enquanto `false`, no build de produção:
 * - ninguém cria conta pelo site (/conta/criar diz "em breve"; entrar, recuperar
 *   a senha e Minha conta seguem valendo para quem já tem conta);
 * - a sacola e a reserva não mostram o aviso novo de guarda de dados;
 * - /politica-de-privacidade continua a de hoje; /termos-de-uso e o rascunho
 *   da política respondem 404.
 * Ao trocar para `true` (com o texto aprovado): a política nova entra em
 * /politica-de-privacidade, os termos em /termos-de-uso, o cadastro abre e o
 * aviso aparece. Troque junto `versaoDosTermos` (a data do texto aprovado) e
 * `customerRecordNotice` em public/menu/js/engine-config.js (o /menu é um app
 * estático e não lê este arquivo; o next.config.ts derruba o build se os dois
 * ficarem diferentes).
 *
 * No laboratório (`next dev`) vale como ligada, para ver tudo: quem decide o
 * que aparece é `politicaDeContasVale`.
 */
export const politicaDeContasNoAr: boolean = false;
export const politicaDeContasVale = politicaDeContasNoAr || laboratorio;

/* Onde está a política que fala da conta: a publicada ou, enquanto a chave está
 * `false`, o rascunho (que só existe no laboratório). */
export const enderecoDaPolitica = politicaDeContasNoAr ? '/politica-de-privacidade' : '/politica-de-privacidade/rascunho';

/* A versão dos termos e da política que o cadastro registra como aceita
 * (letras, números, ponto, hífen e sublinhado; até 40). Muda quando o texto muda. */
export const versaoDosTermos = 'rascunho-2026-12-07';

/* As páginas fixas do site, na ordem do sitemap. Os módulos (blog, produtos)
 * entram depois, pelos índices do Engine. */
export const paginasFixas = ['/', '/a-loja', '/bistro', '/rustichella'] as const;
