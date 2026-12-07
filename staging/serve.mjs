// Servidor do menu de TESTE (staging). Entrega `public/` como o Vercel entregaria, com duas
// diferenças deliberadas: /menu/js/engine-config.js vem de staging/engine-config.js e os
// rewrites /menu-engine/... e /conta-api/... (next.config.ts) apontam para o Engine de staging.
// Uso: node staging/serve.mjs   (PORT=5199, ENGINE_STAGING_URL=http://127.0.0.1:3200)
// Não toca em src/ nem em public/: o comportamento de produção não muda.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = join(root, 'public');
const port = Number(process.env.PORT || 5199);
const engine = new URL(process.env.ENGINE_STAGING_URL || 'http://127.0.0.1:3200');
if (!['127.0.0.1', 'localhost'].includes(engine.hostname)) {
  throw new Error('ENGINE_STAGING_URL precisa ser o Engine de staging local (loopback).');
}

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.avif': 'image/avif', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.ico': 'image/x-icon'
};
const proxied = /^\/menu-engine(\/api\/v1\/public\/restaurants\/[a-z0-9-]+)$/;
// A conta de cliente (Engine D-162): /conta-api/<ação> repassado ao Engine de staging, como o rewrite
// do site (next.config.ts), com os cookies e a origem do pedido. A mesma lista fechada de ações, e a
// mesma casa do config de teste (staging/engine-config.js: localhost lê a cópia da Nicolini).
const contaApi = /^\/conta-api\/(config|signup|signup-confirm|code-resend|login|logout|password-forgot|password-reset|password-change|me|history|intents|export|delete)$/;
const repassados = ['cookie', 'origin', 'x-conta', 'content-type', 'accept', 'sec-fetch-site'];

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const proxy = proxied.exec(url.pathname);
  if (proxy) {
    const upstream = await fetch(engine.origin + proxy[1], { headers: { accept: 'application/json' } }).catch(() => null);
    if (!upstream) { res.writeHead(502).end('Engine de staging indisponível.'); return; }
    res.writeHead(upstream.status, { 'content-type': upstream.headers.get('content-type') || 'application/json', 'cache-control': 'no-store' });
    res.end(Buffer.from(await upstream.arrayBuffer()));
    return;
  }
  const conta = contaApi.exec(url.pathname);
  if (conta) {
    const casa = (req.headers.host || '').startsWith('localhost') ? 'nicolini-copia' : 'bistro-teste';
    const partes = [];
    for await (const parte of req) partes.push(parte);
    const upstream = await fetch(`${engine.origin}/api/v1/public/restaurants/${casa}/account/${conta[1]}`, {
      method: req.method,
      headers: Object.fromEntries(repassados.filter((nome) => req.headers[nome]).map((nome) => [nome, req.headers[nome]])),
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(partes),
      redirect: 'manual',
    }).catch(() => null);
    if (!upstream) { res.writeHead(502).end('Engine de staging indisponível.'); return; }
    const cabecalhos = { 'content-type': upstream.headers.get('content-type') || 'application/json', 'cache-control': 'private, no-store' };
    if (upstream.headers.get('retry-after')) cabecalhos['retry-after'] = upstream.headers.get('retry-after');
    const cookies = upstream.headers.getSetCookie();
    if (cookies.length) cabecalhos['set-cookie'] = cookies;
    res.writeHead(upstream.status, cabecalhos);
    res.end(Buffer.from(await upstream.arrayBuffer()));
    return;
  }
  let path = decodeURIComponent(url.pathname);
  if (path === '/') { res.writeHead(302, { location: '/menu/' }).end(); return; }
  if (path === '/menu' || path === '/menu/') path = '/menu/index.html';
  const file = path === '/menu/js/engine-config.js'
    ? join(root, 'staging', 'engine-config.js')
    : normalize(join(publicDir, path));
  if (!file.startsWith(publicDir) && !file.startsWith(join(root, 'staging'))) { res.writeHead(403).end(); return; }
  try {
    let body = await readFile(file);
    // O config de teste aponta para o Engine de staging na porta padrão; com ENGINE_STAGING_URL em
    // outra porta (uma worktree), as reservas vão para o mesmo Engine que recebe o resto.
    if (path === '/menu/js/engine-config.js') body = Buffer.from(body.toString('utf8').replaceAll('http://127.0.0.1:3200', engine.origin));
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404).end('Não encontrado');
  }
}).listen(port, '127.0.0.1', () => console.log(`Menu de teste em http://127.0.0.1:${port}/menu/ (Engine ${engine.origin})`));
