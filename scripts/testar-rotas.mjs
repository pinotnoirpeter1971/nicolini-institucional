#!/usr/bin/env node
/*
 * Teste do contrato de endereços do site (tabela "Rotas e o que não pode
 * quebrar" do CONTEXTO.md). Sobe `next start` numa porta livre sobre o build
 * que já existe em .next/, confere cada endereço e encerra. Node puro.
 *
 *   npm run build && npm run test:rotas     (ou só `npm test`, que faz os dois)
 *
 * Não depende do Engine no ar: do /menu-engine/... confere só que a rota não
 * é um 404 do site.
 */
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
/* Endereço de produto que nunca existe no Engine (o Slug de produto não aceita "--"). */
const PRODUTO_QUE_NAO_EXISTE = 'nunca--existe-no-catalogo';
if (!existsSync(join(raiz, '.next', 'BUILD_ID'))) {
  console.error('Sem build em .next/. Rode `npm run build` antes (ou `npm test`).');
  process.exit(1);
}

const portaLivre = () =>
  new Promise((ok, falha) => {
    const s = createServer();
    s.once('error', falha);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

const porta = await portaLivre();
const servidor = spawn(join(raiz, 'node_modules', '.bin', 'next'), ['start', '--hostname', '127.0.0.1', '--port', String(porta)], {
  cwd: raiz,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let saida = '';
servidor.stdout.on('data', (d) => (saida += d));
servidor.stderr.on('data', (d) => (saida += d));

/* GET cru, sem seguir redirect e sem normalizar o caminho (// e \ chegam como estão). */
function pedir(caminho) {
  return new Promise((ok, falha) => {
    const req = request({ host: '127.0.0.1', port: porta, path: caminho, method: 'GET', headers: { 'accept-encoding': 'identity' } }, (res) => {
      let corpo = '';
      res.setEncoding('utf8');
      res.on('data', (d) => (corpo += d));
      res.on('end', () => ok({ status: res.statusCode, headers: res.headers, corpo }));
    });
    req.on('error', falha);
    req.setTimeout(15000, () => req.destroy(new Error(`tempo esgotado em ${caminho}`)));
    req.end();
  });
}

async function esperarNoAr() {
  for (let i = 0; i < 100; i++) {
    try {
      await pedir('/robots.txt');
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  throw new Error(`next start não respondeu na porta ${porta}:\n${saida}`);
}

let falhas = 0;
let total = 0;
function conferir(nome, condicao, detalhe = '') {
  total++;
  if (condicao) console.log(`  ok    ${nome}`);
  else {
    falhas++;
    console.log(`  FALHA ${nome}${detalhe ? `  (${detalhe})` : ''}`);
  }
}

async function pagina(caminho, testes = () => {}) {
  const r = await pedir(caminho);
  conferir(`${caminho} → 200`, r.status === 200, `veio ${r.status} ${r.headers.location ?? ''}`);
  testes(r);
  return r;
}

async function redirect(caminho, status, destino) {
  const r = await pedir(caminho);
  conferir(`${caminho} → ${status} ${destino}`, r.status === status && r.headers.location === destino, `veio ${r.status} ${r.headers.location ?? '(sem location)'}`);
}

/* Redirect que não pode sair do site: ou não redireciona, ou o destino é um caminho local. */
async function semRedirectAberto(caminho) {
  const r = await pedir(caminho);
  const loc = r.headers.location;
  const local = !loc || (/^\/(?![/\\])/.test(loc) && !/^\/\\/.test(loc));
  conferir(`${JSON.stringify(caminho)} não redireciona para fora`, local, `veio ${r.status} ${loc}`);
}

const meta = (html, re) => (html.match(re) || [])[1];

/* Endereço em outra caixa que abre a página por rewrite: 200, sem redirect, com o canônico em minúsculas. */
async function pagina_(caminho, canonicoEsperado) {
  const r = await pedir(caminho);
  const canonico = meta(r.corpo, /<link rel="canonical" href="([^"]+)"/) || '';
  conferir(
    `${caminho} → 200 com a página ${canonicoEsperado}`,
    r.status === 200 && !r.headers.location && new URL(canonico || 'http://x/').pathname === canonicoEsperado,
    `veio ${r.status} ${r.headers.location ?? ''} canônico ${canonico}`,
  );
}

/*
 * A Vercel casa as regras do routes-manifest SEM diferenciar maiúsculas, mas os
 * arquivos estáticos (as páginas prontas e public/) diferenciam. O next start
 * local não reproduz isso inteiro (no macOS o disco também não diferencia), então
 * o roteamento é simulado aqui sobre o manifesto, com e sem a flag `i`:
 * redirects (o primeiro que casa, seguido até o fim, acusando laço), depois os
 * rewrites beforeFiles, os arquivos (com diferença de caixa) e os afterFiles.
 */
function simularRoteamento() {
  const manifesto = JSON.parse(readFileSync(join(raiz, '.next', 'routes-manifest.json'), 'utf8'));
  const { redirects, rewrites } = manifesto;
  const antes = Array.isArray(rewrites) ? [] : rewrites.beforeFiles;
  const depois = Array.isArray(rewrites) ? rewrites : rewrites.afterFiles;
  const paginas = new Set(['/', '/a-loja', '/bistro', '/rustichella']);
  const publicos = new Set();
  const listar = (dir, prefixo) => {
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      const caminho = `${prefixo}/${item.name}`;
      if (item.isDirectory()) listar(join(dir, item.name), caminho);
      else publicos.add(caminho);
    }
  };
  listar(join(raiz, 'public'), '');
  const existe = (c) => paginas.has(c) || publicos.has(c);

  /* Troca :nome (e :nome+ / :nome*) do destino pelo grupo de mesmo número na fonte. */
  const destino = (regra, m) => {
    const nomes = [...regra.source.matchAll(/:([A-Za-z_]\w*)/g)].map((x) => x[1]);
    return regra.destination.replace(/:([A-Za-z_]\w*)[+*?]?/g, (_, nome) => m[nomes.indexOf(nome) + 1] ?? '');
  };
  const casar = (regras, caminho, flags) => {
    for (const regra of regras) {
      if (regra.internal) continue;
      const m = new RegExp(regra.regex, flags).exec(caminho);
      if (m) return { regra, para: destino(regra, m) };
    }
    return null;
  };

  function resolver(caminho, flags) {
    const vistos = [caminho];
    let atual = caminho;
    for (let i = 0; i < 8; i++) {
      const r = casar(redirects, atual, flags);
      if (!r) break;
      const proximo = r.para.split('#')[0];
      if (vistos.includes(proximo)) return { laco: [...vistos, proximo] };
      vistos.push(proximo);
      atual = proximo;
    }
    if (vistos.length > 4) return { laco: vistos };
    let alvo = atual;
    const a = casar(antes, alvo, flags);
    if (a) alvo = a.para;
    if (!existe(alvo)) {
      const d = casar(depois, alvo, flags);
      if (d) alvo = d.para;
    }
    return { redirects: vistos.slice(1), alvo, existe: existe(alvo) };
  }

  /* [endereço pedido, onde a barra de endereço termina, o que é servido] */
  const casos = [
    ['/', '/', '/'],
    ['/rustichella', '/rustichella', '/rustichella'],
    ['/Rustichella', '/Rustichella', '/rustichella'],
    ['/RUSTICHELLA', '/RUSTICHELLA', '/rustichella'],
    ['/RUSTICHELLA/', '/RUSTICHELLA', '/rustichella'],
    ['/rustichella/', '/rustichella', '/rustichella'],
    ['/bistro', '/bistro', '/bistro'],
    ['/Bistro', '/Bistro', '/bistro'],
    ['/BISTRO/', '/BISTRO', '/bistro'],
    ['/a-loja', '/a-loja', '/a-loja'],
    ['/A-Loja', '/A-Loja', '/a-loja'],
    ['/A-LOJA', '/A-LOJA', '/a-loja'],
    ['/menu', '/menu/', '/menu/index.html'],
    ['/Menu', '/menu/', '/menu/index.html'],
    ['/MENU', '/menu/', '/menu/index.html'],
    ['/menu/', '/menu/', '/menu/index.html'],
    ['/Menu/', '/Menu/', '/menu/index.html'],
    ['/MENU/', '/MENU/', '/menu/index.html'],
    ['/menu/css/app.css', '/menu/css/app.css', '/menu/css/app.css'],
    ['/MENU/css/app.css', '/MENU/css/app.css', '/menu/css/app.css'],
    ['/Menu/js/app.js', '/Menu/js/app.js', '/menu/js/app.js'],
    ['/bistro/rustichella', '/rustichella', '/rustichella'],
    ['/rustichella.html', '/rustichella', '/rustichella'],
    ['/index.html', '/', '/'],
  ];
  /* Só no casamento sem caixa (o da Vercel) estas também acertam. */
  const soSemCaixa = [
    ['/Bistro/Rustichella', '/rustichella', '/rustichella'],
    ['/Rustichella.html', '/rustichella', '/rustichella'],
    ['/BISTRO/MENU', '/menu/', '/menu/index.html'],
  ];
  for (const flags of ['', 'i']) {
    const nome = flags ? 'sem diferença de caixa' : 'com diferença de caixa';
    for (const [pedido, barra, servido] of flags ? [...casos, ...soSemCaixa] : casos) {
      const r = resolver(pedido, flags);
      if (r.laco) {
        conferir(`[${nome}] ${pedido} sem laço`, false, r.laco.join(' → '));
        continue;
      }
      const fim = r.redirects.at(-1) ?? pedido;
      conferir(
        `[${nome}] ${pedido} → ${barra === pedido ? '' : `${barra}, `}serve ${servido}`,
        fim === barra && r.alvo === servido && r.existe,
        `terminou em ${fim} servindo ${r.alvo}${r.existe ? '' : ' (não existe)'}`,
      );
    }
    /* Nenhum redirect volta a casar o próprio destino: destino fixo não redireciona de novo. */
    for (const regra of redirects.filter((x) => !x.internal && !x.destination.includes(':'))) {
      const alvo = regra.destination.split('#')[0];
      conferir(`[${nome}] destino ${alvo} de ${regra.source} não redireciona`, !casar(redirects, alvo, flags));
    }
  }
}

try {
  await esperarNoAr();
  console.log(`next start em 127.0.0.1:${porta}\n`);

  console.log('Páginas fixas');
  const home = await pagina('/', (r) => {
    conferir('/ og:image da casa', /og-nicolini\.jpg/.test(meta(r.corpo, /<meta property="og:image" content="([^"]+)"/) || ''));
    conferir('/ sem Google Fonts', !/fonts\.(googleapis|gstatic)\.com/.test(r.corpo));
  });
  await pagina('/a-loja');
  await pagina('/bistro');
  await pagina('/rustichella', (r) => {
    const titulo = meta(r.corpo, /<title>([^<]+)<\/title>/) || '';
    const ogImagem = meta(r.corpo, /<meta property="og:image" content="([^"]+)"/) || '';
    const canonico = meta(r.corpo, /<link rel="canonical" href="([^"]+)"/) || '';
    const tituloHome = meta(home.corpo, /<title>([^<]+)<\/title>/) || '';
    conferir('/rustichella <title> próprio', /Rustichella/.test(titulo) && titulo !== tituloHome, titulo);
    conferir('/rustichella og:image própria', /\/media\/rustichella\/og-rustichella\.jpg$/.test(ogImagem), ogImagem);
    conferir('/rustichella canônico próprio', /\/rustichella$/.test(canonico), canonico);
  });

  console.log('\n/menu/ (o endereço que circula)');
  const menu = await pagina('/menu/', (r) => {
    conferir('/menu/ sem redirect', !r.headers.location);
    conferir('/menu/ é o app (./css/app.css)', r.corpo.includes('href="./css/app.css"'));
  });
  const js = (menu.corpo.match(/src="\.\/(js\/[^"]+\.js)"/) || [])[1];
  conferir('/menu/ referencia um ./js/…', Boolean(js), 'nenhum ./js/ no HTML');
  const css = await pedir('/menu/css/app.css');
  conferir('/menu/css/app.css → 200 text/css', css.status === 200 && /text\/css/.test(css.headers['content-type'] || ''), `${css.status} ${css.headers['content-type']}`);
  if (js) {
    const r = await pedir(`/menu/${js}`);
    conferir(`/menu/${js} → 200 javascript`, r.status === 200 && /javascript/.test(r.headers['content-type'] || ''), `${r.status} ${r.headers['content-type']}`);
  }
  await redirect('/menu', 308, '/menu/');
  const engine = await pedir('/menu-engine/api/v1/public/restaurants/nicolini');
  conferir('/menu-engine/… é reescrito (não é 404 do site)', engine.status !== 404, `veio ${engine.status}`);

  console.log('\nRedirects');
  await redirect('/bistro/reservas', 307, '/menu/#/reserva');
  await redirect('/bistro/menu', 307, '/menu/');
  await redirect('/bistro/rustichella', 308, '/rustichella');
  await redirect('/rustichella.html', 308, '/rustichella');
  await redirect('/index.html', 308, '/');

  console.log('\nOutra caixa (o next start, como a Vercel, casa as regras sem diferenciar maiúsculas)');
  for (const [caminho, pagina] of [['/Rustichella', '/rustichella'], ['/RUSTICHELLA', '/rustichella'], ['/Bistro', '/bistro'], ['/A-Loja', '/a-loja']]) {
    await pagina_(caminho, pagina);
  }
  await redirect('/RUSTICHELLA/', 308, '/RUSTICHELLA');
  await redirect('/Menu', 308, '/menu/');
  await redirect('/MENU', 308, '/menu/');
  const menuCaixa = await pedir('/MENU/');
  conferir('/MENU/ → 200 com o app, sem redirect', menuCaixa.status === 200 && !menuCaixa.headers.location && menuCaixa.corpo.includes('href="./css/app.css"'), `veio ${menuCaixa.status} ${menuCaixa.headers.location ?? ''}`);
  const cssCaixa = await pedir('/MENU/css/app.css');
  conferir('/MENU/css/app.css → 200 text/css', cssCaixa.status === 200 && /text\/css/.test(cssCaixa.headers['content-type'] || ''), `${cssCaixa.status}`);

  console.log('\nRoteamento da Vercel simulado sobre o routes-manifest (com e sem diferença de caixa)');
  simularRoteamento();

  console.log('\nBarra final (nenhuma página com dois endereços)');
  await redirect('/a-loja/', 308, '/a-loja');
  await redirect('/bistro/', 308, '/bistro');
  await redirect('/rustichella/', 308, '/rustichella');
  await semRedirectAberto('//exemplo.com/');
  await semRedirectAberto('//exemplo.com/a/');
  await semRedirectAberto('/\\exemplo.com/');
  await semRedirectAberto('/%2Fexemplo.com/');
  /* O next start já junta barras repetidas antes das regras; a Vercel casa as
   * regras pelo routes-manifest. A defesa própria vale lá: a regra de barra
   * final não pode casar caminho que comece com // ou /\. */
  const manifesto = JSON.parse(readFileSync(join(raiz, '.next', 'routes-manifest.json'), 'utf8'));
  const barraFinal = manifesto.redirects.find((r) => r.destination === '/:caminho');
  const re = new RegExp(barraFinal.regex, manifesto.caseSensitive ? '' : 'i');
  for (const c of ['//exemplo.com/', '//exemplo.com/a/', '/\\exemplo.com/']) {
    conferir(`regra de barra final (manifesto) não casa ${JSON.stringify(c)}`, !re.test(c));
  }
  conferir('regra de barra final (manifesto) casa /a-loja/', re.test('/a-loja/'));
  conferir('regra de barra final (manifesto) não casa /menu/', !re.test('/menu/'));

  console.log('\n404');
  const nf = await pedir('/nao-existe');
  conferir('/nao-existe → 404', nf.status === 404, `veio ${nf.status}`);
  conferir('/nao-existe mostra a página do site', nf.corpo.includes('Página não encontrada'));
  /*
   * Desde as páginas próprias (Engine D-157), todo endereço que não é página fixa passa pela rota
   * app/(casa)/[...caminho], e o 404 dela sai como o de /blog/<slug> e /produto/<slug>: status 404,
   * noindex e a página do site (com a moldura) no conteúdo que o navegador desenha, não no HTML do
   * servidor. Por isso as conferências de header abaixo não passam mais por /nao-existe.
   */
  conferir('/nao-existe traz a página 404 do site com a moldura (no conteúdo da página)', nf.corpo.includes('pagina-404') && nf.corpo.includes('pular-para-o-conteudo') && nf.corpo.includes('noindex'));

  console.log('\nCabeçalhos (build de produção)');
  for (const caminho of ['/', '/rustichella', '/menu/']) {
    const r = await pedir(caminho);
    conferir(`${caminho} X-Content-Type-Options: nosniff`, r.headers['x-content-type-options'] === 'nosniff');
    conferir(`${caminho} Referrer-Policy: strict-origin-when-cross-origin`, r.headers['referrer-policy'] === 'strict-origin-when-cross-origin');
    const csp = r.headers['content-security-policy'] || '';
    conferir(
      `${caminho} frame-ancestors (self, painel atual e futuro, laboratório do painel)`,
      ["'self'", 'https://capilano-restaurant-engines.vercel.app', 'https://gestao.capilanocreative.com', 'http://127.0.0.1:3200', 'http://localhost:3299'].every((o) =>
        csp.includes(o),
      ) && csp.startsWith('frame-ancestors'),
      csp,
    );
  }

  /*
   * Estado de 12/11/2026 (demonstração de Encomendas, pedido de Pedro): em
   * src/menu-do-site.ts, Produtos, Eventos, Pedidos (sacola e recibo) e a
   * política estão acesos; o Blog entrou no menu em 19/11/2026 (o bloco da home aparece
   * quando o Engine tem matéria no ar). Blog, Eventos e Produtos respondem ou
   * não conforme o módulo no Engine (provado em testar-catalogo e
   * testar-blog); aqui, os endereços do simulado, que nunca podem abrir, e as
   * páginas que o site acende sozinho. Se um módulo voltar a apagar, estas
   * verificações voltam a esperar 404.
   */
  console.log('\nNada simulado vai a público; sacola, recibo e política acesos');
  /* O produto usa um endereço que o Engine nunca aceita (dois hífens seguidos; ver o Slug em
     packages/contracts/src/products.ts): um nome do simulado pode virar produto real, como o
     Parmigiano Reggiano 24 meses em 11/2026. */
  for (const caminho of [`/produto/${PRODUTO_QUE_NAO_EXISTE}`, '/blog/jamon-de-bellota', '/eventos/nicolini-e-rustichella']) {
    const r = await pedir(caminho);
    conferir(`${caminho} → 404 com a página do site`, r.status === 404 && r.corpo.includes('Página não encontrada'), `veio ${r.status}`);
  }
  for (const caminho of ['/sacola', '/pedido', '/politica-de-privacidade']) await pagina(caminho);
  const pedido = await pedir('/pedido');
  conferir('/pedido Referrer-Policy: no-referrer', pedido.headers['referrer-policy'] === 'no-referrer', pedido.headers['referrer-policy']);
  const sacola = await pedir('/sacola');
  conferir('/sacola noindex', /<meta name="robots" content="noindex/.test(sacola.corpo));

  /*
   * A conta de cliente (Engine D-162, 07/12/2026). Aqui, só o que não depende do
   * Engine: os cabeçalhos das telas (sem referrer, fora dos buscadores e fora de
   * quadros), o repasse no manifesto (só as ações da lista; o cadastro, só com a
   * política nova no ar) e os textos legais fora do ar enquanto
   * `politicaDeContasNoAr` (src/site.ts) for `false`. O resto está em
   * testar-contas.mjs.
   */
  console.log('\nConta de cliente');
  const politicaDeContasNoAr = /export const politicaDeContasNoAr: boolean = true;/.test(readFileSync(join(raiz, 'src', 'site.ts'), 'utf8'));
  const telaDaConta = await pedir('/conta/entrar');
  conferir(
    '/conta/entrar (no ar ou 404, conforme o Engine) sem referrer e fora dos buscadores',
    [200, 404].includes(telaDaConta.status) && telaDaConta.headers['referrer-policy'] === 'no-referrer' && telaDaConta.headers['x-robots-tag'] === 'noindex',
    `${telaDaConta.status} ${telaDaConta.headers['referrer-policy']} ${telaDaConta.headers['x-robots-tag']}`,
  );
  /* As telas da conta não entram em quadro nenhum, nem no do painel: a regra delas vence a comum. */
  for (const caminho of ['/conta', '/conta/entrar', '/conta/criar', '/conta/recuperar', '/conta-api/qualquer']) {
    const r = caminho === '/conta/entrar' ? telaDaConta : await pedir(caminho);
    conferir(`${caminho} frame-ancestors 'none' (uma política só)`, r.headers['content-security-policy'] === "frame-ancestors 'none'", r.headers['content-security-policy']);
  }
  {
    const { rewrites } = JSON.parse(readFileSync(join(raiz, '.next', 'routes-manifest.json'), 'utf8'));
    const repasse = (Array.isArray(rewrites) ? [] : rewrites.beforeFiles).filter((r) => r.source.startsWith('/conta-api'));
    /* Sem a política nova no ar, o cadastro não é repassado: um pedido direto a /conta-api/signup é 404 do site. */
    const doCadastro = ['signup', 'signup-confirm'];
    const acoes = ['config', 'signup', 'signup-confirm', 'code-resend', 'login', 'logout', 'password-forgot', 'password-reset', 'password-change', 'me', 'history', 'intents', 'export', 'delete'].filter(
      (a) => politicaDeContasNoAr || !doCadastro.includes(a),
    );
    const deFora = ['/conta-api', '/conta-api/', '/conta-api/qualquer', '/conta-api/login/extra', '/conta-api/loginx', '/conta-api/admin/login', '/conta/login', ...(politicaDeContasNoAr ? [] : doCadastro.map((a) => `/conta-api/${a}`))];
    conferir('/conta-api/<ação> tem um repasse só, para …/account/<ação> no Engine', repasse.length === 1 && /\/api\/v1\/public\/restaurants\/[^/]+\/account\/:acao$/.test(repasse[0].destination), repasse.map((r) => r.destination).join(' '));
    for (const flags of ['', 'i']) {
      const re = new RegExp(repasse[0]?.regex ?? '$^', flags);
      conferir(
        `[${flags ? 'sem' : 'com'} diferença de caixa] o repasse casa as ${acoes.length} ações da conta e nada fora da lista`,
        acoes.every((a) => re.test(`/conta-api/${a}`)) && deFora.every((c) => !re.test(c)),
        [...acoes.filter((a) => !re.test(`/conta-api/${a}`)), ...deFora.filter((c) => re.test(c))].join(' '),
      );
    }
  }
  const foraDaLista = await pedir('/conta-api/qualquer');
  conferir('/conta-api/qualquer não é repassado: 404 do site, sem guardar', foraDaLista.status === 404 && /no-store/.test(foraDaLista.headers['cache-control'] || ''), `${foraDaLista.status} ${foraDaLista.headers['cache-control']}`);
  if (!politicaDeContasNoAr) {
    for (const acao of ['signup', 'signup-confirm']) {
      const r = await pedir(`/conta-api/${acao}`);
      conferir(`/conta-api/${acao} → 404 do site, sem guardar (o cadastro não é repassado sem a política nova no ar)`, r.status === 404 && /no-store/.test(r.headers['cache-control'] || '') && /<html/i.test(r.corpo), `${r.status} ${r.headers['cache-control']}`);
    }
    for (const caminho of ['/termos-de-uso', '/politica-de-privacidade/rascunho']) {
      const r = await pedir(caminho);
      conferir(`${caminho} → 404 (texto ainda não aprovado: só no laboratório)`, r.status === 404 && !/RASCUNHO/.test(r.corpo), `veio ${r.status}`);
    }
  }

  /*
   * A busca provisória (12/11/2026): /busca filtra no navegador o catálogo de
   * /busca/catalogo.json, guardado por 60 s. Nenhuma página roda função a cada
   * visita: o manifesto do build prova isso sem depender do Engine (com ele fora
   * do ar no build, as páginas nascem 404 e seguem guardadas). Desde que o header
   * lê as categorias do Engine (12/11/2026), toda página com a moldura se refaz a
   * cada 60 s, como /produtos.
   */
  console.log('\nPáginas guardadas (nenhuma roda função por visita)');
  const prerender = JSON.parse(readFileSync(join(raiz, '.next', 'prerender-manifest.json'), 'utf8')).routes;
  for (const [rota, segundos] of [['/produtos', 60], ['/busca/catalogo.json', 60], ['/busca', 60], ['/a-loja', 60], ['/bistro', 60], ['/rustichella', 60], ['/sacola', 60], ['/pedido', 60], ['/conta', 60], ['/conta/entrar', 60], ['/conta/criar', 60], ['/conta/recuperar', 60]]) {
    const r = prerender[rota];
    conferir(`${rota} pronta no build (revalida: ${segundos === false ? 'nunca' : `${segundos} s`})`, Boolean(r) && r.initialRevalidateSeconds === segundos, JSON.stringify(r && r.initialRevalidateSeconds));
  }
  const guardada = (r) => !/private|no-store/.test(r.headers['cache-control'] || '');
  for (const caminho of ['/produtos', '/produtos?busca=queijo', '/busca?q=queijo']) {
    const r = await pedir(caminho);
    conferir(`${caminho} guardada (sem private/no-store)`, guardada(r), `${r.status} ${r.headers['cache-control']}`);
  }
  const busca = await pedir('/busca?q=termo-de-teste-xq7');
  conferir('/busca → 200 noindex, sem o termo no HTML (o filtro é no navegador)', busca.status === 200 && /<meta name="robots" content="noindex, follow"/.test(busca.corpo) && !busca.corpo.includes('termo-de-teste-xq7'), `veio ${busca.status}`);
  const catalogo = await pedir('/busca/catalogo.json');
  let itens = null;
  try {
    itens = JSON.parse(catalogo.corpo).itens;
  } catch {}
  conferir(
    '/busca/catalogo.json → 200 com a lista e o nome da categoria (ou 404 com Produtos desligado)',
    (catalogo.status === 200 && Array.isArray(itens) && itens.every((p) => p.slug && 'categoryName' in p)) || catalogo.status === 404,
    `veio ${catalogo.status}`,
  );

  /*
   * O header 1+ (Pedro, 19/11/2026; src/moldura/Cabecalho.tsx). À direita da
   * linha de baixo, a casa toda (Empório, Bistrô, Eventos, Blog) com a parte
   * atual sublinhada; à esquerda, os departamentos ou a navegação do Bistrô e
   * da landing de evento. Nas páginas com abertura, o header nasce curto, por
   * cima dela. "Visite-nos ↗" (o mapa) no lugar do CEP; a tarja preta desligada.
   */
  const casaEsperada = { '/': '/', '/a-loja': '/', '/bistro': '/bistro', '/rustichella': '/eventos' };
  const daArea = {
    '/bistro': ['#o-bistro', '/menu/', '/menu/#/reserva', '#como-chegar'],
    '/rustichella': ['#o-jantar', '#os-convidados', '#o-menu', '#reserva'],
  };
  const hrefDe = (tag) => (tag.match(/href="([^"]*)"/) || [])[1];
  /* O Blog só entra no menu com ele ligado no Engine (src/moldura/Moldura.tsx); desligado, /blog é 404 (testar-blog). */
  const comBlog = (await pedir('/blog')).status === 200;
  const casaDoSite = comBlog ? '/,/bistro,/eventos,/blog' : '/,/bistro,/eventos';
  /* A conta só vira link no header com o recurso Clientes ligado no Engine (src/moldura/Moldura.tsx); desligado, /conta… é 404 (testar-contas). */
  const comConta = (await pedir('/conta/entrar')).status === 200;
  for (const caminho of ['/', '/a-loja', '/bistro', '/rustichella']) {
    const r = await pedir(caminho);
    const links = [...r.corpo.matchAll(/href="(\/[^"#?]*)/g)].map((m) => m[1]);
    const header = (r.corpo.match(/<header\b[\s\S]*?<\/header>/) || [''])[0];
    const casaNaLinha = [...header.matchAll(/<a\b[^>]*class="cabecalho__casa[^"]*"[^>]*>/g)].map((m) => m[0]);
    const sublinhada = casaNaLinha.filter((a) => a.includes('aria-current="page"')).map(hrefDe);
    conferir(
      `${caminho} com a casa no header (Empório, Bistrô, Eventos${comBlog ? ', Blog' : ''}) e ${casaEsperada[caminho]} sublinhado`,
      casaNaLinha.map(hrefDe).join() === casaDoSite && sublinhada.join() === casaEsperada[caminho],
      `casa: ${casaNaLinha.map(hrefDe).join(' ')}; sublinhado: ${sublinhada.join(' ') || 'nenhum'}`,
    );
    const comAbertura = ['/', '/bistro', '/rustichella'].includes(caminho);
    conferir(
      `${caminho} ${comAbertura ? 'com o header curto sobre a abertura (lupa e a casa no topo)' : 'com o header completo desde o início'}`,
      comAbertura
        ? /<header\b[^>]*class="cabecalho cabecalho--abertura is-topo"/.test(r.corpo) && header.includes('cabecalho__lupa') && header.includes('cabecalho__casa-topo')
        : /<header\b[^>]*class="cabecalho"/.test(r.corpo) && !header.includes('cabecalho__lupa'),
      (header.match(/<header\b[^>]*>/) || [''])[0],
    );
    const daAreaNaLinha = [...header.matchAll(/<a\b[^>]*class="cabecalho__da-area"[^>]*>/g)].map((m) => hrefDe(m[0]));
    conferir(
      `${caminho} com ${daArea[caminho] ? 'a navegação da área no lugar dos departamentos' : 'os departamentos à esquerda (sem navegação de área)'}`,
      daArea[caminho] ? daAreaNaLinha.join() === daArea[caminho].join() && !header.includes('cabecalho__departamentos') : daAreaNaLinha.length === 0,
      daAreaNaLinha.join(' ') || 'nenhuma',
    );
    if (caminho === '/rustichella') conferir('/rustichella com a âncora #os-convidados', r.corpo.includes('id="os-convidados"'));
    conferir(`${caminho} com a sacola no header`, header.includes('cabecalho__sacola'));
    const visite = (header.match(/<a\b[^>]*class="cabecalho__cep cabecalho__visite"[^>]*>/) || [''])[0];
    conferir(
      `${caminho} com "Visite-nos" (o mapa, em outra aba) no lugar do CEP, e sem a tarja`,
      visite.includes('href="https://maps.app.goo.gl/') && visite.includes('target="_blank"') && !/Informe seu CEP|faixa-de-anuncio/.test(r.corpo),
      visite,
    );
    /*
     * Decisão de Pedro (12/11/2026): conta e curtidos ficam à vista, mas
     * travados. Todos desativados, nenhum leva a página que não existe, nada
     * de formulário; as peças de fora do header seguem apagadas. Com a conta
     * de cliente ligada no Engine (07/12/2026), a conta destrava e vira link
     * para /conta/entrar; curtidos segue travado.
     */
    const travadas = [...r.corpo.matchAll(/<button\b[^>]*class="(cabecalho__icone|cabecalho__travado)"[^>]*>/g)];
    const soltas = travadas.filter((m) => !m[0].includes('aria-disabled="true"')).map((m) => m[1]);
    /* Busca e Departamentos destravados (12/11/2026; a busca é provisória): form GET para /busca e botão que abre as categorias. */
    const formBusca = r.corpo.match(/<form\b[^>]*role="search"[^>]*>/g) ?? [];
    conferir(
      `${caminho} com ${comConta ? 'a conta ligada (link para /conta/entrar) e curtidos travado' : 'conta e curtidos travados'}; busca (GET /busca) e Departamentos ativos`,
      travadas.length === (comConta ? 2 : 4) && links.includes('/conta/entrar') === comConta && soltas.length === 0 && formBusca.length === 1 && formBusca[0].includes('action="/busca"') &&
        (!header.includes('lista-de-departamentos') || /<button\b[^>]*class="cabecalho__departamentos"[^>]*aria-expanded="false"/.test(r.corpo)),
      `${travadas.length} botões, soltos: ${soltas.join(' ') || 'nenhum'}, busca: ${formBusca.join(' ')}`,
    );
    const semPagina = links.filter((l) => /^\/(buscar|conta|minha-conta|curtidos|favoritos|departamentos|cep|checkout|entrar)(\/|$)/.test(l) && !(comConta && l === '/conta/entrar'));
    conferir(`${caminho} sem link para página que não existe`, semPagina.length === 0 && !/<form\b(?![^>]*role="search")/.test(r.corpo), semPagina.join(' '));
    conferir(`${caminho} sem newsletter, selos de pagamento nem promessa de entrega`, !/newsletter|rodape__pagamentos|Entrega grátis/.test(r.corpo));
    conferir(`${caminho} sem o laboratório`, !/laboratorio|dados simulados/i.test(r.corpo));
    conferir(
      `${caminho} com ${comBlog ? 'Blog, ' : ''}Eventos, Bistrô e a loja física nos links${comBlog ? '' : ' (Blog desligado: sem link para /blog)'}`,
      links.includes('/blog') === comBlog && links.includes('/eventos') && links.includes('/bistro') && links.includes('/a-loja'),
    );
  }
  /*
   * As categorias do header vêm do Engine (12/11/2026, pedido de Pedro): as mesmas de /produtos e na mesma ordem
   * (as do painel com produto no ar); a linha mostra as 5 primeiras; nenhuma leva a 404. Desde 19/11/2026, Departamentos
   * e o mouse sobre cada uma abrem o menu suspenso do protótipo (só no navegador); a lista inteira, na ordem, está na
   * grade de departamentos da home. Sem categoria no ar (ou com o Engine fora no build) o header fica sem elas e sem Departamentos.
   */
  console.log('\nCategorias do header, do Engine');
  const hrefsDe = (html) => [...html.matchAll(/href="(\/produtos\/[^"#?]+)"/g)].map((m) => m[1]);
  const diretorio = ((await pedir('/produtos')).corpo.match(/<section class="diretorio[\s\S]*?<\/section>/) || [''])[0];
  const doEngine = [...new Set(hrefsDe(diretorio))];
  /* O Bistrô e a Rustichella trocam os departamentos pela navegação delas (conferido acima). */
  for (const caminho of ['/', '/a-loja', '/produtos']) {
    const header = ((await pedir(caminho)).corpo.match(/<header\b[\s\S]*?<\/header>/) || [''])[0];
    const naLinha = [...header.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]).filter((a) => /class="cabecalho__categoria\b/.test(a)).flatMap(hrefsDe);
    conferir(
      `${caminho}: header com as categorias de /produtos (${doEngine.length}), a linha com as ${Math.min(doEngine.length, 5)} primeiras, em ordem, e o menu suspenso fechado`,
      naLinha.join() === doEngine.slice(0, 5).join() && header.includes('cabecalho__departamentos') === doEngine.length > 0 && !header.includes('id="menu-suspenso"'),
      `linha: ${naLinha.join(' ') || 'nenhuma'}; /produtos: ${doEngine.join(' ') || 'nenhuma'}`,
    );
  }
  for (const href of doEngine) {
    const r = await pedir(href);
    conferir(`${href} (categoria do header) → 200`, r.status === 200, `veio ${r.status}`);
  }
  /* O destaque de produtos e o bloco do Blog da home dependem do que o Engine tem no ar (testar-catalogo e testar-blog). */
  const homeNova = await pedir('/');
  /* A home no desenho do protótipo (19/11/2026): a grade de departamentos (os do Engine, na ordem; sem eles, os balcões sem link) e "A loja" no fim. */
  const grade = ((homeNova.corpo.match(/<section class="home-departamentos"[\s\S]*?<\/section>/) || [''])[0]);
  conferir(
    `/ com a grade de departamentos (${doEngine.length || 'balcões'}) e "A loja" no fim, sem a faixa dos balcões`,
    (doEngine.length ? [...new Set(hrefsDe(grade))].join() === doEngine.join() : grade.includes('departamento-cartao')) &&
      /<section id="a-casa" class="home-loja"/.test(homeNova.corpo) && !homeNova.corpo.includes('section--balcoes'),
    `grade: ${[...new Set(hrefsDe(grade))].join(' ') || 'sem links'}`,
  );
  /* O bloco da tábua de frios, o mesmo do e-commerce, confirmado por Pedro em 12/11/2026 (conteudoAConfirmar em src/menu-do-site.ts). */
  conferir('/ com o bloco da tábua de frios e o WhatsApp da casa', /id="tabua-de-frios"/.test(homeNova.corpo) && homeNova.corpo.includes('https://wa.me/5554999592314?text='));

  /* O simulado não pode estar no pacote: nem no JavaScript do navegador nem no do servidor. */
  const marcas = ['dados-simulados-do-laboratorio-nicolini', '5a1a0000-0000-4000-8000', 'Cinco Jotas', 'Caseificio Bertinelli', 'nicolini:laboratorio:'];
  const achados = [];
  const varrer = (dir) => {
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      const caminho = join(dir, item.name);
      if (item.isDirectory()) varrer(caminho);
      else if (/\.(js|html|json|rsc|body|txt|map)$/.test(item.name)) {
        const texto = readFileSync(caminho, 'utf8');
        for (const m of marcas) if (texto.includes(m)) achados.push(`${caminho.replace(raiz, '')} (${m})`);
      }
    }
  };
  varrer(join(raiz, '.next', 'static'));
  varrer(join(raiz, '.next', 'server'));
  conferir('build de produção sem dado simulado nem laboratório (.next/static e .next/server)', achados.length === 0, achados.slice(0, 5).join(', '));

  console.log('\nrobots.txt e sitemap.xml');
  const robots = await pedir('/robots.txt');
  conferir('robots.txt → 200', robots.status === 200);
  conferir('robots.txt nunca bloqueia a leitura', /Allow: \//.test(robots.corpo) && !/Disallow:\s*\/\s*$/m.test(robots.corpo), robots.corpo);
  conferir('robots.txt aponta o sitemap (indexável)', /Sitemap: https?:\/\/[^\s]+\/sitemap\.xml/.test(robots.corpo));
  const sitemap = await pedir('/sitemap.xml');
  const locs = [...sitemap.corpo.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  conferir('sitemap.xml → 200 com as quatro páginas fixas', sitemap.status === 200 && ['/', '/a-loja', '/bistro', '/rustichella'].every((p) => locs.includes(p)), locs.join(' '));
  /* Blog, Eventos e Produtos entram conforme o Engine; as páginas que o site trava e o simulado, nunca. */
  const proibidasNoSitemap = locs.filter((p) => /^\/(sacola|pedido|politica-de-privacidade|conta|termos-de-uso)(\/|$)|jamon-de-bellota/.test(p));
  conferir('sitemap.xml sem página travada nem simulada', proibidasNoSitemap.length === 0, locs.join(' '));
} catch (erro) {
  falhas++;
  console.error(erro);
} finally {
  servidor.kill('SIGTERM');
}

console.log(`\n${total - falhas}/${total} verificações passaram${falhas ? `, ${falhas} falharam` : ''}.`);
process.exit(falhas ? 1 : 0);
