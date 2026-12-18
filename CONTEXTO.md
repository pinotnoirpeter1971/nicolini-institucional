# Contexto — Site da Nicolini (institucional)

## Conta de cliente (Engine D-162) — no ar desde 18/12/2026, desligada

Login opcional do cliente no site: criar conta com e-mail e senha, confirmar o
e-mail por código, entrar, sair, recuperar a senha e "Minha conta". **Sem conta,
comprar e reservar seguem exatamente como eram.** O documento do produto é
`Capilano Suite/plans/engine-clientes/PLANO.md` (P1 a P12 e §8). Fora do
escopo: pagamento, endereço, CPF, cartão, entrega, login com Google, campanhas.

- **Estado (18/12/2026):** o código está na `main` e no ar (`d58161a`), com o
  recurso Clientes **desligado** no Engine e `politicaDeContasNoAr = false`:
  `/conta…`, `/conta-api/…` e os rascunhos legais respondem 404 e nada mudou
  para o visitante. O ponta a ponta contra o Engine de staging passou (15 de
  15, com o e-mail capturado em arquivo). **Falta provar** no domínio real, com
  e-mail e desafio contra robô de verdade, antes de abrir o cadastro.
- **Testes que falham e não são da conta:** `test:catalogo` (8 de 29) e
  `test:blog` (1) falham igual no código anterior (`cbb63c1`); as do catálogo
  ainda esperam Produtos e Encomendas desligados na Nicolini. Por isso
  `npm test` para no catálogo. Falta atualizar.
- **Mudança sensível** (login, sessão, dados pessoais; PLANO §8): a revisão de
  contexto limpo foi feita (`Capilano Suite/plans/engine-clientes/REVISAO-CONTAS.md`)
  e as correções da parte do site estão nesta branch. O que ficou de fora está
  em "Visto e não resolvido".

### Duas chaves, uma de cada dono

| Chave | Onde | O que faz |
| --- | --- | --- |
| Recurso **Clientes** da casa | Engine (painel), sem deploy do site | Desligado (hoje): o ícone de conta do header fica travado como sempre e `/conta…` responde 404. Ligado: o ícone vira link e as telas aparecem em até 60 s |
| `politicaDeContasNoAr` | `src/site.ts`, **passo de Pedro**, com deploy | `false` (hoje): ninguém cria conta pelo site (`/conta/criar` diz "em breve" e o site **não repassa** `signup` nem `signup-confirm`: um pedido direto a `/conta-api/signup` é 404 do site, mesmo com o cadastro aberto no Engine; entrar, recuperar a senha e Minha conta valem para quem já tem conta), sacola e reserva não mostram o aviso de guarda de dados de quem compra sem conta, `/politica-de-privacidade` é a de hoje, `/termos-de-uso` e o rascunho da política respondem 404 |

**A ordem das chaves manuais.** Primeiro `politicaDeContasNoAr` no site (com
deploy, os quatro passos abaixo). Só depois, no Engine: abrir o cadastro
(`signupOpen`) e ligar o registro de quem compra sem conta (`guest_registry`).
Se `guest_registry` ligar antes, a casa passa a guardar o contato de quem
compra sem conta enquanto a sacola e a reserva ainda dizem que os dados "vão só
para a loja atender este pedido": o site prometeria menos do que a casa guarda.
Se `signupOpen` abrir antes, nada acontece no site (o repasse do cadastro está
fechado), mas não há motivo para abrir.

Para ligar `politicaDeContasNoAr` (depois de Pedro e a casa aprovarem os textos
de `src/legal/`), mude **no mesmo commit**:

1. `politicaDeContasNoAr = true` em `src/site.ts`;
2. `versaoDosTermos` (mesmo arquivo) para a data do texto aprovado: é o que o
   cadastro registra como aceito;
3. `customerRecordNotice: true` em `public/menu/js/engine-config.js` (o `/menu`
   é um app estático e não lê `src/site.ts`);
4. cada `<AConfirmar>` de `src/legal/` resolvido e retirado.

O `next.config.ts` derruba o build se 1 e 3 ficarem diferentes, se sobrar
`<AConfirmar>` ou se a versão ainda disser "rascunho". No laboratório
(`next dev`) a chave vale como ligada (`politicaDeContasVale`), para ver tudo.

**Pontos em aberto nos rascunhos** (marcados `[A confirmar: …]` na tela, com a
tarja "RASCUNHO"): por quanto tempo a casa guarda o registro de quem compra ou
reserva sem conta (aparece duas vezes na política), o nome do serviço que envia
os e-mails, a idade mínima e a data da versão (política e termos). O desafio
contra robô deixou de ser ponto em aberto: o Engine o exige em produção, e o
rascunho afirma que as três telas (criar, entrar, recuperar) o mostram.
A política que está no ar hoje não foi tocada.

**O rascunho tem de bater com o código.** Hoje ele diz, e o código faz: o
desafio contra robô em criar conta, entrar e recuperar a senha; cinco e-mails
da conta (código do cadastro, código da senha, senha trocada, tentativa de
cadastro com e-mail que já tem conta, conta apagada); o WhatsApp fora do
cadastro (entra em Minha conta, ou fica guardado na conta na primeira encomenda
enviada logado); a conferência de senha vazada (só os 5 primeiros caracteres do
SHA-1 vão ao Have I Been Pwned; se ele não responde, a senha passa). Mudou um
desses no Engine ou nas telas, mude o texto.

### Rotas

| Endereço | O que é |
| --- | --- |
| `/conta` | Minha conta. Sem sessão, leva a `/conta/entrar` |
| `/conta/entrar` | E-mail e senha. A recusa nunca diz se o e-mail tem conta |
| `/conta/criar` | Nome, e-mail, senha, novidades (**desmarcado**) e o aceite dos termos, depois o código de 8 dígitos do e-mail. O cadastro **não pede WhatsApp** (o contrato do Engine nem aceita): ele entra em Minha conta ou na primeira encomenda enviada logado |
| `/conta/recuperar` | E-mail, depois código e senha nova. A resposta é a mesma com ou sem conta |
| `/termos-de-uso` | Termos da conta. Enquanto a chave da política for `false`: 404 em produção, rascunho com tarja no laboratório |
| `/politica-de-privacidade/rascunho` | A política nova. Só no laboratório; em produção, sempre 404 (com a chave ligada ela passa a ser `/politica-de-privacidade`) |
| `/conta-api/<ação>` | Repasse ao Engine (abaixo). Não é página |

