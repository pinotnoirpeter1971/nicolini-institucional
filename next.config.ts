import type { NextConfig } from 'next';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { casaNoEngine, engineUrl, indexavel, politicaDeContasNoAr, politicaDeContasVale, versaoDosTermos } from './src/site';

/*
 * O que era o vercel.json (Vite) vive aqui agora.
 *
 * /menu/ é o endereço que circula (links de reserva já enviados a clientes) e o
 * app de public/menu usa caminhos relativos (./css, ./js), que só resolvem com a
 * barra. Por isso o redirect automático de barra do Next fica desligado e o site
 * assume os dele: /menu ganha a barra; todas as outras páginas perdem a barra,
 * para nenhuma ter dois endereços. Redirect e rewrite em next.config viram regra
 * de roteamento na Vercel: nenhuma função roda por visita (o proxy rodaria).
 */

/*
 * Quem pode embutir o site e o /menu/ num quadro: o próprio site e o painel do
 * Engine, cujo visualizador de sites mostra a página dentro dele. Entram o
 * endereço atual do painel, o futuro (gestao.capilanocreative.com, decisão de
 * Pedro) e os laboratórios do painel (3200 e 3299, em 127.0.0.1 e localhost),
 * porque o painel local também embute as prévias deste site.
 */
const quemPodeEmbutir = [
  "'self'",
  'https://capilano-restaurant-engines.vercel.app',
  'https://gestao.capilanocreative.com',
  'http://127.0.0.1:3200',
  'http://localhost:3200',
  'http://127.0.0.1:3299',
  'http://localhost:3299',
];

/*
 * Endereços com outra caixa (/Rustichella, como sai digitado no impresso e na
 * bio). Na Vercel as regras daqui casam SEM diferenciar maiúsculas (o
 * caseSensitiveRoutes do Next não chega ao roteamento de lá), mas os arquivos
 * estáticos diferenciam. Um redirect /Rustichella → /rustichella casaria
 * também o próprio /rustichella e daria laço. Por isso:
 * - as páginas fixas recebem um rewrite para a própria página em minúsculas
 *   (afterFiles: só vale quando o endereço exato não existe; a página já tem
 *   canônico em minúsculas);
 * - /menu (sem barra), em qualquer caixa, redireciona para /menu/;
 * - /MENU/ e afins não podem redirecionar para /menu/ (laço no casamento sem
 *   caixa): servem o app por rewrite, e os arquivos dele (./css, ./js) também.
 * As classes [Rr]… fazem cada regra casar igual nos dois casamentos (com e sem
 * diferença de caixa). O teste (scripts/testar-rotas.mjs) simula os dois sobre
 * o routes-manifest.
 */
function qualquerCaixa(trecho: string) {
  return [...trecho].map((c) => (/[a-z]/.test(c) ? `[${c.toUpperCase()}${c}]` : c)).join('');
}
const MENU = qualquerCaixa('menu');
const mesmaPagina = (pagina: string) => ({
  source: `/:pagina(${qualquerCaixa(pagina)})`,
  destination: `/${pagina}`,
});

/* Só em build de produção (prévia e produção na Vercel, next start). No
 * laboratório (next dev) não há restrição de quadros. */
const emProducao = process.env.NODE_ENV === 'production';

/*
 * Conta de cliente (Engine D-162). O navegador não fala com o Engine na conta:
 * chama /conta-api/<ação> neste domínio, e o site repassa. Assim a sessão vive
 * num cookie HttpOnly do próprio site, que o Engine grava pela resposta
 * repassada. Só estas ações passam (as `ACCOUNT_ACTIONS` do Engine, um trecho
 * cada); qualquer outro endereço em /conta-api é 404 do site e não chega lá.
 */
const ACOES_DA_CONTA = [
  'config', 'signup', 'signup-confirm', 'code-resend', 'login', 'logout', 'password-forgot', 'password-reset',
  'password-change', 'me', 'history', 'intents', 'export', 'delete',
];
/*
 * Sem a política nova valendo, o site não repassa o cadastro: `signup` e
 * `signup-confirm` são 404 do próprio site, mesmo com o cadastro aberto no
 * Engine. Esconder o formulário não basta (um pedido direto a
 * /conta-api/signup criaria a conta sem termos nem política publicados). A
 * chave é a mesma da tela de criar conta (`politicaDeContasVale`, src/site.ts):
 * `politicaDeContasNoAr`, o passo de Pedro, ou o laboratório (`next dev`).
 * Entrar, recuperar a senha e Minha conta seguem para quem já tem conta.
 */
