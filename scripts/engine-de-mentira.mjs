#!/usr/bin/env node
/*
 * Engine de mentira, SÓ PARA TESTE: responde a leitura pública do Blog
 * (SPEC-BLOG §4) e das páginas próprias (Engine D-157) com dados de exemplo,
 * no formato do SDK, e a conta de cliente (Engine D-162) com respostas fixas.
 * Serve a scripts/testar-blog.mjs, a scripts/testar-contas.mjs e as capturas
 * de tela da trilha do Blog. Nada daqui vai ao ar: o site de produção lê o
 * Engine de verdade.
 *
 *   node scripts/engine-de-mentira.mjs [porta]      (PORT, FOTOS, MODO e CONTA também valem)
 *
 * Controle: GET /__modo?valor=on|off|erro  (off = Blog desligado, 404 em tudo;
 * erro = 500) e GET /__contagem (as chamadas recebidas, para provar o cache).
 * As fotos apontam para FOTOS (padrão http://127.0.0.1:5184/media/blog/…).
 *
 * A conta: `estado.conta` ('off' = a casa sem o recurso Clientes, 404 em tudo,
 * como a `nicolini` hoje; 'on' = ligado; 'erro' = 500 em tudo, a conta falhando
 * com o resto do Engine no ar), ou GET /__conta?valor=on|off|erro. Cada
 * chamada a …/account/<ação> fica em `chamadasDaConta`, com o método, os
 * cabeçalhos que importam e o corpo. As respostas são fixas, sem conta de
 * verdade: só o que o teste do repasse precisa ver ir e voltar.
 */
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const DIA = 86400000;
const em = (dias) => new Date(Date.now() + dias * DIA).toISOString().slice(0, 10);