As quatro telas são guardadas por 60 s (`revalidate = 60`), sem função por
visita: o servidor só lê se a casa tem conta (`configDeContas` em
`src/engine/fonte.ts`, uma leitura guardada e dividida com o header; o "não
tem" também fica guardado). Tudo o que é da pessoa é lido pelo navegador. Ficam
fora do `sitemap.xml`, com `noindex`, `Referrer-Policy: no-referrer` e, em
build de produção, `Content-Security-Policy: frame-ancestors 'none'` (nenhum
quadro as embute, nem o painel; a regra de `/conta/:caminho*` e de
`/conta-api/:caminho*` vence a comum, que libera o painel). Não há `script-src`
(ver "Visto e não resolvido").

**A leitura da configuração não derruba nada.** Ela roda em toda página (a
`Moldura`), então tem disjuntor próprio, separado do de produtos e blog
(`disjuntor()` em `src/engine/fonte.ts`): o Engine falhando só em
`/account/config` não barra as outras leituras. E `configDeContas` nunca lança:
sem cópia guardada, a falha vale como conta desligada (ícone travado, `/conta…`
404) pelos 15 s do disjuntor, sem nova chamada, e volta sozinha; com cópia
guardada, segue valendo a última resposta boa.

### O repasse `/conta-api` e os cookies

- Na conta o navegador **não fala com o Engine**: chama `/conta-api/<ação>`
  neste domínio e o `next.config.ts` repassa (rewrite, regra de roteamento na
  Vercel) para `${engineUrl}/api/v1/public/restaurants/${casaNoEngine}/account/<ação>`.
  Só passam as 14 ações da lista (`ACOES_DA_CONTA`: `config`, `signup`,
  `signup-confirm`, `code-resend`, `login`, `logout`, `password-forgot`,
  `password-reset`, `password-change`, `me`, `history`, `intents`, `export`,
  `delete`); qualquer outro endereço em `/conta-api` é 404 do site e não chega
  ao Engine. **Sem a política nova valendo, passam 12:** `signup` e
  `signup-confirm` saem do repasse (`acoesRepassadas`, pela mesma chave da tela
  de criar conta, `politicaDeContasVale`: `politicaDeContasNoAr` ou o
  `next dev`). Mudou a lista no Engine, mude aqui, em `staging/serve.mjs` e nos
  dois testes.
- **Sessão:** cookie `HttpOnly` que o Engine grava pela resposta repassada
  (`__Host-conta-<casa>` em produção); o script do site não lê. O pedido de
  código em curso (cadastro ou senha nova) também fica no Engine, preso a outro
  cookie `HttpOnly` de 15 minutos: por isso o código só vale **neste navegador**.
- **Aviso:** cookie legível `conta-<casa>=1`, gravado pelo Engine junto da
  sessão. É a única coisa que o header, a sacola e o `/menu` olham
  (`src/conta/aviso.ts`). **Quem não tem o aviso não gera nenhuma chamada a
  `/conta-api`** fora das telas de conta, nem baixa o código da conta (a sacola
  importa `src/engine/conta.ts` sob demanda). O aviso deixa de valer em dois
  casos: o Engine responde que não há sessão (401, e ele mesmo apaga o cookie na
  resposta), ou responde 404 porque a casa não tem mais a conta (o recurso foi
  desligado). No 404 o Engine não apaga nada e o cookie dura até um ano, então
  quem apaga é o site: `lerConta` devolve `null` e chama `esquecerAviso`
  (`forgetAccountHint` do SDK), as seções de Minha conta fazem o mesmo em
  qualquer ação, e o `/menu` apaga no `reservations-adapter.js` (só com a
  resposta JSON do Engine; o 404 em HTML do próprio site, que é o do laboratório
  com a conta simulada, não mexe no aviso). Assim `/conta` leva a
  `/conta/entrar` em vez de ficar em "Não foi possível abrir a sua conta", e a
  sacola e o menu param de perguntar a cada visita.
- **O que o site guarda no navegador:** nada da conta em `localStorage`. Em
  `sessionStorage`, só a marca `nicolini:conta:codigo` (qual fluxo, quando o
  código foi pedido e até quando vale), para a etapa do código reabrir se o
  celular recarregar a aba na volta do aplicativo de e-mail. Senha, código e
  token só existem no campo e no corpo da chamada; nenhum link das telas leva
  dado na query. Ao sair ou apagar a conta, o estado em memória é zerado.
- **Cabeçalhos:** as respostas repassadas saem do Engine com
  `Cache-Control: private, no-store` e `Referrer-Policy: no-referrer`. A regra
  de `/conta-api/:caminho*` no `next.config.ts` cobre o que o site responde
  sozinho (o 404 fora da lista): no `next start`, `headers()` não se aplica à
  resposta repassada. **Na Vercel isso não foi conferido** (sem prévia).
- **Desafio contra robô:** o Turnstile só é carregado se o Engine mandar
  `captchaSiteKey` (`src/conta/Desafio.tsx`); sem a chave, nenhum script de fora.
  Com a chave, aparece em criar conta, em entrar e em recuperar a senha (o
  Engine confere nos três), e a resposta vale uma vez: depois de cada envio
  recusado a tela pede outra. Se o script não vem, vem sem `window.turnstile`
  (bloqueador) ou a verificação dá erro, a tela diz "Não foi possível carregar
  a verificação contra robôs" com "Tentar de novo" (baixa o script outra vez).
  Em produção o Engine exige as duas chaves do Turnstile para abrir o cadastro:
  sem elas, `signupOpen` chega `false` ao site (a tela de criar conta diz que o
  cadastro está fechado) e quem já tem conta entra e recupera a senha sem o
  desafio. Fora da produção (laboratório, staging) o desafio é opcional.

### Onde está cada coisa

| Caminho | O que tem |
| --- | --- |
| `src/engine/sdk-0.10.0/` | SDK público do Engine (cópia; não editar). Entrou no lugar do `sdk-0.9.0` |
| `src/engine/conta.ts` | A camada única entre as telas e a conta (sempre `accountBaseUrl: '/conta-api'`, com prazo) |
| `src/engine/simulado/conta.ts` | A conta simulada do laboratório, no formato e com os erros do SDK |
| `src/conta/` | As telas (`TelaDeEntrar`, `TelaDeCriar`, `TelaDeRecuperar`, `MinhaConta` + `SecoesDaConta`), a etapa do código, os campos, as mensagens de recusa, `aviso.ts` e `servidor.ts` (`contaOu404`) |
| `src/moldura/ContaNoCabecalho.tsx` | O ícone do header: "Entrar" ou, com o aviso, "Minha conta" (com o ponto). No celular o item está na gaveta |
| `src/legal/` | Os rascunhos (`PoliticaComContas`, `TermosDaConta`) e as marcas `TarjaDeRascunho` e `AConfirmar` |
| `src/styles/conta.css` | O CSS da área |
| `app/(casa)/conta/…`, `app/(casa)/termos-de-uso`, `app/(casa)/politica-de-privacidade/rascunho` | As rotas |

**Minha conta:** dados (nome e WhatsApp; o e-mail não muda), encomendas e
reservas feitas **logado** (a de antes da conta não entra), novidades por
e-mail (desmarcado por padrão; muda na hora), trocar a senha, baixar
os meus dados (pede a senha; sai um `.json`), apagar a conta (pede a senha e
explica o que fica na casa sem nome) e sair. Ao voltar à aba (foco,
`visibilitychange`, `pageshow`), a tela reconfere a sessão: sem o cookie de
aviso (a pessoa saiu em outra aba), larga tudo na hora, sem rede; com ele,
pergunta ao Engine em silêncio, no máximo uma vez a cada 30 s, e só muda se a
sessão acabou (não volta para "abrindo"; falha de rede não mexe em nada).

### Sacola e reserva

- **Sacola** (`src/sacola/PaginaDaSacola.tsx`), só para quem tem o aviso: nome e
  WhatsApp vazios vêm da conta; **antes** de enviar, a conta é avisada do token
  do recibo (`avisarEncomenda`: é o que liga o pedido à conta; espera pouco e
  nunca segura o pedido); se a conta não tinha WhatsApp, o deste pedido fica
  nela, com o aviso embaixo do campo. O corpo do pedido (`createPublicOrder`)
  não mudou. O aviso de privacidade acima do botão diz isso para quem está
  logado (o pedido fica ligado à conta e aparece em Minha conta; o WhatsApp fica
  guardado nela, quando ela não tinha): não promete que os dados "vão só para a
  loja". O link da política abre em outra aba, para não perder o que foi digitado.
- **Reserva** (`public/menu/js/reservations-adapter.js` e `app.js`): o mesmo, em
  JS puro. `RESERVAS.account` lê o aviso, traz nome, WhatsApp e e-mail da conta
  para os campos vazios (uma leitura por visita, com prazo de 2,5 s) e avisa o
  `manageToken` **antes** de criar a reserva. Nunca rejeita: falhou, a reserva
  sai igual, só não aparece em Minha conta. O corpo da reserva não mudou. O
  `app.js` não supõe que `RESERVAS.account` existe (`contaDoSite`, nos dois
  usos): se o navegador juntar o `app.js` novo com o adaptador antigo (deploy
  pela metade, cache), o formulário de reserva liga do mesmo jeito.
- **Aviso de guarda de dados** de quem compra sem conta (PLANO §5), na sacola e
  na reserva: só com a chave da política ligada (e por isso `guest_registry`,
  no Engine, só liga depois dela).

### Laboratório

`next dev` sem `NEXT_PUBLIC_SITE_DADOS=engine` (a entrada `nicolini-site-publico`
e as demais de dados simulados): a conta é respondida **no próprio navegador**
e o repasse `/conta-api` nem é registrado, então nenhum clique chega a um
Engine. As contas simuladas ficam no `localStorage` (`nicolini:laboratorio:conta:…`).

- Painel "Laboratório": "A conta (simulada neste navegador)" entra com a conta
  de exemplo, cria uma conta nova vazia, sai e apaga tudo, e escolhe o que a
  conta responde (normal, muitas tentativas, Engine fora).
- As telas mostram, numa faixa do laboratório, o que o simulado aceita (o
  código no lugar do e-mail; a conta de exemplo). Nenhum e-mail sai.
- Pelo endereço, nas telas de conta: `?simular=desligada` (404),
  `?simular=cadastro-fechado`, `?simular=desafio` (Turnstile com a chave pública
  de teste da Cloudflare).

### Rodar contra um Engine de staging

Só com um Engine **de teste**, nunca o de produção (o padrão de
`NEXT_PUBLIC_ENGINE_URL`). O Engine precisa ter o recurso Clientes ligado para
a casa e aceitar a origem do site:

```bash
NEXT_PUBLIC_ENGINE_URL=http://127.0.0.1:<porta do Engine> \
NEXT_PUBLIC_ENGINE_CASA=<casa de teste> \
NEXT_PUBLIC_SITE_DADOS=engine \
NEXT_PUBLIC_SITE_URL=http://localhost:<porta do site> \
./node_modules/.bin/next dev --port <porta do site>
```

Com `NEXT_PUBLIC_SITE_DADOS=engine` o simulado sai e o repasse entra. As
variáveis entram no cache do Next: mudou o Engine ou a casa, o `.next` antigo
pode servir a resposta velha por até 60 s. O `/menu` servido pelo `next dev`
usa sempre o `engine-config.js` de produção; para a reserva contra o staging,
`node staging/serve.mjs` (repassa também `/conta-api`, com a casa pelo host;
com `ENGINE_STAGING_URL` em outra porta, o config do menu de teste passa a
apontar para esse mesmo Engine).
As entradas de `launch.json` para isso (`contas-site`, `contas-engine`) são da
trilha do Engine.

### Testes

- `npm run test:contas` (`scripts/testar-contas.mjs`, 115 checagens, sem rede de
  fora): a lógica pura (o e-mail conferido como no Engine; o 404 do Engine em
  `/me` vale como sem sessão e apaga o cookie de aviso), o adaptador do `/menu`
  num `node:vm` (o 404 do Engine apaga o aviso, o do próprio site não; o
  `app.js` não usa `RESERVAS.account` sem guarda) e um build próprio
  (`.next-teste-contas`) contra o Engine de mentira
  (`scripts/engine-de-mentira.mjs`, que responde pela conta: `conta` em `off`,
  `on` ou `erro`, o 500 só em `/account`): a conta **falhando** não barra
  matéria nem lista nova do Blog, vale como desligada, gera uma chamada só e
  volta sozinha passados os 15 s; recurso desligado dá 404 e ícone travado;
  ligado sem rebuild, as telas aparecem; o repasse leva corpo, origem, cookies,
  `Set-Cookie`, status e `Retry-After`; só as ações da lista passam, e sem a
  política nova no ar `signup` e `signup-confirm` são 404 do site sem chegar ao
  Engine; `/conta…` e `/conta-api` saem com `frame-ancestors 'none'` e o resto
  do site com a regra comum; as páginas que não são de conta não trazem
  `/conta-api` no script inicial; os rascunhos e as marcas do laboratório não
  entram no pacote. Leva perto de 3 minutos (espera a guarda de 15 s da falha
  e a revalidação de 60 s). O `tsconfig.json`, que o build do teste altera,
  volta ao que era logo depois do build, no fim e se o teste for interrompido.
- `testar-rotas.mjs` tem a seção "Conta de cliente" (os cabeçalhos, o repasse
  com 12 ou 14 ações conforme `politicaDeContasNoAr`, o `frame-ancestors 'none'`)
  e aceita o header com a conta ligada ou desligada, conforme o Engine do build.
- **Resultado em 07/12/2026, depois das correções da revisão, tudo repetido no
  código final:** `tsc` limpo; `testar-sacola` 27/27; `next build` PASS e
  `testar-rotas` 209/209 (Engine de mentira com a conta ligada); `testar-contas`
  115/115; `testar-blog` PASS na parte do Engine de mentira (o disjuntor da
  conta é outro, e o de produtos e blog segue como era). Com o Engine de staging
  desta trilha (`ENGINE_STAGING` e `STAGING_ENGINE` apontando para ele):
  `testar-pedidos` 4/4 com a casa pausada e 10/10 com a casa recebendo.
  **FAIL, igual na `main` (`cbb63c1`), não é desta trilha:** `testar-catalogo`
  21/29 (as 8 que falham esperam Pedidos apagado no build, e a `main` já tem
  Pedidos aceso; uma depende dos produtos do staging) e, na parte opcional do
  `testar-blog` contra o staging, 1 checagem (o bloco da home não traz a matéria
  que o teste escolhe, entre as matérias de teste que sobram lá). Por isso o
  `npm test` inteiro num comando só não fecha.
- **De ponta a ponta, no navegador:** `scripts/staging-checks/clientes-site.ts`,
  no repositório do Engine, abre este site (`next dev` contra o staging) e o
  menu de teste no Chrome e faz o caminho todo: criar conta com o código do
  e-mail capturado, entrar, encomenda e reserva com a conta aberta, Minha conta,
  compra sem conta, recuperar a senha, baixar os dados e apagar a conta; e, da
  revisão, Minha conta reconferindo a sessão ao voltar à aba, o recurso
  desligado no Engine valendo como "sem sessão" (o aviso apagado na sacola, no
  menu e em Minha conta) e o `app.js` novo do menu servido com o
  `reservations-adapter.js` da `main` (a reserva de quem não tem conta sai, sem
  erro de script). 15 de 15 em 07/12/2026, em 1440 px e 390 px. À parte, no
  laboratório com dados simulados (`/conta/criar?simular=desafio`, com o script
  da Cloudflare barrado e depois trocado por um arquivo sem `window.turnstile`):
  a tela mostra o aviso com "Tentar de novo", baixa outra vez e não envia sem a
  verificação.
- O `next build` do `npm test` lê o Engine de `NEXT_PUBLIC_ENGINE_URL`. Para
  não tocar a produção, aponte para um Engine local:
  `CONTA=on node scripts/engine-de-mentira.mjs <porta>` e
  `NEXT_PUBLIC_ENGINE_URL=http://127.0.0.1:<porta>` no build e no teste.

### Depende de Pedro

- Aprovar a política nova e os termos, fechando cada "A confirmar", e então
  ligar `politicaDeContasNoAr` (os quatro passos acima).
- Ligar o recurso Clientes da Nicolini no Engine e, lá, o envio de e-mail e as
  chaves do Turnstile (obrigatórias em produção). Até isso, o site no ar não
  muda em nada.
- Seguir a ordem das chaves manuais (acima): a política no site antes de
  `signupOpen` e de `guest_registry` no Engine.
- Decidir o merge na `main` (push na `main` publica) e a revisão de contexto limpo.

### Visto e não resolvido

- **404 com a moldura em dobro** (já era assim na `main`): um 404 nascido dentro
  de `app/(casa)` sai com dois headers e dois rodapés, porque `app/not-found.tsx`
  e `app/(casa)/layout.tsx` desenham a `Moldura` os dois. Aparece também em
  `/conta…` com o recurso desligado.
- O ícone de conta some no header curto das páginas com abertura e na barra do
  celular, como os outros ícones (desenho que já existia); o item está na gaveta.
- A política no ar diz que o site não pede telefone, e a sacola pede o WhatsApp
  (já era assim; PLANO §5 trata na política nova).
- Depois de entrar, a pessoa cai em Minha conta: não há "voltar para a sacola".
- **Sem `script-src`** nas telas da conta (revisão, achado 15): ficou adiado. Um
  script de terceiro comprometido agiria como o cliente em `/conta-api` (ler
  `me` e `history`, mudar o perfil); baixar os dados, trocar a senha e apagar
  pedem a senha. Entrou só o `frame-ancestors 'none'`. Por que não entrou: uma
  regra só em `/conta…` não cobre a ameaça (qualquer página do mesmo domínio
  alcança `/conta-api`), e uma regra no site inteiro precisa liberar os scripts
  embutidos do Next (`'unsafe-inline'`, ou `nonce` por resposta, que tira as
  páginas do cache estático) e pede uma conferência de todas as telas, com o
  `/menu`, o `pulso.js`, o YouTube e o mapa. É trabalho próprio, não um ajuste.
- "Sair" não limpa os "Pedidos feitos neste aparelho" do `localStorage` (é da
  sacola, anterior à conta): quem usa o mesmo navegador depois ainda os vê.
- O `/menu` e a sacola só reconferem a sessão ao abrir; a tela que reconfere ao
  voltar à aba é Minha conta.

## Next.js 16.4.5 — 30/11/2026

- **O que mudou:** `next` 16.4.3 → 16.4.5 (`package.json` e `package-lock.json`; só `next` e `@next/*`). Nenhum
  código. Acaba o aviso de segurança que parava o primeiro `next build` por agente. A 16.4.5 é a menor versão sem os
  sete advisories moderados do npm para a 16.4.3; a lista e o porquê estão no `docs/STATUS.md` do Restaurants Engine,
  seção "Next.js 16.4.5". O Engine subiu junto (`cd9a281`).
- **Teste velho corrigido:** `testar-rotas` usava `/produto/parmigiano-reggiano-24-meses` como produto que só existe no
  simulado, mas ele virou produto real. Agora usa um endereço que o Engine nunca aceita (`nunca--existe-no-catalogo`:
  o slug de produto não admite dois hífens seguidos).
- **Testes (16.4.5, com o Engine de staging na 3280):** `testar-sacola`, `next build`, `testar-rotas` 198/198 e
  `testar-pedidos` 4/4 PASS. Falham, iguais na 16.4.3 (rodados lado a lado sobre `e511513`), por causa do estado do
  staging e não do Next: `testar-catalogo` 21/29 (as 8 esperam Produtos e Pedidos desligados, ligados desde a
  demonstração de 12/11) e `testar-blog` 1 (na parte opcional contra o staging, a home não mostra a matéria que o
  teste escolhe, a primeira do índice de `bistro-teste`; a parte com o Engine de mentira passa toda).
- **No ar:** `19474fc` na `main` (deploy READY): `/`, `/bistro`, `/menu/`, `/a-loja`, `/rustichella` e
  `/sitemap.xml` 200.

## Audiência do site (Engine D-158) — 30/11/2026

O Engine mede o site sem cookie: páginas, origens, aparelho, tempo, rolagem,
tempo por seção e cliques. Aparece no painel em **Sites → Audiência**.

- **Script:** `app/layout.tsx` carrega `https://gestao.capilanocreative.com/pulso.js`
  (`data-casa` = `casaNoEngine`); no `next dev`, só com `NEXT_PUBLIC_ENGINE_URL`
  (um Engine de staging). O `/menu/` carrega o mesmo script no HTML dele, com
  `data-rotas="hash"`: cada tela `#/…` conta como página, e código de reserva vira `:id`.
- **Seções:** `data-secao` na home (abertura, departamentos, seleção da semana,
  tábua de frios, a loja, blog), no Bistrô e na abertura. Para medir uma seção
  nova, basta a marcação no HTML; `data-evento="nome"` dá nome fixo a um clique.
- **Fora da medição:** a lista de pedidos do aparelho e o link da equipe no recibo
  (`data-pulso-ignore`: o texto do link é o número do pedido).
- **Política de privacidade:** seção "Como contamos as visitas".
- **No ar:** `445bda2` na `main` (deploy READY); o script carrega e manda em
  produção. Até a Audiência da Nicolini ser ligada no Hub, o Engine responde 404
  e não grava nada.
- **Testes:** `npm test` passa 196 de 198 checagens; as 2 que falham conferem que
  `/produto/parmigiano-reggiano-24-meses` é simulado, mas o produto agora existe no
  catálogo real do Engine (o teste ficou velho, não é desta mudança).

## Páginas próprias (Engine D-157) — 29/11/2026

Páginas de texto e fotos escritas no painel do Engine, em **Sites → Páginas**
(feitas para os eventos privados: uma do Bistrô, uma do Empório; o conteúdo é
de Pedro). Cada página mora no endereço escolhido no painel (`/eventos-privados`,
`/bistro/eventos`…), fixo depois da primeira publicação.

- **Rotas:** `app/bistro/[...caminho]` (moldura e tema do Bistrô) e
  `app/(casa)/[...caminho]` (o resto, moldura do Empório), as duas por
  `src/paginas/rota-da-pagina.tsx`. Só pegam o que não é página fixa nem
  arquivo; página com o mesmo endereço de uma fixa (`/blog`, `/bistro`) nunca
  aparece. Endereço fora do índice de páginas (`indiceDePaginas`, cache
  compartilhado de 60 s) é 404 sem chamar o Engine; a página vem de
  `paginaDoSite` (uma leitura, `fetchBlogPage`), guardada por 60 s (ISR).
- **Tela:** `src/paginas/PaginaPropria.tsx` + `src/styles/pagina.css`. Abertura
  com a capa (foto larga com o título; vídeo abaixo do título), corpo com os
  blocos do Blog e, se a página tiver WhatsApp ligado, o botão no fim. No
  computador o botão também está na abertura; no celular há uma barra
  (`src/ui/BarraDoWhatsapp.tsx`) que aparece depois da abertura e some quando o
  botão do fim entra na tela. Nunca bolha flutuante: o botão flutuante da
  moldura (`.whatsapp-fab`) some nas páginas com WhatsApp e fica nas sem.
- **Galeria:** bloco novo do Blog (várias fotos), em páginas e matérias
  (`src/ui/Blocos.tsx`, grade em `blog.css` sem buraco: com 4, 7… fotos a
  primeira ocupa a linha no computador; no celular, número ímpar idem).
- **Cabeçalho do Bistrô em subpágina:** as âncoras da área (`#o-bistro`…) viram
  `/bistro#o-bistro` fora de `/bistro` (`hrefDaArea` em `src/menu-do-site.ts`).
- **Compartilhamento e sitemap:** capa em JPEG em `/capa/pagina/<caminho>`
  (`src/capa-em-jpeg.ts`, o mesmo do `/capa/<arquivo>`); páginas no ar entram no
  `sitemap.xml`.
- **SDK 0.9.0** em `src/engine/sdk-0.9.0` (galeria, `fetchBlogPage`,
  `fetchBlogPages`; desde 07/12/2026 a cópia é a `sdk-0.10.0`, com a conta de
  cliente). Testes: `testar-blog.mjs` cobre páginas (com o Engine de
  mentira em `scripts/engine-de-mentira.mjs`); ele e `testar-catalogo.mjs`
  repetem o `next build` uma vez quando o Next para pedindo o upgrade de
  segurança. Falhas que já existiam antes desta entrega, não destas páginas:
  `testar-rotas` (2: `/produto/parmigiano-reggiano-24-meses` virou produto
  real) e `testar-catalogo` (8: esperam Produtos e Pedidos desligados, ligados
  desde a demonstração de 12/11).

## `/menu`: preço próprio no menu de preço fixo — 28/11/2026

No cardápio de preço fixo, item com preço próprio (entrada, sobremesa, prato
infantil) mostra o valor na lista, na busca e no detalhe; sem preço próprio
continua "Incluso no almoço executivo" (com o suplemento, se houver). Valores
com centavos saem com duas casas (`R$ 119,90`). Tudo em `public/menu/js/app.js`.

## Estado em 11/11/2026 — vale sobre o histórico abaixo

- **No ar:** `https://www.emporionicolini.com.br` (com `www`). O domínio
  `nicolinigastronomia.com`, citado no histórico, não é o do site.
- **Repositório:** GitHub `nicolini-institucional`, **público**. Nada de segredo
  aqui; o site não tem segredo.
- **Next.js (App Router), React 19**, desde a branch `nicolini/site-novo`
  (antes Vite + React Router). Troca de casca, não reescrita: páginas,
  componentes, dados, classes e valores de CSS, mídia e `/menu/` ficaram iguais.
  As quatro páginas são estáticas (nenhuma função por visita).
- **Escopo autorizado mudou:** o plano em
  `Capilano Suite/plans/nicolini-site/` (SPEC, SPEC-SITE) autoriza blog,
  eventos, catálogo de produtos e pedido enviado pelo WhatsApp, **sem
  pagamento**, com dados e regras no Restaurants Engine. Pagamento, checkout,
  estoque e frete continuam fora. A conta de cliente ganhou plano próprio em
  06/12/2026 (`Capilano Suite/plans/engine-clientes/PLANO.md`; seção no topo).
- **`/rustichella` fica no site** (o evento de outubro passou, mas a landing
  vira um evento dentro de "Eventos"). `/bistro/rustichella` redireciona para ela.
- **Design do site (Etapa 2, 12/11/2026): entregue no laboratório, aguardando
  o aceite de Pedro.** Moldura nova (header do e-commerce, rodapé de cinco
  colunas) em todas as páginas, e as telas novas (Produtos, Blog, Eventos,
  sacola, recibo, privacidade) com dados simulados, **só no `next dev`**. No
  build de produção os módulos estão apagados: o site no ar continua com as
  quatro páginas. Detalhes, escolhas e aceite na seção
  [Design do site](#design-do-site-etapa-2-12112026).
- **Catálogo ligado ao Engine (Etapa 3, trilha `nicolini/site-catalogo`):**
  Produtos, categoria e produto leem do Engine pelo SDK (`src/engine/fonte.ts`),
  guardados por 60 s (ISR), com índice e categorias em cache compartilhado (404
  barato). Módulo desligado no Engine: as páginas dão 404 e o sitemap não traz
  produtos, sem deploy. O item no menu continua configuração (`modulos.produtos`
  em `src/menu-do-site.ts`) e acende na ativação. `NEXT_PUBLIC_SITE_DADOS=engine`
  faz o `next dev` ler o Engine em vez do simulado. Teste: `npm run test:catalogo`
  (precisa do staging em `ENGINE_STAGING`, padrão `http://127.0.0.1:3280`).
- **Sacola e pedido ligados ao Engine (Etapa 3):** a sacola, o envio e o recibo
  falam direto com o Engine pelo SDK (`src/engine/navegador.ts`), no navegador:
  nada roda no servidor do site, e o token do recibo vai no `#` e no corpo do
  `POST`. No build de produção continuam apagados (`modulos.pedidos`). Para o
  `next dev` ler o staging: `NEXT_PUBLIC_SITE_DADOS=engine`,
  `NEXT_PUBLIC_ENGINE_URL=http://127.0.0.1:3280` e
  `NEXT_PUBLIC_ENGINE_CASA=bistro-teste` (por exemplo num
  `.env.development.local`, que não se versiona), aberto em
  `http://127.0.0.1:5183` (a origem autorizada); com isso o painel do
  laboratório some. Teste: `npm run test:pedidos` (casa recebendo: ponta a
  ponta, clique duplo e reenvio, preço alterado, recibo; casa pausada: recusa).
- **WhatsApp do cliente obrigatório na sacola (21/11/2026, Pedro; Engine D-151):**
  o campo "Seu WhatsApp" vai no envio (`customerPhone`), com máscara brasileira
  enquanto se digita e a mesma regra do Engine para avisar antes de enviar
  (`src/sacola/telefone.ts`). A loja vê o número na encomenda e retoma o pedido
  mesmo que o cliente não mande a mensagem. Publicar só depois do Engine: o
  Engine anterior recusa o campo, e o novo recusa o envio sem ele.
- **Abertura em carrossel (24/11/2026, pedido de Pedro; Engine D-152):** a abertura da home lê do Engine
  (`/api/v1/public/restaurants/<casa>/site/hero`, guardada por 60 s em `src/engine/fonte.ts`, `aberturaDaHome`) as
  aberturas que a casa escolhe em Sites → Abertura do site: a de sempre (`default`, o vídeo e o texto de hoje) e fotos
  com sobretítulo, título com final em itálico, subtítulo e botão, na ordem do painel. Com uma só, a abertura de
  antes, sem nada a mais; com mais, `src/ui/Abertura.tsx`: troca suave a cada 7 s (para no mouse, no foco, com a aba
  escondida, depois da mão e com movimento reduzido), chevrons soltos nas laterais (somem no toque, onde se passa com
  o dedo) e bolinhas embaixo; `h1` só na primeira. Engine fora, sem a rota ou resposta estranha: a de sempre. No
  laboratório, duas fotos simuladas (`src/engine/simulado/servidor.ts`). CSS no fim de `src/styles/home.css`.
- **Departamentos na home (27/11/2026, pedido de Pedro; Engine D-154):** a seção "A casa tem muitos caminhos" lê do
  Engine (`/api/v1/public/restaurants/<casa>/site/home-departments`, guardada por 60 s em `src/engine/fonte.ts`,
  `departamentosDaHome`) os cartões que a casa escolhe em Sites → Departamentos na home: quais, em que ordem e com que
  foto (a própria do cartão ou a do departamento). `departments: null` é o padrão: todos os departamentos, como antes.
  A home só mostra escolhido que esteja entre as categorias no ar (nada de link para página vazia); com escolha e menos
  de 2 cartões (lista vazia do Engine, ou o filtro), a seção sai da home, sem cartão gigante nem os ocultos.
  Sem foto do Engine, o cartão usa a do balcão (`fotoDaCategoria`). A grade aceita de 2 a 7: no tablet, 4 numa linha
  e 7 em 4 + 3; no celular, o primeiro cartão ocupa duas linhas só com conta ímpar (`is-par`). Engine fora, sem a
  rota ou resposta estranha: todos. No laboratório, uma escolha simulada (4 departamentos, Vinhos com foto própria).
- **Assinatura da Capilano (16/11/2026, pedido de Pedro, enxugada no mesmo
  dia):** uma linha só, "Desenvolvido sob medida pela Capilano" ("Capilano" é
  link quieto para capilanocreative.com, sublinha ao passar o mouse), com o
  símbolo pequeno ao lado, na faixa legal do rodapé: na ponta direita só quando
  divide a linha com o texto legal (a partir de 960 px; Pedro, 17/11/2026: sozinha
  na linha, a ponta direita parecia torta), e à esquerda quando cai sozinha. O
  rodapé ganhou espaço embaixo (100 px) para o botão flutuante do WhatsApp não
  cobrir a última linha. Mesmo tamanho (10,5 px) e mesma translucidez (80%) do
  `/menu/` (`src/moldura/AssinaturaCapilano.tsx`), e como última linha do rodapé do
  cardápio e da visita no `/menu/`, como no Benatti: 10,5 px, translúcida,
  56 px abaixo do resto, alinhada à esquerda (`ASSINATURA` em
  `public/menu/js/app.js`, símbolo em `public/menu/assets/capilano.svg`). As
  telas da reserva ficam sem ela.
- **Home e menu suspenso do protótipo do e-commerce (19/11/2026, pedido do cliente; vale sobre DESIGN-BRIEF §7).** O
  protótipo é `nicolini-ecommerce-prototipo.vercel.app` (o mesmo pacote de `nicolini-website.vercel.app`, código em
  `~/Documents/nicolini-website`). Bistrô, header 1+, Blog, Eventos e pedido pelo WhatsApp não mudam.
  - Home (`src/paginas/Home.jsx`, fim de `src/styles/home.css`): a abertura em vídeo do site no ar (validada com o
    header 1+), "A casa tem muitos caminhos" com um cartão de foto por departamento do Engine (sem Produtos, os balcões
    sem link), a seleção da semana (destaques), a tábua de frios, o Blog e "A loja" em fundo escuro com o texto e as
    fotos de "A casa". Saíram a faixa escura dos balcões e o fechamento da fachada; a newsletter do protótipo não
    entrou (não há para onde mandar).
  - Menu suspenso (`MenuSuspenso` em `src/moldura/Cabecalho.tsx`): mouse parado 160 ms sobre um departamento abre a
    faixa escura com a descrição, as categorias de dentro e as origens com bandeira (até oito cada); sobre
    "Departamentos", todos numerados em duas colunas. Fecha 240 ms depois de sair, com Esc ou clique fora. Some no
    celular, onde a gaveta abre as categorias de cada departamento pela seta.
  - Categorias em dois níveis (Engine D-141, SDK 0.8.0): `/produtos/[categoria]` serve departamento e categoria de
    dentro; `/produtos/[departamento]/[pais]` filtra pela origem. Endereço que não está na lista guardada é 404 sem
    chamada ao Engine. A foto do departamento vem do Engine; sem ela, a do balcão.
  - A busca provisória lê até 15 páginas de 48 (720 produtos): o catálogo tem 513 desde 19/11/2026.
  - Produtos: os 513 do protótipo estão na casa desde 20/11/2026 (registro e scripts em `Site Nicolini/mockups/importacao-produtos`).
  - Corrigido junto (`92ae539`): na revalidação da home a Vercel renderiza o caminho como `/index`; o header tratava como
    outra página e mandava o header comum, e o navegador montava o da abertura (erro de hidratação #418 no console). Vinha
    do header 1+ e só aparecia depois da primeira revalidação, por isso o teste local (`next start`) não pega.
- **Header 1+ (19/11/2026, decisão de Pedro, vale sobre as escolhas 1 e 2 da seção Design do site).** Protótipo e
  histórico das hipóteses em `Site Nicolini/mockups/header` (LEIAME.md). Código: `src/moldura/Cabecalho.tsx`,
  `src/moldura/abertura.ts`, o fim de `src/styles/moldura-cabecalho.css` e `src/menu-do-site.ts`.
  - Nas páginas que abrem com foto ou vídeo inteiro (`paginasComAbertura`: `/`, `/bistro`, `/rustichella`) o header
    fica por cima da abertura (que ocupa a tela) e começa curto e sem fundo: logo, a casa, lupa e sacola. Depois de
    96 px de rolagem fica completo, e só volta a ser curto perto do topo (24 px). Nada some do lugar: a lupa vira a
    barra de busca, a casa desce para a linha de baixo e ganha a cor da área, os ícones entram ao lado da sacola e os
    setores surgem um a um. A lupa clicada no topo abre o header ali mesmo, com o cursor na busca (Esc ou clique fora
    devolvem). Sem animação com movimento reduzido. Nas outras páginas o header nasce completo, como antes.
  - A linha de baixo é de quem está na página: à esquerda, Departamentos e as categorias (Empório, Blog, Eventos) ou
    a navegação da área (Bistrô: O Bistrô · Cardápio · Reservas · Como chegar, com Cardápio e Reservas no `/menu/`;
    Rustichella: O jantar · Os convidados · O menu · Reservar). À direita, na cor da área, a casa toda, sempre igual
    (Empório · Bistrô · Eventos · Blog), com a parte atual sublinhada de ponta a ponta da palavra. No celular, o bloco
    da área vem primeiro no menu.
  - "Visite-nos ↗" (o mapa, em outra aba) no lugar do CEP, que a casa não vai ter; "Loja física" saiu da linha de
    baixo e segue no menu do celular e no rodapé. A tarja preta está desligada (`faixa` em `src/menu-do-site.ts`:
    'empurra' desce 5 s depois do header completo; 'flutuante' é uma pílula embaixo, com ✕).
  - O Blog entrou no menu (header e rodapé) e só aparece com ele ligado no Engine (`Moldura.tsx`, a mesma leitura
    guardada do índice do Blog): desligado, nenhuma página aponta para `/blog`.
- **Next.js 16.4.5 desde 30/11/2026** (seção no topo): o aviso de segurança da 16.4.3 acabou.
- Como rodar, onde fica cada coisa e as variáveis públicas: [`README.md`](README.md).

### Rotas e o que não pode quebrar (`next.config.ts`)

| Endereço | Resposta |
| --- | --- |
| `/menu/` | 200 com o app de `public/menu` (rewrite para `/menu/index.html`), **sem redirect**: o app usa `./css` e `./js` relativos |
| `/menu` | 308 → `/menu/` |
| `/menu-engine/api/v1/public/restaurants/nicolini` | repassado ao Engine (`NEXT_PUBLIC_ENGINE_URL`) |
| `/bistro/reservas` | 307 → `/menu/#/reserva` |
| `/bistro/menu` | 307 → `/menu/` |
| `/bistro/rustichella` | 308 → `/rustichella` |
| `/rustichella.html` (impresso, bio) | 308 → `/rustichella` |
| `/index.html` | 308 → `/` |
| `/Rustichella`, `/RUSTICHELLA`, `/Bistro`, `/A-Loja` (qualquer outra caixa) | 200 com a própria página (rewrite para o endereço em minúsculas; o canônico é o em minúsculas). Com barra final, primeiro 308 → sem a barra |
| `/Menu`, `/MENU` (sem barra, qualquer caixa) | 308 → `/menu/` |
| `/Menu/`, `/MENU/` (com barra, outra caixa) | 200 com o app de `public/menu` e os arquivos dele (`/MENU/css/…` por rewrite), sem redirect: um redirect para `/menu/` daria laço na Vercel |
| qualquer página com barra final (exceto `/menu/`) | 308 → sem a barra (nenhuma página com dois endereços). Caminho que começa com `//` ou `/\` não casa: seria redirect para fora do site |
| `/conta-api/<ação>` (as 14 ações da conta de cliente, D-162) | repassado ao Engine (`…/restaurants/<casa>/account/<ação>`), com os cookies. Fora da lista: 404 do site, sem chegar ao Engine. No laboratório com dados simulados o repasse não existe |
| `/conta`, `/conta/entrar`, `/conta/criar`, `/conta/recuperar` | 200 com o recurso Clientes ligado no Engine para a casa; desligado, 404 (muda sozinho em até 60 s, sem deploy) |
| `/<caminho>`, `/bistro/<caminho>` (página própria do Engine, D-157) | 200 com a página publicada (`app/(casa)/[...caminho]`, `app/bistro/[...caminho]`); fora do índice de páginas, 404 |
| endereço inexistente | 404 de verdade (`app/not-found.tsx`); antes caía na home. Desde 29/11/2026 passa pelas rotas de página própria, e o 404 sai desenhado no navegador (corpo do HTML vazio, como em `/blog/<slug>` e `/produto/<slug>`), com status 404 |

O redirect automático de barra do Next está desligado
(`skipTrailingSlashRedirect`) e o site faz os seus em `redirects()`, que na
Vercel viram regra de roteamento, não função. `public/menu` não se edita para
"consertar" barra.

**Caixa (12/11/2026).** Na Vercel as regras do `next.config.ts` casam **sem
diferenciar maiúsculas** (o `experimental.caseSensitiveRoutes` não chega ao
roteamento de lá; por isso saiu), mas os arquivos estáticos diferenciam. Um
redirect `/Rustichella → /rustichella` casaria também `/rustichella` e daria
laço. Por isso as páginas fixas em outra caixa abrem por rewrite (`afterFiles`,
só quando o endereço exato não existe) e cada regra é escrita com classes
(`[Rr][Uu]…`) para casar igual com e sem diferença de caixa. O `next start`
local também casa sem diferenciar, como a Vercel; o teste ainda simula os dois
casamentos sobre o `routes-manifest.json`.

**Teste do contrato:** `npm test --workspaces=false` (build + teste) ou, com
build pronto, `npm run test:rotas --workspaces=false`
(`scripts/testar-rotas.mjs`, Node puro). Sobe `next start` numa porta livre,
confere esta tabela, os cabeçalhos, o `robots.txt` e o `sitemap.xml`, simula o
roteamento da Vercel sobre o `routes-manifest.json` (com e sem diferença de
caixa, acusando laço) e
encerra. Mudou um endereço, mude a tabela e o teste juntos.

### Cabeçalhos e indexação

- Em todas as respostas: `X-Content-Type-Options: nosniff` e
  `Referrer-Policy: strict-origin-when-cross-origin`.
- Em build de produção (prévia, produção, `next start`):
  `Content-Security-Policy: frame-ancestors 'self'
  https://capilano-restaurant-engines.vercel.app
  https://gestao.capilanocreative.com http://127.0.0.1:3200
  http://localhost:3200 http://127.0.0.1:3299 http://localhost:3299`: o
  visualizador de sites do painel do Engine (endereço atual, o futuro
  `gestao.`, decisão de Pedro, e os laboratórios do painel, que embutem as
  prévias). No laboratório (`next dev`) não há restrição de quadros.
- Laboratório fora de `localhost`: `allowedDevOrigins` libera `127.0.0.1` e as
  faixas de rede local (`192.168.*.*`, `10.*.*.*`, `172.16–31.*.*`). Sem isso o
  `next dev` recusa os recursos de desenvolvimento e a página não hidrata no
  celular pelo Wi-Fi. O `next dev` recarrega sozinho quando o `next.config.ts`
  muda.
- Chave única `NEXT_PUBLIC_SITE_INDEXAVEL` (padrão: ligada, como sempre foi).
  Aceita só ausente, `true`, `1`, `false` ou `0`; outro valor derruba o build.
  Desligada: `<meta name="robots" content="noindex">` em todas as páginas e
  `X-Robots-Tag: noindex` em todas as respostas. O `robots.txt` nunca bloqueia
  a leitura; ligado, aponta o `sitemap.xml` (hoje só as quatro páginas fixas).
- Canônico em cada página, a partir de `NEXT_PUBLIC_SITE_URL`.
- O layout raiz **não chama o Engine** (SPEC-SITE §1.6): o menu vem de
  `src/menu-do-site.ts`. A moldura (header, rodapé, WhatsApp, painel da
  sacola) mora nos layouts de rota (`app/(casa)/layout.tsx`,
  `app/bistro/layout.tsx`, `app/rustichella/layout.tsx`). **Exceção (12/11/2026,
  pedido de Pedro):** as categorias do header (a linha de baixo, Departamentos e
  o menu do celular) vêm do Engine, pela mesma leitura de `/produtos`, guardada
  por 60 s e dividida por todas as páginas (`src/moldura/Moldura.tsx`). Por isso
  toda página com a moldura se refaz a cada 60 s; nenhuma roda função por
  visita (`testar-rotas` confere no manifesto). Engine fora: o header sai sem
  categorias e sem Departamentos, e a página não cai.
- Os módulos apagados não entram no sitemap (continua com as quatro páginas
  fixas). `/pedido` responde com `Referrer-Policy: no-referrer` (o token do
  recibo vai no `#`, que não sai do navegador, mas o cabeçalho fecha a porta).
- Conta de cliente (07/12/2026): `/conta/…` responde com
  `Referrer-Policy: no-referrer` e `X-Robots-Tag: noindex`, e fica fora do
  sitemap; o que o site responde sozinho em `/conta-api/…` leva ainda
  `Cache-Control: private, no-store` (as respostas repassadas já saem assim do
  Engine).

### Publicação da migração

- Sobem junto com a migração as mudanças de CSS, paralaxe e fichas dos
  convidados da Rustichella que já estavam na branch antes dela (commits
  `0d15290` e `6ed4c87`; o texto de exemplo ficou guardado em
  `nicolini/guardado-11-11` e não sobe).
- O `vercel.json` desta branch fixa `"framework": "nextjs"`. **Não troque o
  preset do projeto na Vercel** (hoje Vite) enquanto existirem as branches
  `claude/menu-v2` e `claude/menu-staging`: elas são Vite, sem `framework` no
  `vercel.json`, e passariam a falhar.
- As prévias do projeto exigem login da Vercel (proteção de deployment).

### CSS por área (`src/styles/`)

O antigo `src/styles.css` (2.894 linhas) foi recortado, sem mudar classe nem
valor. Os arquivos são importados em `app/layout.tsx` **nesta ordem, que é a
cascata** (a ordem do conteúdo no arquivo antigo). Cada um começa com uma
linha de comentário que diz de quais linhas veio; sem ela, a concatenação na
ordem abaixo é igual ao arquivo original.

1. `fontes.css` — `@font-face` das fontes servidas pelo site (novo; não fazia parte do `styles.css`)
2. `base.css` — tokens (`:root`), reset, tipografia, utilitários
3. `moldura-cabecalho.css` — header e navegação
4. `home.css` — hero, ritmo de seção, A casa, fotos da casa, balcões, blog (hero, ritmo, fotos e balcões também servem às outras páginas)
5. `moldura-rodape.css` — rodapé
6. `loja.css` — `/a-loja`
7. `responsivo.css` — media queries e movimento reduzido de tudo acima
8. `bistro.css` — tema `tema--bistro` e `/bistro`
9. `moldura-whatsapp.css` — botão flutuante do WhatsApp
10. `rustichella.css` — tema `tema--rustichella` e `/rustichella`

Áreas novas entram **no fim**, cada uma com arquivo próprio:

11. `componentes.css` — peças comuns das telas novas (botões, migalhas, foto, preço, quantidade, cartões, vazio, painel)
12. `produtos.css` — `/produtos`, categoria, produto, destaque e bloco vermelho da home
13. `blog.css` — `/blog`, categoria, matéria, `/eventos` e evento
14. `pagina.css` — páginas próprias (D-157), importado entre `blog.css` e `pedido.css`
15. `pedido.css` — sacola (painel e página), recibo e privacidade

Na trilha de design (12/11/2026) `moldura-cabecalho.css` e
`moldura-rodape.css` foram reescritos (header e rodapé do e-commerce), e
`responsivo.css` perdeu as regras do header e do rodapé antigos; os outros
arquivos de 1 a 10 seguem como vieram do `styles.css`, com ajustes pequenos.

### Fontes

Instrument Sans (normal 400–700, itálico 400–600) e Playfair Display (normal e
itálico 500–600), as mesmas famílias e faixas do antigo pedido ao Google, agora
em `src/fonts/` (woff2 variáveis de `@fontsource-variable` 5.3.0, latin e
latin-ext, licença OFL ao lado). Nenhuma das quatro páginas pede nada a
`fonts.googleapis.com`/`fonts.gstatic.com`; quem ainda pede é o iframe do mapa
do Google e o app `/menu/` (fora desta troca).

### Design do site (Etapa 2, 12/11/2026)

Trilha de design do plano (`Capilano Suite/plans/nicolini-site/DESIGN-BRIEF.md`),
na branch `nicolini/site-novo`, sobre `1cefd8c`. Base visual: o protótipo do
e-commerce (`~/Documents/nicolini-website`, referência, não fonte de CSS);
redação, abertura da home e acabamento do site no ar.

**Aceite de Pedro: pendente** (`NOT_RUN(Pedro)`). Registre aqui, nesta linha,
a data e o que foi aprovado ou pedido de volta. Capturas de cada tela e estado
(desktop 1440 e celular 390), com índice, entregues ao coordenador junto do
relatório da trilha.

**Módulos e chaves (`src/menu-do-site.ts`).** `modulos` diz o que está aceso:
Produtos, Blog, Eventos, Pedidos (sacola e recibo) e Privacidade valem
`laboratorio` (acesos no `next dev`, apagados no build de produção). Apagado:
página 404 estática, item fora do header e do rodapé, nenhum bloco na home,
nada no sitemap. Ligar um módulo na ativação (Etapa 3) é trocar o valor para
`true` e ligar a fonte em `src/engine/fonte.ts` e `src/engine/navegador.ts`,
que hoje lançam erro fora do laboratório. `pecasDeLoja` diz o que fazer com as
peças de loja completa (abaixo). `npm test` confere no build de produção que
nada disso vaza (404, links, peças travadas, marcas do simulado em
`.next/static` e `.next/server`, sitemap).

**Dados (`src/engine/`).** `sdk-0.7.0/` é cópia compilada do SDK público do
Engine (não editar; trocar pela versão nova quando o Engine mudar o contrato).
`simulado/` tem os dados de exemplo **no formato exato do SDK** e só existe no
laboratório (o `import` fica atrás de `process.env.NODE_ENV === 'development'`
escrito no próprio arquivo, para o build de produção cortar o código).
`fonte.ts` (servidor) e `navegador.ts` (sacola, envio, recibo) são o único
ponto que a Etapa 3 troca. `formato.ts` formata dinheiro, peso e datas.

**Laboratório (só `next dev`, `localhost:5183`).** Um botão
"Laboratório · dados simulados" no canto leva a todas as telas e estados e
escolhe o resultado do próximo envio da sacola. O endereço também serve:
`?sacola=cheia|com-avisos|vazia`, `?simular=normal|preco-mudou|item-saiu|pausada|limite|falha|nao-recebe`
na sacola, `?simular=vazio` nas listas, `?painel=sacola`. Recibos de exemplo:
`/pedido#rec1b0n0v0000001` (não enviado), `/pedido#rec1b0emandament` (em
atendimento), `/pedido#rec1b0zzzzzzzzzz` (não encontrado).

**Escolhas da trilha (para o aceite):**

1. **(Comportamento, CEP e casa revistos em 19/11/2026: ver "Header 1+" no topo.)**
   **Header — decisão de Pedro (12/11/2026), acima do DESIGN-BRIEF §8:** o do
   protótipo do e-commerce, como ele é. Busca, "Receba em"/CEP, conta,
   curtidos, Departamentos e a faixa de anúncio ficam **à vista e travados**:
   desativados (`aria-disabled`/`disabled`, título "Em breve"), sem link, sem
   rede, sem guardar nada. No celular: menu, logo e sacola, a busca embaixo e
   o menu escuro do e-commerce, com "Curtidos" e "Minha conta" travados.
   Newsletter e selos de pagamento, fora do header, seguem apagados. Pedro
   decide depois o que cada peça faz (cada uma pede spec).
   **Na demonstração de 12/11/2026 (pedido de Pedro)** Departamentos e a busca
   foram destravados. A busca é **provisória**: leva a `/busca?q=`, página
   estática e noindex (`app/(casa)/busca/page.tsx`) que filtra no navegador
   (`src/paginas/Busca.tsx`) o catálogo de `/busca/catalogo.json`, guardado por
   60 s (`catalogoParaBusca`, em `src/engine/fonte.ts`). Cada palavra é
   procurada no nome, na marca e na categoria, sem acento. Nenhuma pesquisa
   roda função nem chama o Engine. Na primeira versão a busca morava em
   `/produtos?busca=`: ler o endereço ali tirava `/produtos` do cache, e cada
   visita e cada pesquisa rodavam uma função. Pedro decide o destino da busca.
2. (Faixa desligada desde 19/11/2026.) Texto da faixa: "Empório e Bistrô em Caxias do Sul", no lugar do
   "Entrega grátis em Caxias do Sul" do protótipo (promessa que a casa não
   fez). Pedro escolhe a mensagem.
3. As categorias do header vêm do Engine desde 12/11/2026 (antes eram uma
   lista fixa que dava 404 nas que não existiam): as categorias com produto no
   ar, na ordem do painel (Site → Produtos → Categorias). A linha de baixo
   mostra as 5 primeiras (`CATEGORIAS_NA_LINHA`; nome longo encurta com
   reticências); Departamentos e o menu do celular mostram todas. Sem
   categoria no ar, a linha mostra só as páginas da casa e Loja física.
4. Header preso ao rolar no desktop, com sombra; no celular rola com a página,
   como no e-commerce.
5. Home: a abertura do site no ar (vídeo e textos, sem botão, como hoje),
   ocupando o resto da primeira tela abaixo do header. O bloco vermelho da
   tábua de frios (brief §7) usa o texto do protótipo e "Fale com a casa" no
   WhatsApp. Pedro o confirmou em 12/11/2026 e ele está no ar
   (`conteudoAConfirmar.tabuaDeFrios` em `src/menu-do-site.ts`). O item
   "Eventos" do menu, ao lado do Bistrô, também acendeu nesse dia
   (`modulos.eventos`). As duas matérias de exemplo do
   Blog da home saíram (não tinham página); o Blog volta com o módulo, com
   matérias reais. Contato e horários foram para o rodapé; o mapa fica em
   `/a-loja`.
6. Rodapé de cinco colunas do e-commerce, com os dados reais de `casa.js`.
7. Rustichella e Bistrô recebem só a moldura, na cor de cada tema. A
   Rustichella perdeu a navegação por âncoras que tinha no header antigo e
   guarda a largura de antes; o resto não mudou.
8. `/eventos/<slug>` de evento com página própria leva a ela (a Rustichella);
   matéria pedida por `/eventos/` vai para `/blog/`.
9. Produto por peso: o cartão diz "Vendido por peso", o preço é "o quilo" com
   "A partir de N g", a quantidade anda em gramas e o total sai com "≈".
10. Sacola: painel lateral (pelo ícone) e página `/sacola` com resumo e envio;
    no celular, uma barra presa embaixo com o total e "Enviar pedido". No
    navegador ficam só ids e quantidades.
11. Vídeo do YouTube: miniatura com botão; o player (youtube-nocookie) só
    entra no clique.
12. Vazios com o "N" da marca e um caminho de volta.
13. Fontes do site (Instrument Sans e Playfair); as do protótipo ficaram fora.

**Fica para depois:** ligar ao Engine, `revalidate`, sitemap a partir dos
índices e JSON-LD (Etapa 3); a função de cada peça travada; fotos de produto
em fundo neutro (os simulados usam fotos da casa).

## Histórico

**21/09/2026 — Reservas R2 publicadas e validadas** (código `5527fa3`,
deployment `dpl_8LHm4g1U7XVpdxHKhcJ9YEPixYW6`). Evidências e operação em
`Capilano Engines/restaurantes/docs/STATUS.md`.

**13/10/2026 — Skin de reservas publicada:** código
`ae7509ac3d47c3cd18b48408e7ce5d1ed102e0ab`, deployment
`dpl_FVf2ZeSsU4ndpVP4a7LaMuePPh5D` READY. `/menu/` e `/menu/js/app.js`
responderam HTTP 200 e servem o campo WhatsApp obrigatório, orientação de DDD ou
+código do país e validação sintática igual à do Engine. O request preserva
`phone.trim()`. O e-mail opcional da Nicolini foi habilitado no backend;
reservas online seguem desativadas, sem janelas reais, em modo manual com
chegadas 19:30/21:00. A skin espelha a fonte do web app. Playwright com API
simulada local passou em desktop/mobile: entradas inválidas, contatos
brasileiro/internacional, e-mail vazio/preenchido/oculto, recibo pendente e gestão
pelo link privado. Build passou em exportação de `main` com a skin, excluindo
alterações concorrentes de Rustichella/Bistrô/CSS. O Engine passou em dois testes
de navegador na produção (fluxo manual e falha de catálogo), usando restaurantes
fictícios próprios, arquivados ao final. Envio de convites e upload aguardam credenciais; push no aparelho aguarda
validação. A abertura de reservas Nicolini depende dos dias/horários reais
e do aceite, sem tornar os provedores um gate artificial dessa jornada. Aceite: `NOT_RUN(Pedro)`.

**Histórico R1, anterior à R2 acima:** integração de `public/menu`
recuperada de `78c7b0b` sobre a publicação Rustichella `9a2fd92`. Novo código
`e1188ec`, deployment promovido `dpl_DmTbLPFKVoed3F9qgw4DsDdK3ZZJ`.
Playwright de produção 5 PASS, incluindo confirmação, agenda, remarcação e
cancelamento em restaurante fictício isolado/arquivado. Nicolini permanece com
reservas online fechadas até cadastrar mesas e horários reais. Textos/estética
publicados da Rustichella e links Bistrô → WhatsApp preservados; alterações locais
de paralaxe/CSS de outra frente intactas e fora desta publicação. O candidato
antigo `dpl_9eqLtHLc31fHTPpPt7rYr7B7rjC7` não foi promovido.
Evidências completas em `Capilano Engines/restaurantes/docs/STATUS.md`.

**Rotas públicas:** `/` é Empório; `/bistro` é a vitrine; `/menu/` reúne cardápio
e reservas. `/bistro/menu` abre `/menu/`; `/bistro/reservas` abre diretamente
`/menu/#/reserva`. Links existentes da vitrine continuam no WhatsApp. O domínio
provável `nicolinigastronomia.com` depende de confirmação do cliente: não foi
conectado nem alterado DNS. A mesma estrutura de caminhos funcionará nele;
ao conectar, liberar somente as origens definitivas no CORS do engine.

> Leia antes o [`README.md`](../../README.md) da raiz. Este arquivo é o contexto
> detalhado do app `apps/institucional`.

## O que é

Presença pública da **loja física** da Nicolini. É a experiência mais editorial e
cinematográfica da marca — a casa, os balcões, o repertório e a visita. Até
11/11/2026 era só isso, sem departamentos comerciais, busca, CEP, conta,
carrinho ou checkout; o plano do site acrescenta blog, eventos, produtos e
pedido sem pagamento (ver o estado no topo).

**Papel estratégico:** é o site que responde por "Nicolini" na internet. O
protótipo do e-commerce deixou de ser produto a construir: é a base do design
do site novo (SPEC D21).

**Versionamento/publicação (21/09/2026):** este app, incluindo o `/menu`
integrado em `public/menu`, possui seu próprio Git local e o repositório GitHub
`pinotnoirpeter1971/nicolini-institucional` (hoje **público**; ver o estado de 11/11 no topo). O alias publicado na Vercel
é a referência operacional até que uma mudança seja validada e promovida.
E-commerce e `apps/webapp-bistro` não entram no índice.

**Publicação Git comprovada (21/09/2026):** o commit inicial `0fe4bf3`
disparou a produção Vercel `dpl_FCVBqk44EsFURt9x9ThYSm8Jc2jG`; o alias
`https://nicolini-institucional.vercel.app` e as rotas `/menu/`,
`/menu/js/app.js` e o logo do menu responderam HTTP 200. A rota estática está
no ar, mas o DTO publicado do Engine, acessado via `/menu-engine`, recebe 302
para o Vercel SSO do Preview do Engine. Logo, a jornada real de cardápio segue
**BLOQUEADA por proteção externa**, sem retorno aos fixtures, até a validação
autenticada do Engine.

**Reteste browser autenticado (21/09/2026):** uma sessão Safari já autenticada
na Vercel abriu diretamente o Preview do Engine e recebeu o DTO publicado da
Nicolini. Porém, no alias público do institucional, `/menu/` exibiu o estado
honesto “Cardápio indisponível — Protected deployment”. A autenticação não é
repassada pelo rewrite interprojeto `/menu-engine`; portanto, login na Vercel
por si só não fecha o gate público. Não reduzir a Deployment Protection nem
introduzir segredo no cliente sem decisão explícita.

**Integração Production (21/09/2026):** o Engine foi promovido no alias
`https://capilano-restaurant-engines.vercel.app` após `/login` e o DTO público
da Nicolini responderem HTTP 200. O rewrite `/menu-engine` e a configuração de
preview deste app passaram a apontar para esse alias Production, substituindo
o candidato protegido por Vercel SSO.

## O que vive dentro deste app

Um único projeto (Next desde 11/11/2026; antes React/Vite) com quatro frentes:

| Rota | O que é |
|---|---|
| `/` | **Home institucional:** hero em vídeo, "A casa", galeria decorativa, tarja de origem, cinco balcões, Blog Nicolini, encerramento de visita. |
| `/a-loja` | Página utilitária: endereço, horários, contato, fotos, mapa. |
| `/bistro` | **Site do Bistrô** — a *vitrine*: apresentação, ambiente, galeria, contato. Não confundir com o **web app** de cardápio/reservas (`apps/webapp-bistro`), que é outra coisa. |
| `/produtos`, `/produtos/<categoria>`, `/produto/<slug>`, `/blog`, `/blog/categoria/<slug>`, `/blog/<slug>`, `/eventos`, `/eventos/<slug>`, `/sacola`, `/pedido`, `/politica-de-privacidade` | Telas do plano do site (12/11/2026). **Só no laboratório** até a ativação; no build de produção, 404. Ver Design do site no topo. |
| `/rustichella` e `/bistro/rustichella` | **Landing do evento** jantar Bistrô Nicolini × Rustichella d'Abruzzo. Formato landing page. A URL curta `/rustichella` é de propósito: vai na bio do Instagram e no impresso. O evento tem data, preço e canal de reserva próprios. O evento passou, mas a landing **fica** no site (decisão de 11/11): vira um evento dentro de "Eventos". `/bistro/rustichella` redireciona para `/rustichella`. |

## Dados — cada fonte tem seu arquivo, de propósito

- `src/data/casa.js` — **fonte única** do Empório: endereço, telefone, CNPJ,
  razão social, horários. Dados de registros públicos (Receita/ReceitaWS),
  **confirmar antes de publicar**.
- `src/data/bistro.js` — fonte única do Bistrô. Endereço vem de `casa.js` (mesmo
  prédio, mezanino); telefone/WhatsApp e horários são provisórios.
- `src/data/rustichella.js` — fonte única da landing do evento. **Não** se mistura
  com `bistro.js`: o jantar é temporário.

## Componentes e páginas

- `app/` — as rotas do Next; cada `page.tsx` só aponta para a página em `src/paginas/` e declara os metadados. As páginas da casa ficam no grupo `app/(casa)/` (mesma moldura); `bistro/` e `rustichella/` têm layout próprio, com o tema.
- `src/paginas/` — `Home.jsx`, `Loja.jsx`, `Bistro.jsx`, `Rustichella.jsx`, `Produtos.tsx`, `Blog.tsx` (a pasta saiu de `src/pages/` porque o Next trataria esse nome como roteador antigo).
- `src/moldura/` — header, rodapé, peças travadas (`Guardadas.tsx`) e o que a moldura hospeda (painel da sacola, laboratório).
- `src/ui/` — peças das telas novas (foto, preço, quantidade, cartões, vídeo, blocos da matéria, "ver mais").
- `src/sacola/` — a sacola (armazém no navegador, painel, página) e o recibo.
- `src/engine/` — o SDK copiado, o simulado e a fonte (ver Design do site).
- `src/laboratorio/` — o painel do laboratório (só `next dev`).
- `src/menu-do-site.ts` — módulos, peças de loja e itens do menu.
- `src/components/` — `Balcoes.jsx`, `CasaFotos.jsx`,
  `GaleriaBistro.jsx`, `Reveal.jsx`, `Icons.jsx` (o `Layout.jsx` saiu: a
  moldura foi para `src/moldura/`).
- `src/styles/` — CSS por área, inclusive os temas `tema--bistro` e `tema--rustichella` (ordem no topo deste arquivo).
- `public/media/` — `bistro/`, `bistro/galeria/`, `blog/`, `loja/`, `rustichella/`.

## Conteúdo e fotografia

O site está no ar com estes textos e fotos. Endereço, CNPJ e razão social vêm
de registros públicos; horários, telefone e WhatsApp do Bistrô seguem
marcados como provisórios em `src/data/`. Pedro edita no ar, e a troca do
conteúdo fixo pela entrega da casa do Engine não é desta frente. Na landing
`/rustichella`, o que ainda é provisório está marcado `// MOCKUP` e `CONFIRMAR`
em `src/data/rustichella.js` (preço "R$ 000", nota de pagamento, modo de
serviço, horário de chegada). O Blog agora é rota própria (`/blog`), acesa
só no laboratório até a ativação; a seção de Blog da home aparece com ele.

**Atualização editorial (21/09/2026):** o primeiro parágrafo abaixo do título em
`/rustichella` e `/bistro/rustichella` foi atualizado para o texto aprovado pelo
cliente: “Um dos pastifícios mais renomados da Itália chegará a Caxias do Sul,
trazendo a proprietária Stefania juntamente de seu Chef estrelado Emmanuel di
Liddo, marcando três noites inesquecíveis com a mais alta gastronomia no Bistrô
Nicolini.”

**Ajuste visual (21/09/2026):** a caixa do primeiro parágrafo do hero de
`/rustichella` foi ampliada de `46ch` para `64ch`, mantendo a limitação natural
do container em telas estreitas. O hero também passou a usar a mesma paralaxe
contida do Bistrô, com movimento apenas na foto, `requestAnimationFrame` e
respeito a `prefers-reduced-motion`; texto, logos e links permanecem estáticos.

## Relação com os outros apps

- Mesma marca do e-commerce, **arquitetura diferente**. O institucional não
  precisa de estrutura de loja; o e-commerce não é molde dele.
- O e-commerce **poderá herdar** voz, blocos editoriais e fundamentos visuais
  daqui no futuro — sem obrigação de ficarem idênticos.
- Direção visual, diagnóstico e plano detalhados:
  [`docs/DIRECAO_E_PLANO_INSTITUCIONAL.md`](../../docs/DIRECAO_E_PLANO_INSTITUCIONAL.md).
  Itens só valem como aprovados se marcados como **direção aprovada** lá.

## Limites

- Catálogo e pedido sem pagamento estão autorizados pelo plano em
  `Capilano Suite/plans/nicolini-site/` (11/11/2026), com dados e regras no
  Engine. Pagamento, checkout e busca pública continuam fora.
- Não redesenhar o e-commerce a partir daqui.

## Rodar

Ver [`README.md`](README.md): `npm ci --workspaces=false`, `npm run dev`
(laboratório em 5183, aberto na rede), `npm run build`.
