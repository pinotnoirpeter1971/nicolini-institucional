#!/usr/bin/env node
/*
 * Teste da conta de cliente (Engine D-162) no site. Node puro; usa o Engine de
 * mentira (scripts/engine-de-mentira.mjs) e um build de produção numa pasta
 * própria (.next-teste-contas). Nenhuma chamada sai da máquina.
 *
 *   1. A lógica pura: as frases de recusa, a leitura do cookie de aviso e a
 *      marca do código (que não guarda dado de ninguém).
 *   2. O ajudante do /menu (public/menu/js/reservations-adapter.js), rodado
 *      fora do navegador: sem o cookie de aviso, nenhuma chamada; com ele, as
 *      chamadas certas; falha e demora nunca seguram a reserva.
 *   3. Build SEM o Engine no ar, servido com a conta DESLIGADA (404 do Engine,
 *      como a casa `nicolini` hoje): /conta… responde 404, o ícone do header
 *      fica travado, os rascunhos legais não existem. Depois a conta é ligada
 *      no Engine, sem novo build, e as telas nascem sozinhas na revalidação.
 *      Com ela ligada: o repasse /conta-api (corpo, cabeçalhos, cookies e
 *      status vão e voltam; só as ações da lista passam), os cabeçalhos das
 *      telas, o sitemap e o que o visitante sem conta NÃO baixa.
 *
 *   npm run test:contas       (leva ~3 min: espera a revalidação de 60 s)
 */
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { register } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
import { criarEngineDeMentira } from './engine-de-mentira.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
/* O Next acrescenta a pasta do build ao tsconfig.json; o teste devolve o arquivo como estava. */
const tsconfig = readFileSync(join(raiz, 'tsconfig.json'), 'utf8');
const DIST = '.next-teste-contas';
const CASA = 'casa-de-teste';
const nextBin = join(raiz, 'node_modules', '.bin', 'next');
/* A chave de Pedro (src/site.ts). O teste acompanha o valor: com `false`, cadastro "em breve" e rascunhos fora do ar. */
const politicaNoAr = /export const politicaDeContasNoAr: boolean = true;/.test(readFileSync(join(raiz, 'src', 'site.ts'), 'utf8'));
const ACOES = ['config', 'signup', 'signup-confirm', 'code-resend', 'login', 'logout', 'password-forgot', 'password-reset', 'password-change', 'me', 'history', 'intents', 'export', 'delete'];