const ACOES_DO_CADASTRO = ['signup', 'signup-confirm'];
const acoesRepassadas = politicaDeContasVale ? ACOES_DA_CONTA : ACOES_DA_CONTA.filter((acao) => !ACOES_DO_CADASTRO.includes(acao));
/* No laboratório com dados simulados (`next dev` sem NEXT_PUBLIC_SITE_DADOS=engine)
 * a conta é respondida no próprio navegador (src/engine/simulado/conta.ts) e
 * nada é repassado: /conta-api responde 404 ali, e nenhum clique do laboratório
 * chega a um Engine de verdade. */
const contaSimulada = process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_SITE_DADOS !== 'engine';

/*
 * O aviso de guarda de dados da reserva mora no /menu, um app estático que não
 * lê src/site.ts: a chave dele (`customerRecordNotice`) fica no config do
 * próprio app. As duas têm de dizer o mesmo; diferentes, o build cai, para o
 * aviso nunca ir ao ar pela metade.
 */
const avisoNoMenu = /customerRecordNotice:\s*true/.test(readFileSync(join(process.cwd(), 'public', 'menu', 'js', 'engine-config.js'), 'utf8'));
if (avisoNoMenu !== politicaDeContasNoAr) {
  throw new Error(
    `politicaDeContasNoAr (src/site.ts) vale ${politicaDeContasNoAr}, mas customerRecordNotice (public/menu/js/engine-config.js) vale ${avisoNoMenu}. Deixe as duas chaves iguais.`,
  );
}

/*
 * A política nova não vai ao ar com ponto em aberto. Com a chave ligada, o
 * build cai se sobrar marca `<AConfirmar>` nos textos de src/legal ou se a
 * versão registrada no aceite ainda for a do rascunho.
 */
if (politicaDeContasNoAr) {
  const pasta = join(process.cwd(), 'src', 'legal');
  const emAberto = readdirSync(pasta).filter((arquivo) => readFileSync(join(pasta, arquivo), 'utf8').includes('<AConfirmar'));
  if (emAberto.length) {
    throw new Error(`politicaDeContasNoAr está ligada, mas ainda há pontos "A confirmar" em src/legal: ${emAberto.join(', ')}. Feche cada um antes de publicar.`);
  }
  if (/rascunho/i.test(versaoDosTermos)) {
    throw new Error(`politicaDeContasNoAr está ligada, mas versaoDosTermos (src/site.ts) ainda vale "${versaoDosTermos}". Troque pela data do texto aprovado.`);
  }
}