export function criarEngineDeMentira({ fotos = 'http://127.0.0.1:5184', modo = 'on', conta = 'off' } = {}) {
  const foto = (arquivo, w, h, alt) => ({
    kind: 'image',
    url: `${fotos}/media/blog/${arquivo}`,
    width: w,
    height: h,
    alt,
    focus: { x: 0.5, y: 0.5 },
    sources: [{ url: `${fotos}/media/blog/${arquivo}`, width: w }],
  });
  const paragrafo = (id, ...texto) => ({ id, type: 'paragraph', text: texto });
  const cestas = foto('cestas.jpg', 1000, 1500, 'Cestas com massas e conservas');
  const massas = foto('massas.jpg', 1166, 1500, 'Massa fresca sobre a bancada');

  const base = (o) => ({ cover: null, category: null, event: null, excerpt: '', readingMinutes: 1, blocks: [], ...o });
  const receita = { slug: 'receita-do-mes', name: 'Receita do mês' };
  const posts = [
    base({
      id: 'a1', kind: 'article', slug: 'massa-fresca-na-manteiga-e-sage', title: 'Massa fresca na manteiga e sálvia',
      excerpt: 'Três ingredientes e dez minutos: a receita do mês da casa.', date: em(-1), category: receita, readingMinutes: 3,
      cover: { type: 'photo', photo: massas },
      blocks: [
        paragrafo('b1', { text: 'Uma massa simples pede ' }, { text: 'ingredientes bons', bold: true }, { text: ' e pouca pressa. ' }, { text: 'Veja a loja', href: 'https://www.emporionicolini.com.br/a-loja' }, { text: '.' }),
        { id: 'b2', type: 'heading', text: 'O que você precisa' },
        { id: 'b3', type: 'photo', photo: cestas, caption: 'Tudo o que entra na panela.' },
        { id: 'b4', type: 'quote', text: 'A manteiga só precisa dourar, nunca queimar.', source: 'Cozinha da casa' },
        paragrafo('b5', { text: 'Escorra a massa e termine na frigideira.' }),
        { id: 'b6', type: 'gallery', photos: [massas, cestas], caption: 'O passo a passo em fotos.' },
      ],
      publishedAt: `${em(-1)}T12:00:00.000Z`, updatedAt: `${em(-1)}T12:00:00.000Z`,
    }),
    base({
      id: 'a2', kind: 'article', slug: 'visita-a-um-produtor-em-video', title: 'Visita a um produtor, em vídeo',
      excerpt: 'Acompanhe a colheita e o queijo saindo da forma.', date: em(-3), readingMinutes: 2,
      cover: { type: 'video', videoId: 'dQw4w9WgXcQ', photo: null },
      blocks: [
        paragrafo('c1', { text: 'Gravamos a visita inteira.' }),
        { id: 'c2', type: 'youtube', videoId: '9bZkp7q19f0', caption: 'A colheita.' },
      ],
      publishedAt: `${em(-3)}T12:00:00.000Z`, updatedAt: `${em(-3)}T12:00:00.000Z`,
    }),
    base({
      id: 'a3', kind: 'article', slug: 'titulo-com-script', title: 'Truque </script><script>alert(1)</script> da casa',
      excerpt: 'Título que tenta fechar o script.', date: em(-4),
      blocks: [paragrafo('d1', { text: 'Texto comum.' })],
      publishedAt: `${em(-4)}T12:00:00.000Z`, updatedAt: `${em(-4)}T12:00:00.000Z`,
    }),
    ...Array.from({ length: 6 }, (_, i) =>
      base({
        id: `f${i}`, kind: 'article', slug: `materia-de-exemplo-${i + 1}`, title: `Matéria de exemplo ${i + 1}`,
        excerpt: 'Só para preencher a lista.', date: em(-10 - i), category: i % 2 ? null : receita,
        blocks: [paragrafo(`g${i}`, { text: 'Corpo.' })],
        publishedAt: `${em(-10 - i)}T12:00:00.000Z`, updatedAt: `${em(-10 - i)}T12:00:00.000Z`,
      }),
    ),
    ...[
      ['e1', 'jantar-nicolini-e-rustichella', 'Jantar Nicolini × Rustichella', 20, null, '/rustichella', 'Salão do Bistrô', massas],
      ['e2', 'degustacao-de-azeites', 'Degustação de azeites', 5, 6, null, 'Empório', cestas],
      ['e3', 'noite-de-vinhos-do-sul', 'Noite de vinhos do Sul', -30, null, null, 'Bistrô', null],
      ['e4', 'feira-de-queijos', 'Feira de queijos', -60, -59, null, 'Varanda', null],
      ...Array.from({ length: 6 }, (_, i) => [`h${i}`, `encontro-antigo-${i + 1}`, `Encontro antigo ${i + 1}`, -100 - i * 10, null, null, 'Empório', null]),
    ].map(([id, slug, title, ini, fim, landing, place, capa]) =>
      base({
        id, kind: 'event', slug, title, excerpt: 'Um encontro em volta da mesa.', date: em(ini),
        event: { startsOn: em(ini), endsOn: fim === null ? null : em(fim), place, landingPath: landing },
        cover: capa ? { type: 'photo', photo: capa } : null,
        blocks: [paragrafo(`i${id}`, { text: 'Como será o encontro.' })],
        publishedAt: `${em(-5)}T12:00:00.000Z`, updatedAt: `${em(-5)}T12:00:00.000Z`,
      }),
    ),
  ];
  /* Páginas próprias (D-157): fora das listas e do índice do Blog; índice e leitura pelo caminho próprios. */
  const whatsapp = (texto, rotulo) => ({ url: `https://wa.me/5554999592314?text=${encodeURIComponent(texto)}`, message: texto, label: rotulo });
  const paginas = [
    {
      id: 'p1', kind: 'page', path: '/bistro/eventos', title: 'Eventos no Bistrô', excerpt: 'O salão inteiro para a sua noite.',
      cover: { type: 'photo', photo: massas },
      blocks: [
        paragrafo('pb1', { text: 'Jantares, aniversários e encontros da empresa, com a cozinha do Bistrô.' }),
        { id: 'pb2', type: 'gallery', photos: [massas, cestas, massas], caption: 'Noites no salão.' },
        paragrafo('pb3', { text: 'Conte a data e quantas pessoas vêm.' }),
      ],
      whatsapp: whatsapp('Olá! Vi a página “Eventos no Bistrô” no site e gostaria de conversar.', 'Quero fazer meu evento'),
      publishedAt: `${em(-2)}T12:00:00.000Z`, updatedAt: `${em(-2)}T12:00:00.000Z`,
    },
    {
      id: 'p2', kind: 'page', path: '/eventos-e-buffet', title: 'Eventos e buffet', excerpt: '', cover: null,
      blocks: [paragrafo('pc1', { text: 'Casamentos, formaturas e eventos da empresa.' })],
      whatsapp: null,
      publishedAt: `${em(-2)}T12:00:00.000Z`, updatedAt: `${em(-2)}T12:00:00.000Z`,
    },
  ];
  const cartao = (p) => {
    const { blocks, publishedAt, updatedAt, ...c } = p;
    return c;
  };
  const chamadas = [];
  const chamadasDaConta = [];
  const estado = { modo, conta };

  /* A conta de cliente (D-162): respostas fixas. O cookie de sessão é o de fora da produção (`conta-<casa>-s`). */
  const contaDeExemplo = { name: 'Pessoa de Teste', email: 'pessoa@exemplo.test', phone: null, marketing: false, createdAt: `${em(-10)}T12:00:00.000Z` };
  function responderConta(req, res, casa, acao, corpo) {
    const json = (status, dados, cabecalhos = {}) => {
      /* Os cabeçalhos que o Engine de verdade põe em toda resposta da conta. */
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer', ...cabecalhos });
      res.end(JSON.stringify(dados));
    };
    const recusa = (status, code, reason, message, cabecalhos) => json(status, { error: { code, reason, message } }, cabecalhos);
    chamadasDaConta.push({
      metodo: req.method,
      casa,
      acao,
      cookie: req.headers.cookie ?? null,
      origem: req.headers.origin ?? null,
      xConta: req.headers['x-conta'] ?? null,
      tipo: req.headers['content-type'] ?? null,
      corpo,
    });
    if (estado.conta === 'erro') return recusa(500, 'TEMPORARY', null, 'Falha.');
    if (estado.conta !== 'on') return recusa(404, 'NOT_FOUND', null, 'Não encontrado.');
    const sessao = `conta-${casa}-s`;
    const aviso = `conta-${casa}`;
    const logado = (req.headers.cookie ?? '').split(';').some((c) => c.trim() === `${sessao}=sessao-de-teste`);
    if (acao === 'config' && req.method === 'GET') {
      return json(200, { data: { signupOpen: true, captchaSiteKey: null, limits: { passwordMin: 8, passwordMax: 128, codeDigits: 8, resendSeconds: 60 } } });
    }
    if (acao === 'login' && req.method === 'POST') {
      let dados = {};
      try {
        dados = JSON.parse(corpo);
      } catch {
        /* corpo inválido: recusa abaixo */
      }
      if (dados.email === 'limite@exemplo.test') return recusa(429, 'LIMIT', null, 'Muitas tentativas. Aguarde um pouco e tente de novo.', { 'retry-after': '600' });
      if (dados.email !== contaDeExemplo.email || dados.password !== 'senha-de-teste') return recusa(403, 'FORBIDDEN', 'invalid_credentials', 'E-mail ou senha incorretos.');
      return json(200, { data: { account: contaDeExemplo } }, {
        'set-cookie': [`${sessao}=sessao-de-teste; Path=/; HttpOnly; SameSite=Strict; Max-Age=3600`, `${aviso}=1; Path=/; SameSite=Lax; Max-Age=3600`],
      });
    }
    if (acao === 'logout' && req.method === 'POST') {
      return json(200, { data: {} }, { 'set-cookie': [`${sessao}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`, `${aviso}=; Path=/; SameSite=Lax; Max-Age=0`] });
    }
    if (acao === 'me' && req.method === 'GET') {
      return logado ? json(200, { data: { account: contaDeExemplo } }) : recusa(401, 'UNAUTHENTICATED', 'session', 'Entre na sua conta para continuar.', { 'set-cookie': [`${aviso}=; Path=/; SameSite=Lax; Max-Age=0`] });
    }
    if (acao === 'history' && req.method === 'GET') return logado ? json(200, { data: { orders: [], reservations: [] } }) : recusa(401, 'UNAUTHENTICATED', 'session', 'Entre na sua conta para continuar.');
    if (acao === 'intents' && req.method === 'POST') return logado ? json(200, { data: {} }) : recusa(401, 'UNAUTHENTICATED', 'session', 'Entre na sua conta para continuar.');
    return json(200, { data: {} });
  }

  const servidor = createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const enviar = (status, corpo) => {
      res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
      res.end(JSON.stringify(corpo));
    };
    if (url.pathname === '/__modo') {
      estado.modo = url.searchParams.get('valor') || 'on';
      return enviar(200, { modo: estado.modo });
    }
    if (url.pathname === '/__contagem') return enviar(200, { chamadas });
    if (url.pathname === '/__conta') {
      estado.conta = url.searchParams.get('valor') || 'on';
      return enviar(200, { conta: estado.conta });
    }
    const daConta = url.pathname.match(/^\/api\/v1\/public\/restaurants\/([^/]+)\/account\/([^/]+)$/);
    if (daConta) {
      let corpo = '';
      req.setEncoding('utf8');
      req.on('data', (d) => (corpo += d));
      req.on('end', () => responderConta(req, res, daConta[1], daConta[2], corpo));
      return undefined;
    }
    /* A leitura do /menu (repassada por /menu-engine): só o bastante para o teste de rotas ver o repasse chegar. */
    const daCasa = url.pathname.match(/^\/api\/v1\/public\/restaurants\/([^/]+)$/);
    if (daCasa) return enviar(200, { data: { key: daCasa[1] } });
    const m = url.pathname.match(/^\/api\/v1\/public\/restaurants\/[^/]+\/blog(\/.*)?$/);
    if (!m) return enviar(404, { error: { code: 'NOT_FOUND', message: 'Não encontrado.' } });
    chamadas.push(m[1] || '/');
    if (estado.modo === 'erro') return enviar(500, { error: { code: 'ERRO', message: 'Falha.' } });
    if (estado.modo === 'off') return enviar(404, { error: { code: 'NOT_FOUND', message: 'Não encontrado.' } });
    const rota = m[1];
    if (rota === '/index') return enviar(200, { data: { items: posts.map((p) => ({ kind: p.kind, slug: p.slug, updatedAt: p.updatedAt })) } });
    if (rota === '/pages') return enviar(200, { data: { items: paginas.map((p) => ({ path: p.path, title: p.title, updatedAt: p.updatedAt })) } });
    if (rota === '/page') {
      const pagina = paginas.find((p) => p.path === url.searchParams.get('path'));
      return pagina ? enviar(200, { data: pagina }) : enviar(404, { error: { code: 'NOT_FOUND', message: 'Não encontrado.' } });
    }
    if (rota === '/categories') {
      const n = posts.filter((p) => p.kind === 'article' && p.category?.slug === receita.slug).length;
      return enviar(200, { data: { items: [{ ...receita, count: n }] } });
    }
    if (rota === '/posts') {
      const q = url.searchParams;
      const hoje = em(0);
      let lista = posts.filter((p) => p.kind === q.get('kind'));
      if (q.get('category')) lista = lista.filter((p) => p.category?.slug === q.get('category'));
      if (q.get('when')) lista = lista.filter((p) => ((p.event.endsOn ?? p.event.startsOn) >= hoje) === (q.get('when') === 'upcoming'));
      if (q.get('kind') === 'event' && q.get('when') === 'upcoming') lista.sort((a, b) => a.event.startsOn.localeCompare(b.event.startsOn));
      else lista.sort((a, b) => b.date.localeCompare(a.date));
      const ini = Number(q.get('cursor')) || 0;
      const limite = Math.min(Number(q.get('limit')) || 12, 48);
      return enviar(200, { data: { items: lista.slice(ini, ini + limite).map(cartao), nextCursor: ini + limite < lista.length ? String(ini + limite) : null } });
    }
    const um = rota?.match(/^\/posts\/([^/]+)$/);
    const achado = um && posts.find((p) => p.slug === decodeURIComponent(um[1]));
    if (achado) return enviar(200, { data: achado });
    return enviar(404, { error: { code: 'NOT_FOUND', message: 'Não encontrado.' } });
  });
  return { servidor, chamadas, chamadasDaConta, estado, posts, paginas };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const porta = Number(process.argv[2] || process.env.PORT || 3281);
  const { servidor } = criarEngineDeMentira({ fotos: process.env.FOTOS || 'http://127.0.0.1:5184', modo: process.env.MODO || 'on', conta: process.env.CONTA || 'off' });
  servidor.listen(porta, '127.0.0.1', () => console.log(`Engine de mentira em http://127.0.0.1:${porta}`));
}
