'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Alerta, Arrow, Chevron } from '../components/Icons';
import {
  lerConta,
  lerHistorico,
  sair,
  type AccountConfigData,
  type AccountData,
  type AccountHistoryData,
  type AccountOrderData,
  type AccountReservationData,
} from '../engine/conta';
import { dataEHora, dataPorExtenso, diaDaSemana, diaEMes, dinheiro, hojeNaCasa, quantidade } from '../engine/formato';
import { Migalhas } from '../ui/Migalhas';
import { talvezLogado } from './aviso';
import { recusaDe } from './mensagens';
import { Novidades, Senha, SeusDados, SeusDadosNaCasa } from './SecoesDaConta';

/*
 * Minha conta (/conta): os dados, as encomendas e as reservas feitas com a
 * pessoa logada, as novidades, a senha, baixar os dados, apagar a conta e sair.
 *
 * Sem o cookie de aviso, a tela leva a /conta/entrar sem chamar a rede. Com
 * ele, lê a conta e o histórico em paralelo. Ao sair, apagar a conta ou perder
 * a sessão, tudo o que estava na memória da tela é largado.
 */

type Estado = { tipo: 'abrindo' } | { tipo: 'erro' } | { tipo: 'conta'; conta: AccountData } | { tipo: 'apagada' };
type Historico = AccountHistoryData | 'abrindo' | 'erro';

const SITUACAO_DA_ENCOMENDA: Record<AccountOrderData['status'], string> = {
  new: 'Novo',
  in_progress: 'Em atendimento',
  done: 'Concluído',
  cancelled: 'Cancelado',
};

const SITUACAO_DA_RESERVA: Record<AccountReservationData['status'], string> = {
  pending: 'Aguardando a confirmação',
  confirmed: 'Confirmada',
  seated: 'Na casa',
  completed: 'Realizada',
  cancelled: 'Cancelada',
  no_show: 'Não compareceu',
  rejected: 'Não confirmada',
};

/* Quantas linhas cada lista mostra antes de "ver as anteriores". */
const NA_PRIMEIRA = 4;

/* Ao voltar à aba, a sessão é reconferida no Engine no máximo uma vez neste intervalo. */
const RECONFERIR_A_CADA_MS = 30_000;

/* Fora do componente: a mesma função a cada desenho, então o foco vai uma vez só (ao aparecer). */
const focarAoAparecer = (el: HTMLElement | null) => el?.focus();