const nextConfig: NextConfig = {
  /* Só os testes de build trocam (scripts/testar-catalogo.mjs, testar-blog.mjs): outro build, sem pisar no .next. */
  distDir: process.env.NEXT_DIST_DIR || '.next',
  /* Para mostrar o site a alguém (README): sem o ícone do Next no canto. Só existe no `next dev`. */
  ...(process.env.NEXT_PUBLIC_DEMONSTRACAO === '1' ? { devIndicators: false as const } : {}),
  /* A pasta acima (Site Nicolini) tem um package.json de workspaces que não é
   * deste repositório; a raiz do projeto é esta pasta. */
  turbopack: { root: process.cwd() },
  skipTrailingSlashRedirect: true,
  /* Laboratório (next dev) aberto por 127.0.0.1 e pelo celular no Wi-Fi: sem
   * isto o Next recusa os recursos de desenvolvimento a essas origens e a
   * página não hidrata (o menu não abre). Só o nome do host conta; `*` vale
   * por um trecho do endereço. Faixas de rede local: 192.168/16, 10/8, 172.16/12. */
  allowedDevOrigins: [
    '127.0.0.1',
    '192.168.*.*',
    '10.*.*.*',
    ...Array.from({ length: 16 }, (_, i) => `172.${16 + i}.*.*`),
  ],
  /* As regras deste repositório estão no CONTEXTO.md e no AGENTS.md da pasta
   * de cima; o next dev não deve gerar AGENTS.md/CLAUDE.md aqui. */
  agentRules: false,
  poweredByHeader: false,
  images: { unoptimized: true },

  async redirects() {
    return [
      /* O Next aceita barra opcional no fim de toda regra; a espiada (?!/)
       * impede esta de casar com o próprio /menu/ (em qualquer caixa). */
      { source: `/:menu(${MENU}(?!/))`, destination: '/menu/', permanent: true },
      { source: '/bistro/reservas', destination: '/menu/#/reserva', permanent: false },
      { source: '/bistro/menu', destination: '/menu/', permanent: false },
      { source: '/bistro/rustichella', destination: '/rustichella', permanent: true },
      /* Endereços que circulam fora do site. */
      { source: '/rustichella.html', destination: '/rustichella', permanent: true },
      { source: '/index.html', destination: '/', permanent: true },
      /* Barra final: só /menu/ (em qualquer caixa) fica com ela. O primeiro
       * caractere do trecho não pode ser / nem \ : com //exemplo.com/ o
       * destino viraria //exemplo.com, um redirect para fora do site. */
      { source: `/:caminho((?!${MENU}/?$)[^/\\\\].*)/`, destination: '/:caminho', permanent: true },
    ];
  },

  async rewrites() {
    return {
      beforeFiles: [
        { source: `/:menu(${MENU})/`, destination: '/menu/index.html' },
        {
          source: '/menu-engine/api/v1/public/restaurants/nicolini',
          destination: `${engineUrl}/api/v1/public/restaurants/nicolini`,
        },
        ...(contaSimulada
          ? []
          : [
              {
                source: `/conta-api/:acao(${acoesRepassadas.join('|')})`,
                destination: `${engineUrl}/api/v1/public/restaurants/${casaNoEngine}/account/:acao`,
              },
            ]),
      ],
      /* Só quando o endereço exato não é página nem arquivo: o caminho em
       * minúsculas nunca passa por aqui. */
      afterFiles: [
        mesmaPagina('rustichella'),
        mesmaPagina('bistro'),
        mesmaPagina('a-loja'),
        { source: `/:menu(${MENU})/:arquivo+`, destination: '/menu/:arquivo+' },
      ],
      fallback: [],
    };
  },

  async headers() {
    const comuns = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    ];
    if (emProducao) {
      comuns.push({ key: 'Content-Security-Policy', value: `frame-ancestors ${quemPodeEmbutir.join(' ')}` });
    }
    if (!indexavel) {
      comuns.push({ key: 'X-Robots-Tag', value: 'noindex' });
    }
    /* A conta não manda o endereço a ninguém e fica fora dos buscadores. */
    const daConta = [
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'X-Robots-Tag', value: 'noindex' },
    ];
    /* E ninguém a embute num quadro, nem o painel do Engine: tela de senha dentro de página alheia é
     * o caminho do clique enganado. Vence a regra geral (a última vence na mesma chave); como ela, só
     * em build de produção. */
    if (emProducao) {
      daConta.push({ key: 'Content-Security-Policy', value: "frame-ancestors 'none'" });
    }
    return [
      { source: '/:caminho*', headers: comuns },
      /* O recibo (/pedido#<token>) não manda o endereço a ninguém (SPEC-SITE
       * §7.1). Regra depois da geral: a última vence na mesma chave. */
      { source: '/pedido', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] },
      /* As telas (/conta, /conta/entrar…) e o repasse. No repasse, quem diz
       * que a resposta não se guarda é o próprio Engine (`private, no-store`
       * em toda resposta da conta); a regra daqui cobre o que o site responde
       * sozinho em /conta-api (o 404 de um endereço fora da lista). */
      { source: '/conta/:caminho*', headers: daConta },
      { source: '/conta-api/:caminho*', headers: [...daConta, { key: 'Cache-Control', value: 'private, no-store' }] },
    ];
  },
};

export default nextConfig;