const portaLivre = () =>
  new Promise((ok, falha) => {
    const s = createServer();
    s.once('error', falha);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

let falhas = 0;
let total = 0;
function conferir(nome, condicao, detalhe = '') {
  total++;
  if (condicao) console.log(`  ok    ${nome}`);
  else {
    falhas++;
    console.log(`  FALHA ${nome}${detalhe === '' ? '' : `  (${String(detalhe).slice(0, 300)})`}`);
  }
}

/* Pedido cru, sem seguir redirect. `corpo` (texto) vai como está. */
function pedirEm(porta, caminho, { metodo = 'GET', headers = {}, corpo } = {}) {
  return new Promise((ok, falha) => {
    const req = request(
      { host: '127.0.0.1', port: porta, path: caminho, method: metodo, headers: { 'accept-encoding': 'identity', ...(corpo === undefined ? {} : { 'content-length': Buffer.byteLength(corpo) }), ...headers } },
      (res) => {
        let texto = '';
        res.setEncoding('utf8');
        res.on('data', (d) => (texto += d));
        res.on('end', () => ok({ status: res.statusCode, headers: res.headers, corpo: texto }));
      },
    );
    req.on('error', falha);
    req.setTimeout(30000, () => req.destroy(new Error(`tempo esgotado em ${caminho}`)));
    req.end(corpo);
  });
}

function executarUmaVez(args, env) {
  return new Promise((ok) => {
    const p = spawn(nextBin, args, { cwd: raiz, env: { ...process.env, NEXT_DIST_DIR: DIST, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let saida = '';
    p.stdout.on('data', (d) => (saida += d));
    p.stderr.on('data', (d) => (saida += d));
    p.on('close', (codigo) => ok({ codigo, saida }));
  });
}

/* Rodando sob um agente de código, o Next 16 para um build em dois com um lembrete de atualização e pede
 * para repetir o mesmo comando (o build seguinte passa). Só nesse caso o teste repete, uma vez. */
async function executar(args, env) {
  const r = await executarUmaVez(args, env);
  if (r.codigo !== 0 && r.saida.includes('Retry the same command to continue')) return executarUmaVez(args, env);
  return r;
}

async function subir(env) {
  const porta = await portaLivre();
  const p = spawn(nextBin, ['start', '--hostname', '127.0.0.1', '--port', String(porta)], {
    cwd: raiz,
    env: { ...process.env, NEXT_DIST_DIR: DIST, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let saida = '';
  p.stdout.on('data', (d) => (saida += d));
  p.stderr.on('data', (d) => (saida += d));
  for (let i = 0; i < 100; i++) {
    try {
      await pedirEm(porta, '/robots.txt');
      return { porta, parar: () => p.kill('SIGTERM'), pedir: (c, o) => pedirEm(porta, c, o) };
    } catch {
      await dormir(200);
    }
  }
  p.kill('SIGTERM');
  throw new Error(`next start não respondeu:\n${saida}`);
}

const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
const links = (html) => [...html.matchAll(/href="(\/[^"#?]*)/g)].map((m) => m[1]);
const cabecalho = (html) => (html.match(/<header\b[\s\S]*?<\/header>/) || [''])[0];
const travadas = (html) => [...html.matchAll(/<button\b[^>]*class="(cabecalho__icone|cabecalho__travado)"[^>]*>/g)];

/* ── 1. A lógica pura ───────────────────────────────────────────────────── */
async function fase1() {
  console.log('1. A lógica pura (frases de recusa, cookie de aviso, marca do código)');
  /* Importa o TypeScript direto (o Node tira os tipos); um gancho mínimo completa o `.ts` dos imports sem extensão. */
  register(
    'data:text/javascript,' +
      encodeURIComponent(`export async function resolve(spec, ctx, next) {
        try { return await next(spec, ctx); } catch (e) {
          if (spec.startsWith('.') && !/\\.[a-z]+$/.test(spec)) return next(spec + '.ts', ctx);
          throw e;
        }
      }`),
  );
  const carregar = (caminho) => import(pathToFileURL(join(raiz, caminho)).href);
  const { RestaurantsAccountError, accountHintCookie, accountMaybeSignedIn } = await carregar('src/engine/sdk-0.10.0/account.js');
  const { recusaDe, quantoFalta, emailValido } = await carregar('src/conta/mensagens.ts');

  const erro = (status, code, reason, espera = null, mensagem = 'Frase do Engine.') => new RestaurantsAccountError(mensagem, status, code, reason, espera);
  const comMotivo = recusaDe(erro(403, 'FORBIDDEN', 'invalid_credentials', null, 'E-mail ou senha incorretos.'));
  conferir('recusa com motivo: vale a frase do Engine', comMotivo.texto === 'E-mail ou senha incorretos.' && comMotivo.motivo === 'invalid_credentials');
  const limite = recusaDe(erro(429, 'LIMIT', null, 600));
  conferir('429 sem motivo: "aguarde" com o tempo do Retry-After', /Aguarde 10 minutos/.test(limite.texto) && limite.espera === 600, limite.texto);
  conferir('429 sem motivo nem tempo: "aguarde um pouco"', /Aguarde um pouco/.test(recusaDe(erro(429, 'LIMIT', null)).texto));
  conferir('400 sem motivo: campo inválido', /campo/.test(recusaDe(erro(400, 'VALIDATION', null)).texto));
  conferir('401: pede para entrar (motivo session)', recusaDe(erro(401, 'UNAUTHENTICATED', null)).motivo === 'session');
  const fora = recusaDe(erro(503, 'TEMPORARY', null));
  conferir('503 e falha de rede: "tente de novo", sem a frase técnica', /Tente de novo/.test(fora.texto) && fora.texto === recusaDe(new TypeError('fetch failed')).texto && !/Frase do Engine/.test(fora.texto));
  conferir('quantoFalta: segundos e minutos', quantoFalta(1) === '1 segundo' && quantoFalta(45) === '45 segundos' && quantoFalta(61) === '2 minutos');
  conferir('emailValido', emailValido(' nome@exemplo.com ') && !emailValido('nome@exemplo') && !emailValido('nome exemplo@x.com') && !emailValido(`${'a'.repeat(250)}@x.com`));

  const aviso = accountHintCookie('nicolini');
  conferir('cookie de aviso: conta-<casa>', aviso === 'conta-nicolini');
  conferir(
    'cookie de aviso: só vale "1", da própria casa',
    accountMaybeSignedIn('nicolini', 'a=b; conta-nicolini=1') &&
      !accountMaybeSignedIn('nicolini', '') &&
      !accountMaybeSignedIn('nicolini', 'conta-nicolini=') &&
      !accountMaybeSignedIn('nicolini', 'conta-nicolini=0') &&
      !accountMaybeSignedIn('nicolini', 'conta-outra=1; xconta-nicolini=1') &&
      !accountMaybeSignedIn('nicolini', 'conta-nicolini-s=1'),
  );

  /* A marca do código: sessionStorage de mentira, para ver o que o navegador guardaria. */
  const guardado = new Map();
  globalThis.sessionStorage = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, String(v)), removeItem: (k) => guardado.delete(k) };
  const { lembrarCodigo, codigoEmCurso, esquecerCodigo } = await carregar('src/conta/codigo-em-curso.ts');
  lembrarCodigo('criar');
  const marca = JSON.parse([...guardado.values()][0]);
  conferir('marca do código: só o fluxo e dois horários (sem e-mail, senha, código ou token)', guardado.size === 1 && Object.keys(marca).sort().join() === 'ate,enviadoEm,fluxo', Object.keys(marca).join());
  conferir('marca do código: vale 15 minutos, só para o fluxo dela', marca.ate - marca.enviadoEm === 15 * 60 * 1000 && Boolean(codigoEmCurso('criar')) && codigoEmCurso('recuperar') === null);
  const validade = marca.ate;
  lembrarCodigo('criar', true);
  conferir('marca do código: reenviar não estica a validade', codigoEmCurso('criar').ate === validade);
  guardado.set([...guardado.keys()][0], JSON.stringify({ fluxo: 'criar', enviadoEm: 1, ate: Date.now() - 1 }));
  conferir('marca do código: vencida não vale', codigoEmCurso('criar') === null);
  esquecerCodigo();
  conferir('marca do código: esquecer apaga', guardado.size === 0);
}

/* ── 2. O ajudante do /menu ─────────────────────────────────────────────── */
function adaptadorDoMenu({ cookie = '', fetch, config = {} }) {
  const codigo = readFileSync(join(raiz, 'public', 'menu', 'js', 'reservations-adapter.js'), 'utf8');
  const janela = {
    CAPILANO_ENGINE: { apiBaseUrl: 'http://engine.invalid', reservationApiBaseUrl: 'http://engine.invalid', restaurantKey: 'nicolini', ...config },
    crypto: globalThis.crypto,
    btoa,
    setTimeout,
    clearTimeout,
  };
  vm.runInContext(codigo, vm.createContext({ window: janela, document: { cookie }, fetch, AbortController, console }));
  return janela.BISTRO_RESERVATIONS;
}

async function fase2() {
  console.log('\n2. O ajudante do /menu (reserva): sem o cookie de aviso, nenhuma chamada');
  const chamadas = [];
  const responder = (resposta) => (url, init) => {
    chamadas.push({ url, init });
    return typeof resposta === 'function' ? resposta(url, init) : Promise.resolve(resposta);
  };
  const conta = { name: 'Pessoa de Teste', email: 'pessoa@exemplo.test', phone: '54999990000' };
  const ok = (data) => ({ ok: true, status: 200, json: async () => ({ data }) });

  for (const [rotulo, cookie] of [['sem cookie', ''], ['cookie de outra casa', 'conta-outra=1'], ['cookie sem o valor 1', 'conta-nicolini=0'], ['só o cookie da sessão', 'conta-nicolini-s=abc']]) {
    chamadas.length = 0;
    const r = adaptadorDoMenu({ cookie, fetch: responder(ok({ account: conta })) }).account;
    const perfil = await r.profile();
    const aviso = await r.announce('token-de-teste');
    conferir(`${rotulo}: não lê a conta nem avisa, e não chama a rede`, r.maybeSignedIn() === false && perfil === null && aviso === false && chamadas.length === 0, `${chamadas.length} chamadas`);
  }

  chamadas.length = 0;
  const logado = adaptadorDoMenu({ cookie: 'outro=1; conta-nicolini=1', fetch: responder((url) => Promise.resolve(ok(url.endsWith('/me') ? { account: conta } : {}))) });
  const perfil = await logado.account.profile();
  const leitura = chamadas[0];
  conferir(
    'com o cookie: lê GET /conta-api/me no próprio domínio, com X-Conta e o cookie da sessão (same-origin), sem guardar',
    perfil?.name === conta.name && perfil?.phone === conta.phone && chamadas.length === 1 && leitura.url === '/conta-api/me' && leitura.init.method === 'GET' &&
      leitura.init.headers['X-Conta'] === '1' && leitura.init.credentials === 'same-origin' && leitura.init.cache === 'no-store' && leitura.init.body === undefined,
    JSON.stringify(leitura),
  );
  const aceito = await logado.account.announce('token-de-teste');
  const aviso = chamadas[1];
  conferir(
    'com o cookie: avisa POST /conta-api/intents com { kind: "reservation", token }',
    aceito === true && chamadas.length === 2 && aviso.url === '/conta-api/intents' && aviso.init.method === 'POST' && aviso.init.headers['X-Conta'] === '1' &&
      aviso.init.headers['Content-Type'] === 'application/json' && aviso.init.credentials === 'same-origin' && aviso.init.body === JSON.stringify({ kind: 'reservation', token: 'token-de-teste' }),
    JSON.stringify(aviso),
  );

  const falhas401 = adaptadorDoMenu({ cookie: 'conta-nicolini=1', fetch: responder({ ok: false, status: 401, json: async () => ({ error: { reason: 'session' } }) }) }).account;
  conferir('sessão vencida (401): vale como sem conta, sem lançar', (await falhas401.profile()) === null && (await falhas401.announce('t')) === false);
  const semRede = adaptadorDoMenu({ cookie: 'conta-nicolini=1', fetch: responder(() => Promise.reject(new TypeError('fetch failed'))) }).account;
  conferir('rede fora: vale como sem conta, sem lançar', (await semRede.profile()) === null && (await semRede.announce('t')) === false);
  const quebrado = adaptadorDoMenu({ cookie: 'conta-nicolini=1', fetch: () => { throw new Error('fetch indisponível'); } }).account;
  conferir('fetch que lança na hora: vale como sem conta, sem lançar', (await quebrado.profile()) === null && (await quebrado.announce('t')) === false);
  const invalido = adaptadorDoMenu({ cookie: 'conta-nicolini=1', fetch: responder({ ok: true, status: 200, json: async () => { throw new SyntaxError('não é JSON'); } }) }).account;
  conferir('resposta que não é JSON: vale como sem conta, sem lançar', (await invalido.profile()) === null && (await invalido.announce('t')) === false);

  /* O Engine não responde: a espera é curta e a reserva segue. */
  const lento = adaptadorDoMenu({
    cookie: 'conta-nicolini=1',
    fetch: (url, init) => new Promise((_, recusar) => init.signal.addEventListener('abort', () => recusar(new DOMException('abortado', 'AbortError')))),
  }).account;
  const inicio = Date.now();
  const demorado = await lento.announce('t');
  const levou = Date.now() - inicio;
  conferir(`Engine que não responde: o aviso desiste sozinho em ~2,5 s (${levou} ms) e a reserva segue`, demorado === false && levou >= 2000 && levou < 4000, levou);

  conferir('aviso de guarda de dados da reserva: desligado sem a chave, ligado com ela', adaptadorDoMenu({ fetch: responder(ok({})) }).customerRecordNotice === false && adaptadorDoMenu({ fetch: responder(ok({})), config: { customerRecordNotice: true } }).customerRecordNotice === true);
  const noAr = /customerRecordNotice:\s*true/.test(readFileSync(join(raiz, 'public', 'menu', 'js', 'engine-config.js'), 'utf8'));
  conferir(`o /menu no ar e src/site.ts dizem o mesmo sobre a política nova (${politicaNoAr ? 'ligada' : 'desligada'})`, noAr === politicaNoAr);
  /* A reserva em si não muda: o app avisa a conta e só então cria, com o mesmo corpo de antes. */
  const app = readFileSync(join(raiz, 'public', 'menu', 'js', 'app.js'), 'utf8');
  conferir('o /menu avisa a conta antes de criar a reserva, com o corpo de sempre', /RESERVAS\.account\.announce\(rs\.manageToken\)\.then\(function \(\) \{\s*return RESERVAS\.create\(pedido\);/.test(app));
}

/* ── 3. Build de produção: desligada, ligada sem novo build, o repasse ──── */
async function fase3() {
  console.log('\n3. Build sem o Engine no ar; conta desligada; depois ligada, sem novo build');
  const portaDoEngine = await portaLivre();
  const env = { NEXT_PUBLIC_ENGINE_URL: `http://127.0.0.1:${portaDoEngine}`, NEXT_PUBLIC_ENGINE_CASA: CASA };
  const build = await executar(['build'], env);
  conferir('o build passa com o Engine fora do ar', build.codigo === 0, build.saida.split('\n').slice(-15).join('\n'));
  if (build.codigo !== 0) return;
  const TELAS = ['/conta', '/conta/entrar', '/conta/criar', '/conta/recuperar'];
  const prerender = JSON.parse(readFileSync(join(raiz, DIST, 'prerender-manifest.json'), 'utf8')).routes;
  for (const rota of TELAS) {
    const linha = build.saida.split('\n').find((l) => l.includes(` ${rota} `) || l.trimEnd().endsWith(` ${rota}`));
    conferir(`${rota} é guardada, revalida em 60 s (nenhuma função por visita)`, Boolean(linha) && /[○●]/.test(linha) && prerender[rota]?.initialRevalidateSeconds === 60, `${linha ?? 'rota ausente'} · ${JSON.stringify(prerender[rota]?.initialRevalidateSeconds)}`);
  }

  /* O manifesto de rotas: só as ações da lista são repassadas, nas duas formas de casar (a Vercel não diferencia maiúsculas). */
  const manifesto = JSON.parse(readFileSync(join(raiz, DIST, 'routes-manifest.json'), 'utf8'));
  const antes = Array.isArray(manifesto.rewrites) ? [] : manifesto.rewrites.beforeFiles;
  const repasse = antes.filter((r) => r.source.startsWith('/conta-api'));
  conferir('um repasse só para a conta, antes dos arquivos, para a casa certa no Engine', repasse.length === 1 && repasse[0].destination === `http://127.0.0.1:${portaDoEngine}/api/v1/public/restaurants/${CASA}/account/:acao`, repasse.map((r) => r.destination).join(' '));
  for (const flags of ['', 'i']) {
    const re = new RegExp(repasse[0]?.regex ?? '$^', flags);
    const rotulo = flags ? 'sem diferença de caixa' : 'com diferença de caixa';
    conferir(`[${rotulo}] as ${ACOES.length} ações da conta casam com o repasse`, ACOES.every((a) => re.test(`/conta-api/${a}`)), ACOES.filter((a) => !re.test(`/conta-api/${a}`)).join(' '));
    const deFora = ['/conta-api', '/conta-api/', '/conta-api/qualquer', '/conta-api/login/extra', '/conta-api/me/../config', '/conta-api/loginx', '/conta-api/xlogin', '/conta/login', '/conta-api/..%2Fadmin', '/conta-api/admin/login'];
    conferir(`[${rotulo}] nada fora da lista casa com o repasse`, deFora.every((c) => !re.test(c)), deFora.filter((c) => re.test(c)).join(' '));
  }

  const engine = criarEngineDeMentira({ modo: 'off', conta: 'off' });
  await new Promise((ok) => engine.servidor.listen(portaDoEngine, '127.0.0.1', ok));
  const site = await subir(env);
  const daConta = (acao) => engine.chamadasDaConta.filter((c) => c.acao === acao);
  try {
    console.log('\n  Conta desligada no Engine (a casa sem o recurso Clientes)');
    for (const rota of TELAS) {
      const r = await site.pedir(rota);
      conferir(`${rota} → 404 com a página do site, sem referrer e fora dos buscadores`, r.status === 404 && r.corpo.includes('Página não encontrada') && r.headers['referrer-policy'] === 'no-referrer' && r.headers['x-robots-tag'] === 'noindex', `${r.status} ${r.headers['referrer-policy']} ${r.headers['x-robots-tag']}`);
    }
    const loja = await site.pedir('/a-loja');
    const soltas = travadas(loja.corpo).filter((m) => !m[0].includes('aria-disabled="true"'));
    conferir('header: conta e curtidos travados, nenhum link para /conta', travadas(loja.corpo).length === 4 && soltas.length === 0 && !links(loja.corpo).some((l) => /^\/conta(\/|$)/.test(l)), `${travadas(loja.corpo).length} travados`);
    conferir('/a-loja segue com o cabeçalho comum de referrer (a regra da conta não vaza)', loja.headers['referrer-policy'] === 'strict-origin-when-cross-origin');
    for (let i = 0; i < 5; i++) await site.pedir(`/conta/entrar?x=${i}`);
    for (const c of ['/', '/bistro', '/sacola', '/produtos']) await site.pedir(c);
    conferir('o servidor do site só lê a configuração da conta, e guarda a resposta (o 404 também)', engine.chamadasDaConta.every((c) => c.acao === 'config' && c.metodo === 'GET' && c.casa === CASA) && daConta('config').length <= 2, `${engine.chamadasDaConta.map((c) => c.acao).join(' ') || 'nenhuma'}`);

    /* Liga a conta no Engine. Nenhum build novo: as telas guardadas se regeneram sozinhas (60 s da leitura + 60 s da página). */
    engine.estado.conta = 'on';
    const inicio = Date.now();
    let entrar = { status: 0 };
    while (Date.now() - inicio < 170000) {
      entrar = await site.pedir('/conta/entrar');
      if (entrar.status === 200) break;
      await dormir(5000);
    }
    console.log('\n  Conta ligada no Engine');
    conferir(`/conta/entrar aparece sozinha na revalidação (${Math.round((Date.now() - inicio) / 1000)} s, sem novo build)`, entrar.status === 200, entrar.status);
    if (entrar.status !== 200) return;
    const paginas = {};
    for (const rota of TELAS) {
      let r = await site.pedir(rota);
      for (let i = 0; i < 30 && r.status !== 200; i++) {
        await dormir(5000);
        r = await site.pedir(rota);
      }
      paginas[rota] = r;
      conferir(
        `${rota} → 200, guardada, sem referrer e fora dos buscadores (cabeçalho e meta)`,
        r.status === 200 && !/private|no-store/.test(r.headers['cache-control'] || '') && r.headers['referrer-policy'] === 'no-referrer' && r.headers['x-robots-tag'] === 'noindex' && /<meta name="robots" content="noindex/.test(r.corpo),
        `${r.status} ${r.headers['cache-control']} ${r.headers['referrer-policy']} ${r.headers['x-robots-tag']}`,
      );
    }
    const formDe = (html) => (html.match(/<form\b(?![^>]*role="search")[\s\S]*?<\/form>/) || [''])[0];
    const e = formDe(paginas['/conta/entrar'].corpo);
    conferir(
      '/conta/entrar: formulário de verdade (POST), e-mail e senha com o autocomplete certo, "Mostrar" a senha',
      /<form\b[^>]*method="post"/i.test(e) && /type="email"[^>]*autoComplete="email"|autoComplete="email"[^>]*type="email"/i.test(e) && /autoComplete="current-password"/i.test(e) && /type="password"/.test(e) && e.includes('campo__olho') && /type="submit"/.test(e),
      e.slice(0, 200),
    );
    conferir('/conta/entrar: a recusa sai numa caixa role="alert" que já está na página', /role="alert"/.test(e));
    const c = paginas['/conta/criar'].corpo;
    if (politicaNoAr) {
      conferir('/conta/criar: formulário com nome, e-mail, senha nova e "novidades" DESMARCADO', /autoComplete="name"/i.test(c) && /autoComplete="new-password"/i.test(c) && /<input[^>]*type="checkbox"[^>]*name="novidades"/.test(c) && !/<input[^>]*name="novidades"[^>]*checked/.test(c));
      conferir('/conta/criar: o aceite aponta para os termos e a política', links(c).includes('/termos-de-uso') && links(c).includes('/politica-de-privacidade'));
    } else {
      conferir('/conta/criar: "em breve", sem formulário (a política nova ainda não está no ar)', c.includes('Em breve') && formDe(c) === '' && !/autoComplete="new-password"/i.test(c) && !links(c).includes('/termos-de-uso'));
      conferir('/conta/entrar: sem oferta de cadastro', !links(paginas['/conta/entrar'].corpo).includes('/conta/criar') && paginas['/conta/entrar'].corpo.includes('Em breve'));
    }
    const rec = formDe(paginas['/conta/recuperar'].corpo);
    conferir('/conta/recuperar: formulário com o e-mail', /<form\b[^>]*method="post"/i.test(rec) && /autoComplete="email"/i.test(rec));
    conferir('telas sem o desafio contra robô quando o Engine não manda a chave (nenhum script de terceiros)', TELAS.every((t) => !/challenges\.cloudflare\.com|turnstile/i.test(paginas[t].corpo)));
    conferir('/conta: a página guardada não leva dado de ninguém (só "abrindo")', paginas['/conta'].corpo.includes('Abrindo a sua conta') && !/pessoa@exemplo\.test|Pessoa de Teste/.test(paginas['/conta'].corpo));

    let comConta = await site.pedir('/a-loja');
    for (let i = 0; i < 30 && !cabecalho(comConta.corpo).includes('cabecalho__conta'); i++) {
      await dormir(5000);
      comConta = await site.pedir('/a-loja');
    }
    const icones = [...cabecalho(comConta.corpo).matchAll(/<a\b[^>]*class="[^"]*cabecalho__conta[^"]*"[^>]*>/g)].map((m) => m[0]);
    conferir(
      'header: o ícone da conta vira link para /conta/entrar (sem sessão, é o que o servidor manda); curtidos segue travado',
      icones.length === 1 && icones[0].includes('href="/conta/entrar"') && travadas(comConta.corpo).length === 2 && links(comConta.corpo).filter((l) => /^\/conta(\/|$)/.test(l)).every((l) => l === '/conta/entrar'),
      `${icones.join(' ')} · ${travadas(comConta.corpo).length} travados`,
    );
    conferir('o servidor do site continua só lendo a configuração (nenhuma outra ação parte dele)', engine.chamadasDaConta.every((x) => x.acao === 'config'), engine.chamadasDaConta.map((x) => x.acao).join(' '));

    console.log('\n  O repasse /conta-api');
    const origem = `http://127.0.0.1:${site.porta}`;
    const json = { 'content-type': 'application/json', accept: 'application/json', 'x-conta': '1', origin: origem };
    const corpoDoLogin = JSON.stringify({ email: 'pessoa@exemplo.test', password: 'senha-de-teste' });
    const login = await site.pedir('/conta-api/login', { metodo: 'POST', headers: { ...json, cookie: 'outro=1' }, corpo: corpoDoLogin });
    const visto = daConta('login').at(-1);
    conferir('POST /conta-api/login chega ao Engine na casa certa, com o corpo, a origem, o X-Conta e os cookies', Boolean(visto) && visto.metodo === 'POST' && visto.casa === CASA && visto.corpo === corpoDoLogin && visto.origem === origem && visto.xConta === '1' && visto.cookie === 'outro=1' && /application\/json/.test(visto.tipo ?? ''), JSON.stringify(visto));
    const cookies = login.headers['set-cookie'] ?? [];
    let conta = null;
    try {
      conta = JSON.parse(login.corpo).data.account;
    } catch {}
    conferir(
      'a resposta volta inteira: 200, a conta, o cookie da sessão (HttpOnly) e o de aviso (legível)',
      login.status === 200 && conta?.email === 'pessoa@exemplo.test' && cookies.some((k) => k.startsWith(`conta-${CASA}-s=`) && /HttpOnly/i.test(k) && /SameSite=Strict/i.test(k)) && cookies.some((k) => k.startsWith(`conta-${CASA}=1`) && !/HttpOnly/i.test(k)),
      `${login.status} ${cookies.join(' | ')}`,
    );
    /* Quem diz que a resposta não se guarda é o Engine (`private, no-store` em toda resposta da conta); o repasse não pode perder isso. */
    conferir('a resposta do repasse chega com o no-store e o no-referrer do Engine', /private/.test(login.headers['cache-control'] || '') && /no-store/.test(login.headers['cache-control'] || '') && login.headers['referrer-policy'] === 'no-referrer', `${login.headers['cache-control']} ${login.headers['referrer-policy']}`);
    const errada = await site.pedir('/conta-api/login', { metodo: 'POST', headers: json, corpo: JSON.stringify({ email: 'pessoa@exemplo.test', password: 'outra' }) });
    conferir('recusa do Engine volta com o status e o motivo (403 invalid_credentials), sem cookie', errada.status === 403 && /invalid_credentials/.test(errada.corpo) && !errada.headers['set-cookie'], `${errada.status} ${errada.corpo.slice(0, 120)}`);
    const limite = await site.pedir('/conta-api/login', { metodo: 'POST', headers: json, corpo: JSON.stringify({ email: 'limite@exemplo.test', password: 'x' }) });
    conferir('limite do Engine volta com 429 e o Retry-After', limite.status === 429 && limite.headers['retry-after'] === '600', `${limite.status} ${limite.headers['retry-after']}`);
    const sessao = cookies.map((k) => k.split(';')[0]).join('; ');
    const eu = await site.pedir('/conta-api/me', { headers: { accept: 'application/json', 'x-conta': '1', cookie: sessao } });
    conferir('GET /conta-api/me com o cookie da sessão → 200 com a conta', eu.status === 200 && /pessoa@exemplo\.test/.test(eu.corpo), eu.status);
    const semSessao = await site.pedir('/conta-api/me', { headers: { accept: 'application/json', 'x-conta': '1' } });
    conferir('GET /conta-api/me sem sessão → 401, e o Engine apaga o cookie de aviso pela resposta', semSessao.status === 401 && (semSessao.headers['set-cookie'] ?? []).some((k) => k.startsWith(`conta-${CASA}=;`)), `${semSessao.status} ${semSessao.headers['set-cookie']}`);
    await site.pedir('/conta-api/me', { metodo: 'PATCH', headers: { ...json, cookie: sessao }, corpo: JSON.stringify({ marketing: true }) });
    conferir('PATCH /conta-api/me chega como PATCH, com o corpo', daConta('me').at(-1)?.metodo === 'PATCH' && daConta('me').at(-1)?.corpo === JSON.stringify({ marketing: true }));
    const aviso = await site.pedir('/conta-api/intents', { metodo: 'POST', headers: { ...json, cookie: sessao }, corpo: JSON.stringify({ kind: 'order', token: 'token-de-teste' }) });
    conferir('POST /conta-api/intents (o aviso da sacola) chega com o token', aviso.status === 200 && daConta('intents').at(-1)?.corpo === JSON.stringify({ kind: 'order', token: 'token-de-teste' }), aviso.status);

    const quantas = engine.chamadasDaConta.length;
    const foraDaLista = await site.pedir('/conta-api/qualquer');
    conferir('o 404 do próprio site em /conta-api também não se guarda, sem referrer e fora dos buscadores', foraDaLista.status === 404 && /no-store/.test(foraDaLista.headers['cache-control'] || '') && foraDaLista.headers['referrer-policy'] === 'no-referrer' && foraDaLista.headers['x-robots-tag'] === 'noindex', `${foraDaLista.status} ${foraDaLista.headers['cache-control']} ${foraDaLista.headers['referrer-policy']} ${foraDaLista.headers['x-robots-tag']}`);
    for (const caminho of ['/conta-api', '/conta-api/qualquer', '/conta-api/login/extra', '/conta-api/admin/login', '/conta-api/loginx']) {
      const r = await site.pedir(caminho, { metodo: 'POST', headers: json, corpo: '{}' });
      conferir(`${caminho} não é ação da conta: o site responde sem repassar`, r.status >= 400 && r.status !== 502 && engine.chamadasDaConta.length === quantas, `${r.status}, ${engine.chamadasDaConta.length - quantas} chamadas`);
    }
    const comBarra = await site.pedir('/conta-api/login/', { metodo: 'POST', headers: json, corpo: corpoDoLogin });
    conferir('/conta-api/login/ (com barra) não é repassado: perde a barra por redirect', comBarra.status === 308 && comBarra.headers.location === '/conta-api/login' && engine.chamadasDaConta.length === quantas, `${comBarra.status} ${comBarra.headers.location}`);

    console.log('\n  Quem não tem conta não paga nada');
    /* O JavaScript que a página manda baixar de início. A camada da conta (onde mora "/conta-api") só chega nas telas da conta; a sacola só a busca com o cookie de aviso. */
    const scriptsDe = async (html) => {
      const enderecos = [...new Set([...html.matchAll(/<script\b[^>]*src="(\/_next\/static\/[^"]+\.js)"/g)].map((m) => m[1]))];
      return Promise.all(enderecos.map(async (s) => (await site.pedir(s)).corpo));
    };
    for (const caminho of ['/', '/a-loja', '/bistro', '/sacola', '/pedido']) {
      const r = await site.pedir(caminho);
      const scripts = await scriptsDe(r.corpo);
      conferir(`${caminho}: o que a página baixa de início não traz a camada da conta nem o desafio`, scripts.length > 0 && scripts.every((s) => !s.includes('/conta-api') && !/challenges\.cloudflare\.com/.test(s)) && !r.corpo.includes('/conta-api'), `${scripts.filter((s) => s.includes('/conta-api')).length} de ${scripts.length} scripts`);
    }
    const daTela = await scriptsDe(paginas['/conta/entrar'].corpo);
    conferir('/conta/entrar: aqui sim a camada da conta vem (a conferência acima olha a coisa certa)', daTela.some((s) => s.includes('/conta-api')));

    console.log('\n  Textos legais e sitemap');
    const politica = await site.pedir('/politica-de-privacidade');
    const rascunho = await site.pedir('/politica-de-privacidade/rascunho');
    const termos = await site.pedir('/termos-de-uso');
    conferir('rascunho da política → 404 em produção (só existe no laboratório), sem o texto', rascunho.status === 404 && !/RASCUNHO|A conta, que é opcional/.test(rascunho.corpo), rascunho.status);
    if (politicaNoAr) {
      conferir('política nova no ar em /politica-de-privacidade, sem tarja nem ponto em aberto', politica.status === 200 && /A conta, que é opcional/.test(politica.corpo) && !/RASCUNHO|A confirmar/.test(politica.corpo));
      conferir('/termos-de-uso → 200, sem tarja nem ponto em aberto', termos.status === 200 && !/RASCUNHO|A confirmar/.test(termos.corpo), termos.status);
    } else {
      conferir('/politica-de-privacidade continua a de hoje (sem a parte da conta, sem tarja)', politica.status === 200 && politica.corpo.includes('O que fica no seu navegador') && !/RASCUNHO|A conta, que é opcional/.test(politica.corpo), politica.status);
      conferir('/termos-de-uso → 404 (os termos ainda não foram publicados), sem o texto e fora do rodapé', termos.status === 404 && !/RASCUNHO|Quem pode ter/.test(termos.corpo) && !links(comConta.corpo).includes('/termos-de-uso'), termos.status);
      const sacola = await site.pedir('/sacola');
      conferir('/sacola sem o aviso novo de guarda de dados', sacola.status === 200 && !/guarda o seu contato/.test(sacola.corpo));
    }
    const mapa = await site.pedir('/sitemap.xml');
    conferir('sitemap sem a conta, os termos e o rascunho', mapa.status === 200 && !locs(mapa.corpo).some((p) => /^\/(conta|termos-de-uso)(\/|$)|rascunho/.test(p)), locs(mapa.corpo).join(' '));

    /* O simulado da conta não pode estar no pacote: nem no JavaScript do navegador nem no do servidor. */
    const marcas = ['nicolini:laboratorio:', 'marina@exemplo.test', 'Nenhum e-mail é enviado'];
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
    varrer(join(raiz, DIST, 'static'));
    varrer(join(raiz, DIST, 'server'));
    conferir('build de produção sem a conta simulada e sem o laboratório (static e server)', achados.length === 0, achados.slice(0, 5).join(', '));
  } finally {
    site.parar();
    engine.servidor.close();
  }
}

try {
  await fase1();
  await fase2();
  await fase3();
} catch (erro) {
  falhas++;
  console.error(erro);
}
writeFileSync(join(raiz, 'tsconfig.json'), tsconfig);
console.log(`\n${total - falhas}/${total} verificações passaram${falhas ? `, ${falhas} falharam` : ''}.`);
process.exit(falhas ? 1 : 0);
