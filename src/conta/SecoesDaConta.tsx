'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Arrow } from '../components/Icons';
import { RestaurantsAccountError, apagarConta, baixarDados, corrigirConta, trocarSenha, type AccountConfigData, type AccountData } from '../engine/conta';
import { mascararTelefone, telefoneValido } from '../sacola/telefone';
import { esquecerAviso } from './aviso';
import { CampoDeSenha, Feito, Recusado, useFocoDepois } from './Campos';
import { AvisoDoLaboratorio } from './laboratorio';
import { recusaDe, type Recusa } from './mensagens';

/*
 * As seções de Minha conta que mudam alguma coisa: os dados, as novidades, a
 * senha e "seus dados na casa" (baixar e apagar). Cada uma fala com o Engine
 * por conta própria e avisa quem a mostra (`aoMudar`, `semSessao`).
 */

type Comum = {
  /** A sessão acabou no meio do caminho (401), ou a casa desligou a conta (404): a tela limpa tudo e leva a /conta/entrar. */
  semSessao: () => void;
};

function tratar(falha: unknown, semSessao: () => void): Recusa | null {
  const r = recusaDe(falha);
  /* 404: a casa não tem mais a conta. O Engine não apaga o cookie de aviso nessa resposta; a tela apaga. */
  const semConta = falha instanceof RestaurantsAccountError && falha.status === 404;
  if (semConta) esquecerAviso();
  if (r.motivo === 'session' || semConta) {
    semSessao();
    return null;
  }
  return r;
}

/* ── Seus dados ───────────────────────────────────────────────────────────── */

export function SeusDados({ conta, aoMudar, semSessao }: Comum & { conta: AccountData; aoMudar: (conta: AccountData) => void }) {
  const [nome, setNome] = useState(conta.name);
  const [telefone, setTelefone] = useState(conta.phone ? mascararTelefone(conta.phone) : '');
  const [erros, setErros] = useState<{ nome?: string; telefone?: string }>({});
  const [salvando, setSalvando] = useState(false);
  const [recusa, setRecusa] = useState<Recusa | null>(null);
  const [salvo, setSalvo] = useState(false);
  const campoNome = useRef<HTMLInputElement>(null);
  const campoTelefone = useRef<HTMLInputElement>(null);
  const focarDepois = useFocoDepois();

  const guardado = conta.phone ? mascararTelefone(conta.phone) : '';
  const mudou = nome.trim() !== conta.name || mascararTelefone(telefone).trim() !== guardado;

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (salvando || !mudou) return;
    const novo: typeof erros = {};
    const n = nome.trim();
    if (n.length < 2) novo.nome = 'Escreva o seu nome.';
    else if (n.length > 120) novo.nome = 'Use até 120 caracteres.';
    if (telefone.trim() && !telefoneValido(telefone)) novo.telefone = 'Confira o número: use o DDD e o número do WhatsApp, como (54) 99999-9999.';
    setErros(novo);
    if (novo.nome) campoNome.current?.focus();
    else if (novo.telefone) campoTelefone.current?.focus();
    if (novo.nome || novo.telefone) return;
    setRecusa(null);
    setSalvo(false);
    /* Os campos desabilitam enquanto salva e perdem o foco: quem salvou com Enter volta para o campo em que estava. */
    const ativo = document.activeElement;
    const antes = ativo === campoTelefone.current ? campoTelefone : ativo === campoNome.current ? campoNome : null;
    setSalvando(true);
    try {
      const nova = await corrigirConta({
        ...(n !== conta.name ? { name: n } : {}),
        ...(mascararTelefone(telefone).trim() !== guardado ? { phone: telefone.trim() || null } : {}),
      });
      aoMudar(nova);
      setNome(nova.name);
      setTelefone(nova.phone ? mascararTelefone(nova.phone) : '');
      setSalvo(true);
    } catch (falha) {
      setRecusa(tratar(falha, semSessao));
    } finally {
      setSalvando(false);
      if (antes) focarDepois(antes);
    }
  }

  return (
    <section className="conta__secao" aria-labelledby="conta-dados">
      <h2 className="conta__titulo" id="conta-dados">
        Seus dados
      </h2>
      <form className="conta__form" method="post" onSubmit={salvar} noValidate>
        <Recusado recusa={recusa} />
        <fieldset className="conta__campos" disabled={salvando}>
          <legend className="sr-only">Nome e WhatsApp</legend>
          <div className={`campo ${erros.nome ? 'is-erro' : ''}`}>
            <label htmlFor="conta-nome">Seu nome</label>
            <input
              id="conta-nome"
              ref={campoNome}
              name="nome"
              value={nome}
              onChange={(e) => {
                setNome(e.target.value);
                setSalvo(false);
              }}
              autoComplete="name"
              maxLength={120}
              aria-invalid={Boolean(erros.nome)}
              aria-describedby={erros.nome ? 'conta-nome-erro' : undefined}
              required
            />
            {erros.nome && (
              <p className="campo__erro" id="conta-nome-erro">
                {erros.nome}
              </p>
            )}
          </div>
          <div className={`campo ${erros.telefone ? 'is-erro' : ''}`}>
            <label htmlFor="conta-telefone">
              Seu WhatsApp <span>(opcional)</span>
            </label>
            <input
              id="conta-telefone"
              ref={campoTelefone}
              name="telefone"
              type="tel"
              inputMode="tel"
              value={telefone}
              onChange={(e) => {
                setTelefone(e.target.value);
                setSalvo(false);
              }}
              onBlur={(e) => setTelefone(mascararTelefone(e.target.value))}
              autoComplete="tel"
              placeholder="(54) 99999-9999"
              maxLength={32}
              aria-invalid={Boolean(erros.telefone)}
              aria-describedby={`conta-telefone-ajuda${erros.telefone ? ' conta-telefone-erro' : ''}`}
            />
            <p className="campo__ajuda" id="conta-telefone-ajuda">
              Já vem preenchido na sacola e na reserva. Deixe em branco para apagar.
            </p>
            {erros.telefone && (
              <p className="campo__erro" id="conta-telefone-erro">
                {erros.telefone}
              </p>
            )}
          </div>
        </fieldset>
        <dl className="conta__fixo">
          <dt>E-mail da conta</dt>
          <dd>{conta.email}</dd>
        </dl>
        {salvo && <Feito>Dados salvos.</Feito>}
        <button type="submit" className="botao botao--escuro botao--largo" disabled={salvando || !mudou} aria-busy={salvando}>
          {salvando ? 'Salvando…' : 'Salvar'} <Arrow />
        </button>
      </form>
    </section>
  );
}