export function MinhaConta({ limites }: { limites: AccountConfigData['limits'] }) {
  const router = useRouter();
  const [estado, setEstado] = useState<Estado>({ tipo: 'abrindo' });
  const [historico, setHistorico] = useState<Historico>('abrindo');
  const [saindo, setSaindo] = useState(false);
  const [falhaAoSair, setFalhaAoSair] = useState<string | null>(null);
  const vivo = useRef(true);
  /* O estado e a hora da última leitura, para quem decide fora do desenho (a volta à aba). */
  const tipo = useRef(estado.tipo);
  tipo.current = estado.tipo;
  const conferidaEm = useRef(0);

  /* A sessão acabou (ou a pessoa saiu): nada da conta fica na memória da tela. */
  const semSessao = useCallback(() => {
    setEstado({ tipo: 'abrindo' });
    setHistorico('abrindo');
    router.replace('/conta/entrar');
  }, [router]);

  const lerEncomendasEReservas = useCallback(() => {
    setHistorico('abrindo');
    lerHistorico()
      .then((h) => vivo.current && setHistorico(h))
      .catch((falha) => vivo.current && recusaDe(falha).motivo !== 'session' && setHistorico('erro'));
  }, []);

  const abrir = useCallback(() => {
    if (!talvezLogado()) {
      router.replace('/conta/entrar');
      return;
    }
    setEstado({ tipo: 'abrindo' });
    conferidaEm.current = Date.now();
    lerConta()
      .then((conta) => {
        if (!vivo.current) return;
        if (conta) setEstado({ tipo: 'conta', conta });
        else semSessao();
      })
      .catch(() => vivo.current && setEstado({ tipo: 'erro' }));
    lerEncomendasEReservas();
  }, [router, semSessao, lerEncomendasEReservas]);

  useEffect(() => {
    vivo.current = true;
    abrir();
    return () => {
      vivo.current = false;
    };
  }, [abrir]);

  /*
   * Ao voltar à aba: a pessoa pode ter saído (ou apagado a conta) em outra aba, e o nome, o e-mail
   * e o histórico não podem ficar aqui. Sem o cookie de aviso, a tela larga tudo na hora, sem rede.
   * Com ele, reconfere a sessão em silêncio: a tela não volta para "abrindo", e só muda se o Engine
   * disser que a sessão acabou. Falha de rede não mexe em nada.
   */
  useEffect(() => {
    const reconferir = () => {
      if (document.visibilityState !== 'visible' || tipo.current !== 'conta') return;
      if (!talvezLogado()) {
        semSessao();
        return;
      }
      if (Date.now() - conferidaEm.current < RECONFERIR_A_CADA_MS) return;
      conferidaEm.current = Date.now();
      lerConta()
        .then((conta) => {
          if (vivo.current && tipo.current === 'conta' && !conta) semSessao();
        })
        .catch(() => {});
    };
    document.addEventListener('visibilitychange', reconferir);
    window.addEventListener('focus', reconferir);
    window.addEventListener('pageshow', reconferir);
    return () => {
      document.removeEventListener('visibilitychange', reconferir);
      window.removeEventListener('focus', reconferir);
      window.removeEventListener('pageshow', reconferir);
    };
  }, [semSessao]);

  async function sairDaConta() {
    if (saindo) return;
    setFalhaAoSair(null);
    setSaindo(true);
    try {
      await sair();
      semSessao();
    } catch (falha) {
      setFalhaAoSair(recusaDe(falha).texto);
      setSaindo(false);
    }
  }

  if (estado.tipo === 'apagada') {
    return (
      <div className="conta">
        <section className="wrap">
          <div className="vazio">
            <span className="vazio__marca" aria-hidden="true">
              N
            </span>
            <h1 className="conta__adeus" tabIndex={-1} ref={focarAoAparecer}>
              Conta <em>apagada.</em>
            </h1>
            <p>A sua conta foi apagada, com o seu nome e os seus contatos. A casa continua de portas abertas: comprar e reservar não pedem cadastro.</p>
            <div className="acoes">
              <Link className="botao botao--escuro" href="/">
                Voltar ao início <Arrow />
              </Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (estado.tipo !== 'conta') {
    return (
      <div className="conta">
        <section className="wrap conta__topo">
          <Migalhas itens={[{ rotulo: 'Início', href: '/' }, { rotulo: 'Minha conta' }]} />
          <p className="eyebrow">Minha conta</p>
          {estado.tipo === 'abrindo' ? (
            <p className="conta__abrindo" role="status">
              Abrindo a sua conta…
            </p>
          ) : (
            <div className="aviso aviso--estado conta__falha" role="alert">
              <Alerta />
              <div>
                <p>
                  <b>Não foi possível abrir a sua conta agora.</b> Nada se perdeu: tente de novo em instantes.
                </p>
                <button type="button" className="link" onClick={abrir}>
                  Tentar de novo
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  const { conta } = estado;
  const aoMudar = (nova: AccountData) => setEstado({ tipo: 'conta', conta: nova });
  const primeiroNome = conta.name.trim().split(/\s+/)[0];

  return (
    <div className="conta">
      <section className="wrap conta__topo">
        <Migalhas itens={[{ rotulo: 'Início', href: '/' }, { rotulo: 'Minha conta' }]} />
        <div className="conta__topo-linha">
          <div>
            <p className="eyebrow">Minha conta</p>
            <h1>
              Olá,
              <br />
              <em>{primeiroNome}.</em>
            </h1>
          </div>
          <div className="conta__sair">
            <button type="button" className="link" onClick={sairDaConta} disabled={saindo}>
              {saindo ? 'Saindo…' : 'Sair da conta'} <Arrow />
            </button>
            <p role="alert">{falhaAoSair}</p>
          </div>
        </div>
      </section>

      <div className="wrap conta__duas">
        <div className="conta__historico">
          <section aria-labelledby="conta-encomendas">
            <h2 className="conta__titulo" id="conta-encomendas">
              Encomendas
            </h2>
            {historico === 'abrindo' && (
              <p className="conta__abrindo" role="status">
                Buscando as suas encomendas…
              </p>
            )}
            {historico === 'erro' && <FalhaNaLista o="as encomendas" tentar={lerEncomendasEReservas} />}
            {typeof historico === 'object' &&
              (historico.orders.length ? (
                <Encomendas itens={historico.orders} />
              ) : (
                <div className="conta__vazio">
                  <p>
                    <b>Nenhuma encomenda com a conta ainda.</b> As que você fizer logado aparecem aqui, com a situação de cada uma.
                  </p>
                  <Link className="link" href="/produtos">
                    Explorar produtos <Arrow />
                  </Link>
                </div>
              ))}
            <p className="conta__nota">
              Pedidos feitos sem entrar na conta não aparecem aqui. Os deste aparelho estão em <Link href="/pedido">Pedidos feitos neste aparelho</Link>.
            </p>
          </section>

          <section aria-labelledby="conta-reservas">
            <h2 className="conta__titulo" id="conta-reservas">
              Reservas
            </h2>
            {historico === 'abrindo' && (
              <p className="conta__abrindo" role="status">
                Buscando as suas reservas…
              </p>
            )}
            {historico === 'erro' && <FalhaNaLista o="as reservas" tentar={lerEncomendasEReservas} />}
            {typeof historico === 'object' &&
              (historico.reservations.length ? (
                <Reservas itens={historico.reservations} />
              ) : (
                <div className="conta__vazio">
                  <p>
                    <b>Nenhuma reserva com a conta ainda.</b> As mesas que você reservar logado no Bistrô aparecem aqui.
                  </p>
                  {/* O /menu é um app à parte (arquivo estático): link comum, não navegação do Next. */}
                  <a className="link" href="/menu/#/reserva">
                    Reservar uma mesa <Arrow />
                  </a>
                </div>
              ))}
            <p className="conta__nota">Para mudar ou cancelar uma reserva, use o link que você recebeu ao reservar, ou fale com o Bistrô.</p>
          </section>
        </div>

        <aside className="conta__lado" aria-label="Sua conta">
          <SeusDados conta={conta} aoMudar={aoMudar} semSessao={semSessao} />
          <Novidades conta={conta} aoMudar={aoMudar} semSessao={semSessao} />
          <Senha email={conta.email} limites={limites} semSessao={semSessao} />
          <SeusDadosNaCasa
            semSessao={semSessao}
            aoApagar={() => {
              setHistorico('abrindo');
              setEstado({ tipo: 'apagada' });
            }}
          />
        </aside>
      </div>
    </div>
  );
}

function FalhaNaLista({ o, tentar }: { o: string; tentar: () => void }) {
  return (
    <div className="aviso aviso--estado" role="alert">
      <Alerta />
      <div>
        <p>Não foi possível buscar {o} agora.</p>
        <button type="button" className="link" onClick={tentar}>
          Tentar de novo
        </button>
      </div>
    </div>
  );
}

function VerAnteriores({ quantas, abrir }: { quantas: number; abrir: () => void }) {
  return (
    <button type="button" className="link conta__mais" onClick={abrir}>
      Ver as {quantas} anteriores <Chevron direction="down" />
    </button>
  );
}

function Encomendas({ itens }: { itens: AccountOrderData[] }) {
  const [todas, setTodas] = useState(false);
  const visiveis = todas ? itens : itens.slice(0, NA_PRIMEIRA);
  return (
    <>
      <ul className="conta__lista">
        {visiveis.map((e) => (
          <li key={e.number} className="encomenda">
            <div className="encomenda__cabeca">
              <div>
                <p className="encomenda__numero">Pedido nº {e.number}</p>
                <p className="encomenda__quando">
                  {dataEHora(e.createdAt)} · {e.items.length} {e.items.length === 1 ? 'item' : 'itens'}
                </p>
              </div>
              <div className="encomenda__valor">
                <p className={`recibo__situacao recibo__situacao--${e.status}`}>
                  <span aria-hidden="true" />
                  {SITUACAO_DA_ENCOMENDA[e.status] ?? e.status}
                </p>
                <p>
                  <small>Total estimado</small> <b>{dinheiro(e.estimatedTotalCents, e.currency)}</b>
                </p>
              </div>
            </div>
            <details className="encomenda__itens">
              <summary>Ver os itens</summary>
              <ul>
                {e.items.map((i, n) => (
                  <li key={`${i.productId ?? i.name}-${n}`}>
                    <div>
                      <span className="recibo__nome">{i.name}</span>
                      <span className="recibo__qtd">
                        {[i.brand, i.sizeLabel, quantidade(i.saleMode, i.quantity)].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                    <b>{dinheiro(i.lineTotalCents, e.currency)}</b>
                  </li>
                ))}
              </ul>
            </details>
          </li>
        ))}
      </ul>
      {!todas && itens.length > NA_PRIMEIRA && <VerAnteriores quantas={itens.length - NA_PRIMEIRA} abrir={() => setTodas(true)} />}
    </>
  );
}

function Reservas({ itens }: { itens: AccountReservationData[] }) {
  const [todas, setTodas] = useState(false);
  const visiveis = todas ? itens : itens.slice(0, NA_PRIMEIRA);
  const hoje = hojeNaCasa();
  return (
    <>
      <ul className="conta__lista">
        {visiveis.map((r) => {
          const { dia, mes } = diaEMes(r.date);
          const porVir = r.date >= hoje && (r.status === 'pending' || r.status === 'confirmed');
          return (
            <li key={`${r.date}-${r.arrivalTime}-${r.createdAt}`} className={`reserva${porVir ? ' reserva--por-vir' : ''}`}>
              <p className="reserva__data" aria-hidden="true">
                <b>{dia}</b>
                <span>{mes}</span>
              </p>
              <div>
                <p className="reserva__quando">
                  <span className="sr-only">{dataPorExtenso(r.date)}, </span>
                  {diaDaSemana(r.date)}, às {r.arrivalTime}
                </p>
                <p className="encomenda__quando">
                  {r.partySize} {r.partySize === 1 ? 'pessoa' : 'pessoas'} · {dataPorExtenso(r.date)}
                </p>
              </div>
              <p className={`reserva__situacao reserva__situacao--${r.status}`}>{SITUACAO_DA_RESERVA[r.status] ?? r.status}</p>
            </li>
          );
        })}
      </ul>
      {!todas && itens.length > NA_PRIMEIRA && <VerAnteriores quantas={itens.length - NA_PRIMEIRA} abrir={() => setTodas(true)} />}
    </>
  );
}