/* ── Novidades ────────────────────────────────────────────────────────────── */

export function Novidades({ conta, aoMudar, semSessao }: Comum & { conta: AccountData; aoMudar: (conta: AccountData) => void }) {
  const [salvando, setSalvando] = useState(false);
  const [recusa, setRecusa] = useState<Recusa | null>(null);
  const [salvo, setSalvo] = useState<string | null>(null);

  async function mudar(quer: boolean) {
    if (salvando) return;
    setRecusa(null);
    setSalvo(null);
    setSalvando(true);
    try {
      aoMudar(await corrigirConta({ marketing: quer }));
      setSalvo(quer ? 'Combinado: você vai receber as novidades da casa.' : 'Combinado: não mandamos mais novidades.');
    } catch (falha) {
      setRecusa(tratar(falha, semSessao));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section className="conta__secao" aria-labelledby="conta-novidades">
      <h2 className="conta__titulo" id="conta-novidades">
        Novidades
      </h2>
      <Recusado recusa={recusa} />
      <label className="conta__marcar">
        {/* Sem `disabled` enquanto salva: o foco de quem usa o teclado ficaria perdido. `mudar` ignora o segundo clique. */}
        <input type="checkbox" name="novidades" checked={conta.marketing} onChange={(e) => mudar(e.target.checked)} aria-busy={salvando} />
        <span>
          Quero receber novidades da Nicolini por <span className="conta__junto">e-mail</span>. <small>Só mandamos com a sua autorização, e você pode desmarcar quando quiser.</small>
        </span>
      </label>
      {salvo && <Feito>{salvo}</Feito>}
    </section>
  );
}

/* ── Senha ────────────────────────────────────────────────────────────────── */

export function Senha({ email, limites, semSessao }: Comum & { email: string; limites: AccountConfigData['limits'] }) {
  const [aberta, setAberta] = useState(false);
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [erros, setErros] = useState<{ atual?: string; nova?: string }>({});
  const [salvando, setSalvando] = useState(false);
  const [recusa, setRecusa] = useState<Recusa | null>(null);
  const [trocada, setTrocada] = useState(false);
  const campoAtual = useRef<HTMLInputElement>(null);
  const campoNova = useRef<HTMLInputElement>(null);
  const botaoAbrir = useRef<HTMLButtonElement>(null);
  const focarDepois = useFocoDepois();

  function fechar() {
    setAtual('');
    setNova('');
    setErros({});
    setRecusa(null);
    setAberta(false);
    focarDepois(botaoAbrir);
  }

  async function trocar(e: FormEvent) {
    e.preventDefault();
    if (salvando) return;
    const novo: typeof erros = {};
    if (!atual) novo.atual = 'Escreva a senha de hoje.';
    if (nova.length < limites.passwordMin) novo.nova = `A senha nova precisa ter pelo menos ${limites.passwordMin} caracteres.`;
    else if (nova.length > limites.passwordMax) novo.nova = `Use até ${limites.passwordMax} caracteres.`;
    setErros(novo);
    if (novo.atual) campoAtual.current?.focus();
    else if (novo.nova) campoNova.current?.focus();
    if (novo.atual || novo.nova) return;
    setRecusa(null);
    setSalvando(true);
    try {
      await trocarSenha(atual, nova);
      fechar();
      setTrocada(true);
    } catch (falha) {
      const r = tratar(falha, semSessao);
      if (r?.motivo === 'invalid_credentials') {
        setErros({ atual: 'A senha de hoje não confere.' });
        focarDepois(campoAtual, true);
      } else if (r?.motivo === 'weak_password') {
        setErros({ nova: r.texto });
        focarDepois(campoNova, true);
      } else setRecusa(r);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section className="conta__secao" aria-labelledby="conta-senha">
      <h2 className="conta__titulo" id="conta-senha">
        Senha
      </h2>
      {trocada && <Feito>Senha trocada. A conta saiu dos outros aparelhos.</Feito>}
      {!aberta ? (
        <button
          type="button"
          className="link"
          ref={botaoAbrir}
          onClick={() => {
            setTrocada(false);
            setAberta(true);
            focarDepois(campoAtual);
          }}
        >
          Trocar a senha <Arrow />
        </button>
      ) : (
        <form className="conta__form" method="post" onSubmit={trocar} noValidate>
          {AvisoDoLaboratorio && <AvisoDoLaboratorio lugar="senha" />}
          <Recusado recusa={recusa} />
          <fieldset className="conta__campos" disabled={salvando}>
            <legend className="sr-only">Trocar a senha</legend>
            {/* Para o gerenciador de senhas saber de qual conta é a senha. */}
            <input className="sr-only" type="email" name="email" autoComplete="email" value={email} readOnly tabIndex={-1} aria-hidden="true" />
            <CampoDeSenha id="conta-senha-atual" rotulo="Senha de hoje" valor={atual} onChange={setAtual} autoComplete="current-password" erro={erros.atual} refCampo={campoAtual} />
            <CampoDeSenha
              id="conta-senha-nova"
              rotulo="Senha nova"
              valor={nova}
              onChange={setNova}
              autoComplete="new-password"
              erro={erros.nova}
              ajuda={`Pelo menos ${limites.passwordMin} caracteres. Ao trocar, a conta sai dos outros aparelhos.`}
              max={limites.passwordMax}
              refCampo={campoNova}
            />
          </fieldset>
          <div className="conta__botoes">
            <button type="submit" className="botao botao--escuro" disabled={salvando} aria-busy={salvando}>
              {salvando ? 'Trocando…' : 'Trocar a senha'} <Arrow />
            </button>
            <button type="button" className="conta__inline" onClick={fechar} disabled={salvando}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

/* ── Seus dados na casa: baixar e apagar ──────────────────────────────────── */

/* Baixar e apagar pedem a senha digitada na hora. */
function ComSenha({
  id,
  acao,
  fazendo,
  perigo = false,
  executar,
  cancelar,
  semSessao,
  children,
}: Comum & { id: string; acao: string; fazendo: string; perigo?: boolean; executar: (senha: string) => Promise<void>; cancelar: () => void; children: ReactNode }) {
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string>();
  const [ocupado, setOcupado] = useState(false);
  const [recusa, setRecusa] = useState<Recusa | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const focarDepois = useFocoDepois();

  /* Abriu: o foco vai para a senha (o botão que abriu saiu da tela). */
  useEffect(() => campo.current?.focus(), []);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (ocupado) return;
    setErro(senha ? undefined : 'Escreva a sua senha para confirmar.');
    if (!senha) {
      campo.current?.focus();
      return;
    }
    setRecusa(null);
    setOcupado(true);
    try {
      await executar(senha);
      setSenha('');
    } catch (falha) {
      const r = tratar(falha, semSessao);
      if (r?.motivo === 'invalid_credentials') {
        setErro('A senha não confere.');
        focarDepois(campo, true);
      } else setRecusa(r);
      setOcupado(false);
    }
  }

  return (
    <form className="conta__form conta__confirmar" method="post" onSubmit={enviar} noValidate>
      {children}
      {AvisoDoLaboratorio && <AvisoDoLaboratorio lugar="senha" />}
      <Recusado recusa={recusa} />
      <fieldset className="conta__campos" disabled={ocupado}>
        <legend className="sr-only">Confirme com a sua senha</legend>
        <CampoDeSenha id={id} rotulo="Sua senha, para confirmar" valor={senha} onChange={setSenha} autoComplete="current-password" erro={erro} refCampo={campo} />
      </fieldset>
      <div className="conta__botoes">
        <button type="submit" className={`botao ${perigo ? 'botao--marca' : 'botao--escuro'}`} disabled={ocupado} aria-busy={ocupado}>
          {ocupado ? fazendo : acao} <Arrow />
        </button>
        <button type="button" className="conta__inline" onClick={cancelar} disabled={ocupado}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

function baixarArquivo(nome: string, dados: unknown) {
  const endereco = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = endereco;
  link.download = nome;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(endereco), 1000);
}

export function SeusDadosNaCasa({ aoApagar, semSessao }: Comum & { aoApagar: () => void }) {
  const [aberto, setAberto] = useState<'nada' | 'baixar' | 'apagar'>('nada');
  const [baixado, setBaixado] = useState(false);
  const botaoBaixar = useRef<HTMLButtonElement>(null);
  const botaoApagar = useRef<HTMLButtonElement>(null);
  const focarDepois = useFocoDepois();

  /* Fechou: o foco volta para o botão que tinha aberto. */
  function fechar(de: 'baixar' | 'apagar') {
    setAberto('nada');
    focarDepois(de === 'baixar' ? botaoBaixar : botaoApagar);
  }

  return (
    <section className="conta__secao" aria-labelledby="conta-na-casa">
      <h2 className="conta__titulo" id="conta-na-casa">
        Seus dados na casa
      </h2>
      <p className="conta__texto">Você pode levar uma cópia do que a conta guarda, ou apagar a conta quando quiser.</p>
      {baixado && <Feito>O arquivo com os seus dados foi baixado.</Feito>}

      {aberto === 'nada' && (
        <div className="conta__opcoes">
          <button
            type="button"
            className="link"
            ref={botaoBaixar}
            onClick={() => {
              setBaixado(false);
              setAberto('baixar');
            }}
          >
            Baixar meus dados <Arrow />
          </button>
          <button type="button" className="link conta__perigo" ref={botaoApagar} onClick={() => setAberto('apagar')}>
            Apagar minha conta <Arrow />
          </button>
        </div>
      )}

      {aberto === 'baixar' && (
        <ComSenha
          id="conta-baixar-senha"
          acao="Baixar o arquivo"
          fazendo="Preparando…"
          semSessao={semSessao}
          cancelar={() => fechar('baixar')}
          executar={async (senha) => {
            const dados = await baixarDados(senha);
            baixarArquivo(`nicolini-meus-dados-${dados.exportedAt.slice(0, 10)}.json`, dados);
            setBaixado(true);
            fechar('baixar');
          }}
        >
          <p className="conta__texto">
            <b>Baixar meus dados.</b> Um arquivo (.json) com os seus dados, as encomendas e as reservas da conta.
          </p>
        </ComSenha>
      )}

      {aberto === 'apagar' && (
        <ComSenha
          id="conta-apagar-senha"
          acao="Apagar a conta de vez"
          fazendo="Apagando…"
          perigo
          semSessao={semSessao}
          cancelar={() => fechar('apagar')}
          executar={async (senha) => {
            await apagarConta(senha);
            aoApagar();
          }}
        >
          <div className="aviso aviso--marca">
            <div>
              <p>
                <b>Apagar minha conta.</b> Isto não tem volta:
              </p>
              <ul>
                <li>a conta é apagada, com o seu nome, e-mail e WhatsApp;</li>
                <li>as encomendas e reservas já encerradas ficam na casa sem nome nem contato (só itens, valores e datas);</li>
                <li>as que estão em andamento seguem com os seus dados até serem encerradas;</li>
                <li>para ter conta de novo, é preciso criar outra.</li>
              </ul>
            </div>
          </div>
        </ComSenha>
      )}
    </section>
  );
}
