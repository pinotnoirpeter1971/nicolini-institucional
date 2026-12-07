'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { RestaurantsOrderError, type PublicOrderConfigData } from '../engine/sdk-0.10.0/index.js';
import { configDePedidos, enviarPedido } from '../engine/navegador';
import { dinheiro } from '../engine/formato';
import { casa } from '../data/casa';
import { modulos } from '../menu-do-site';
import { enderecoDaPolitica, politicaDeContasVale } from '../site';
import { ouvirConta, talvezLogado } from '../conta/aviso';
import { Alerta, Arrow } from '../components/Icons';
import { Migalhas } from '../ui/Migalhas';
import { esvaziar, gravarObservacao, lerObservacao, substituir } from './armazem';
import { esquecerTentativa, lembrarPedido, tentativaPara } from './aparelho';
import { assinaturaDoEnvio } from './envio';
import { mascararTelefone, telefoneValido } from './telefone';
import { aplicarRecusa as aplicarRecusaPura } from './recusa';
import { LinhaDaSacola } from './LinhaDaSacola';
import { useLinhasDaSacola, type Linha } from './linhas';
import { FRASE_DO_ESTIMADO } from './PainelDaSacola';

/*
 * A sacola e o envio do pedido (SPEC-SITE §7), sobretudo no celular. Linhas,
 * total estimado, aviso da casa, nome, WhatsApp e observação, e "Enviar pedido". Recusa
 * com motivo atualiza a sacola com as linhas da resposta e pede confirmação;
 * falha deixa a sacola como está e oferece falar com a loja.
 *
 * Conta de cliente (Engine D-162), só para quem está logado (o cookie de
 * aviso, src/conta/aviso.ts): o nome e o WhatsApp vazios vêm da conta; antes de
 * enviar, a conta é avisada do token do recibo (é o que liga o pedido a ela); e
 * se a conta não tinha WhatsApp, o deste pedido fica guardado nela depois do
 * envio, com o aviso ao lado do campo. Sem o cookie, nada disto roda: a sacola
 * é a de sempre, sem chamada nova e sem baixar o código da conta.
 */
const daConta = () => import('../engine/conta');

type Mudancas = {
  porLinha: Record<string, string>;
  sairam: Array<{ nome: string; motivo: string }>;
  totalAntes: number;
};
type Falha = { tipo: 'pausada' | 'limite' | 'validacao' | 'falha'; minutos?: number };

export function PaginaDaSacola() {
  const router = useRouter();
  const s = useLinhasDaSacola();
  const [config, setConfig] = useState<PublicOrderConfigData | null | 'carregando' | 'erro'>('carregando');
  const [nome, setNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [nota, setNota] = useState('');
  const [erros, setErros] = useState<{ nome?: string; telefone?: string; nota?: string }>({});
  const [estado, setEstado] = useState<'parado' | 'enviando'>('parado');
  const [mudancas, setMudancas] = useState<Mudancas | null>(null);
  const [falha, setFalha] = useState<Falha | null>(null);
  /* A conta desta sessão, quando há: só o que a sacola precisa saber dela. */
  const [conta, setConta] = useState<{ semTelefone: boolean } | null>(null);
  /* O aviso de privacidade muda para quem está logado. Segue o cookie de aviso, o mesmo que decide
   * se o pedido vai ligado à conta: se a sessão já não vale, a leitura abaixo o apaga e o texto volta. */
  const logado = useSyncExternalStore(ouvirConta, talvezLogado, () => false);
  const campoNome = useRef<HTMLInputElement>(null);
  const campoTelefone = useRef<HTMLInputElement>(null);
  const campoNota = useRef<HTMLTextAreaElement>(null);
  const caixaDeAviso = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setNota(lerObservacao());
    let vivo = true;
    configDePedidos()
      .then((c) => vivo && setConfig(c))
      .catch(() => vivo && setConfig('erro'));
    /* Logado: os campos vazios vêm da conta. Se a leitura falhar, a sacola segue como a de quem não tem conta. */
    if (talvezLogado())
      daConta()
        .then((c) => c.lerConta(6000))
        .then((dados) => {
          if (!vivo || !dados) return;
          setNome((atual) => atual || dados.name);
          setTelefone((atual) => atual || (dados.phone ? mascararTelefone(dados.phone) : ''));
          setConta({ semTelefone: !dados.phone });
        })
        .catch(() => {});
    return () => {
      vivo = false;
    };
  }, []);

  /* O cliente mexeu na sacola depois de uma recusa: as marcas de "mudou" saem. */
  const chave = s.linhas.map((l) => `${l.id}:${l.q}`).join(',');
  const chaveDaMudanca = useRef<string | null>(null);
  useEffect(() => {
    if (mudancas && chaveDaMudanca.current !== null && chave !== chaveDaMudanca.current) setMudancas(null);
  }, [chave, mudancas]);

  const limitesDoNome = typeof config === 'object' && config ? config.limits : { customerNameMin: 2, customerName: 120, customerPhone: 32, note: 500 };
  const pausada = typeof config === 'object' && config !== null && !config.accepting;
  const semPedidos = config === null;
  const vazia = s.linhas.length === 0;
  const podeEnviar = !vazia && !s.carregando && !s.erro && s.bloqueadas.length === 0 && !pausada && !semPedidos && config !== 'carregando';

  const resumoDoBloqueio = useMemo(() => {
    if (s.bloqueadas.length === 0) return null;
    const n = s.bloqueadas.length;
    return n === 1 ? 'Um item não pode ser pedido agora: tire-o da sacola para enviar.' : `${n} itens não podem ser pedidos agora: tire-os da sacola para enviar.`;
  }, [s.bloqueadas.length]);

  function validar() {
    const novo: typeof erros = {};
    const n = nome.trim();
    if (n.length < limitesDoNome.customerNameMin) novo.nome = 'Escreva o seu nome, para a loja saber de quem é o pedido.';
    else if (n.length > limitesDoNome.customerName) novo.nome = `Use até ${limitesDoNome.customerName} caracteres.`;
    if (!telefone.trim()) novo.telefone = 'Informe o seu WhatsApp: a loja fala com você por ele sobre o pedido.';
    else if (!telefoneValido(telefone)) novo.telefone = 'Confira o número: use o DDD e o número do WhatsApp, como (54) 99999-9999.';
    if (nota.length > limitesDoNome.note) novo.nota = `A observação passou de ${limitesDoNome.note} caracteres.`;
    setErros(novo);
    if (novo.nome) campoNome.current?.focus();
    else if (novo.telefone) campoTelefone.current?.focus();
    else if (novo.nota) campoNota.current?.focus();
    return !novo.nome && !novo.telefone && !novo.nota;
  }

  function aplicarRecusa(err: RestaurantsOrderError, antes: Linha[], totalAntes: number) {
    const r = aplicarRecusaPura(err, antes);
    if (!r) return false;
    const { atuais, guardadas, porLinha, sairam } = r;
    s.aplicarLinhasAtuais(atuais);
    /* Mantém a ordem em que o cliente montou a sacola. */
    const ordem = new Map(antes.map((l, i) => [l.id, i]));
    guardadas.sort((a, b) => (ordem.get(a.id) ?? 99) - (ordem.get(b.id) ?? 99));
    chaveDaMudanca.current = guardadas.map((l) => `${l.id}:${l.q}`).join(',');
    substituir(guardadas);
    setMudancas({ porLinha, sairam, totalAntes });
    return true;
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (estado === 'enviando' || !podeEnviar) return;
    if (!validar()) return;
    setFalha(null);
    const itens = s.linhas.map((l) => ({ productId: l.id, quantity: l.q }));
    const customerName = nome.trim();
    const customerPhone = telefone.trim();
    const note = nota.trim() || null;
    const antes = s.linhas;
    const totalAntes = s.totalCents;
    /* Chave e token nascem juntos e ficam guardados ANTES de chamar o Engine.
     * Valem para este corpo exato: mudou a sacola, o nome, o WhatsApp, a observação ou o
     * total mostrado (uma recusa que trocou o preço), nascem outros. */
    setEstado('enviando');
    try {
      const assinatura = await assinaturaDoEnvio(itens, customerName, customerPhone, note, totalAntes);
      const { idempotencyKey, token } = tentativaPara(assinatura);
      /* Logado: a conta fica sabendo do token ANTES do envio. Espera pouco e nunca segura o pedido:
       * se falhar, ele sai do mesmo jeito, só não aparece em Minha conta. O corpo do pedido não muda. */
      const comConta = talvezLogado();
      if (comConta)
        await daConta()
          .then((c) => c.avisarEncomenda(token))
          .catch(() => false);
      const recibo = await enviarPedido({ idempotencyKey, token, customerName, customerPhone, note, items: itens, expectedTotalCents: totalAntes });
      /* A conta não tinha WhatsApp: fica com o deste pedido (o aviso está ao lado do campo). Não segura o recibo. */
      if (comConta && conta?.semTelefone)
        void daConta()
          .then((c) => c.corrigirConta({ phone: customerPhone }))
          .catch(() => {});
      lembrarPedido({ numero: recibo.number, token, data: recibo.createdAt });
      esquecerTentativa();
      esvaziar();
      try {
        sessionStorage.setItem('nicolini:recem-enviado', token);
      } catch {
        /* sem armazenamento: o recibo só não tenta abrir o WhatsApp sozinho */
      }
      router.push(`/pedido#${token}`);
      return;
    } catch (err) {
      setEstado('parado');
      if (err instanceof RestaurantsOrderError) {
        if (aplicarRecusa(err, antes, totalAntes)) {
          requestAnimationFrame(() => caixaDeAviso.current?.focus());
          return;
        }
        if (err.reason === 'idempotency_mismatch' || err.reason === 'token_in_use') {
          esquecerTentativa();
          setFalha({ tipo: 'falha' });
        } else if (err.reason === 'not_accepting') setFalha({ tipo: 'pausada' });
        else if (err.code === 'VALIDATION' || err.status === 400) setFalha({ tipo: 'validacao' });
        else if (err.status === 429) setFalha({ tipo: 'limite', minutos: err.retryAfterSeconds ? Math.max(1, Math.ceil(err.retryAfterSeconds / 60)) : undefined });
        else setFalha({ tipo: 'falha' });
      } else setFalha({ tipo: 'falha' });
      requestAnimationFrame(() => caixaDeAviso.current?.focus());
    }
  }

  const contato = `https://wa.me/${casa.whatsapp.link}`;
  const totalTexto = s.carregando ? '…' : dinheiro(s.totalCents);

  return (
    <div className="sacola-pagina">
      <section className="wrap sacola-pagina__cabeca">
        <Migalhas itens={[{ rotulo: 'Início', href: '/' }, { rotulo: 'Sacola' }]} />
        <p className="eyebrow">Sua seleção</p>
        <h1>
          O que vai
          <br />
          para <em>a mesa.</em>
        </h1>
      </section>

      {vazia && !mudancas ? (
        <section className="wrap">
          <div className="vazio">
            <span className="vazio__marca" aria-hidden="true">
              N
            </span>
            <h2>
              A sua sacola
              <br />
              está <em>esperando.</em>
            </h2>
            <p>Comece por uma das seleções da casa. O pedido é enviado pelo WhatsApp, e a loja confirma tudo por lá.</p>
            {s.saiuDoSite > 0 && <p className="aviso aviso--suave">Os itens que estavam aqui saíram do site.</p>}
            <div className="acoes">
              <Link className="botao botao--escuro" href="/produtos">
                Explorar produtos <Arrow />
              </Link>
              <Link className="link" href="/pedido">
                Pedidos feitos neste aparelho <Arrow />
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <form className="wrap sacola-pagina__grade" id="form-pedido" onSubmit={enviar} noValidate>
          <div className="sacola-pagina__linhas">
            {(mudancas || falha || pausada || s.saiuDoSite > 0 || s.erro) && (
              <div className="sacola-pagina__avisos" ref={caixaDeAviso} tabIndex={-1}>
                {mudancas && (
                  <div className="aviso aviso--mudou" role="alert">
                    <Alerta />
                    <div>
                      <p>
                        <b>A sacola mudou desde que você a montou.</b> Confira o que mudou e o total novo antes de enviar.
                      </p>
                      {mudancas.sairam.length > 0 && (
                        <ul>
                          {mudancas.sairam.map((x) => (
                            <li key={x.nome}>
                              {x.nome} {x.motivo} e saiu da sacola.
                            </li>
                          ))}
                        </ul>
                      )}
                      {!vazia && (
                        <p className="aviso__total">
                          Total estimado: <s>{dinheiro(mudancas.totalAntes)}</s> <b>{totalTexto}</b>
                        </p>
                      )}
                    </div>
                  </div>
                )}
                {falha && (
                  <div className="aviso aviso--estado" role="alert">
                    <Alerta />
                    <div>
                      <p>
                        {falha.tipo === 'pausada' && (
                          <>
                            <b>A casa pausou os pedidos pelo site agora.</b> Sua sacola continua aqui. Para pedir já, fale com a loja.
                          </>
                        )}
                        {falha.tipo === 'limite' && (
                          <>
                            <b>Muitos pedidos saíram daqui em pouco tempo.</b> Tente de novo {falha.minutos ? `em ${falha.minutos} ${falha.minutos === 1 ? 'minuto' : 'minutos'}` : 'mais tarde'}, ou fale com a loja.
                          </>
                        )}
                        {falha.tipo === 'validacao' && (
                          <>
                            <b>O pedido não passou na conferência.</b> Confira o nome, o WhatsApp e a observação. Se continuar assim, fale com a loja.
                          </>
                        )}
                        {falha.tipo === 'falha' && (
                          <>
                            <b>Não foi possível enviar agora.</b> Sua sacola continua aqui: tente de novo em instantes, ou fale com a loja.
                          </>
                        )}
                      </p>
                      <p className="acoes">
                        <a className="link" href={contato} target="_blank" rel="noreferrer">
                          WhatsApp da loja {casa.whatsapp.exibicao} <Arrow direction="upRight" />
                        </a>
                      </p>
                    </div>
                  </div>
                )}
                {pausada && !falha && (
                  <div className="aviso aviso--estado" role="status">
                    <Alerta />
                    <div>
                      <p>
                        <b>A casa não está recebendo pedidos pelo site agora.</b> Sua sacola fica guardada aqui. Para pedir já, fale com a loja.
                      </p>
                      <p className="acoes">
                        <a className="link" href={contato} target="_blank" rel="noreferrer">
                          WhatsApp da loja {casa.whatsapp.exibicao} <Arrow direction="upRight" />
                        </a>
                      </p>
                    </div>
                  </div>
                )}
                {s.saiuDoSite > 0 && (
                  <p className="aviso aviso--suave" role="status">
                    {s.saiuDoSite === 1 ? 'Um item saiu do site e foi tirado da sacola.' : `${s.saiuDoSite} itens saíram do site e foram tirados da sacola.`}
                  </p>
                )}
                {s.erro && (
                  <div className="aviso aviso--estado" role="alert">
                    <Alerta />
                    <div>
                      <p>
                        <b>Não foi possível conferir os preços agora.</b> A sacola continua guardada.
                      </p>
                      <button type="button" className="link" onClick={s.tentarDeNovo}>
                        Tentar de novo
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {!vazia && (
              <ul className="linhas linhas--pagina">
                {s.linhas.map((l) => (
                  <LinhaDaSacola key={l.id} linha={l} mudou={mudancas?.porLinha[l.id]} travada={estado === 'enviando'} />
                ))}
              </ul>
            )}
            {resumoDoBloqueio && <p className="sacola-pagina__bloqueio">{resumoDoBloqueio}</p>}
            {vazia && mudancas && (
              <div className="vazio vazio--compacto">
                <p>Nenhum item da sacola pode ser pedido agora.</p>
                <Link className="botao botao--escuro" href="/produtos">
                  Explorar produtos <Arrow />
                </Link>
              </div>
            )}
          </div>

          {!vazia && (
            <aside className="resumo" aria-labelledby="resumo-titulo">
              <p className="eyebrow" id="resumo-titulo">
                Resumo do pedido
              </p>
              <div className="total total--grande">
                <span>Total estimado</span>
                <strong aria-live="polite">{totalTexto}</strong>
              </div>
              <p className="total__nota">{FRASE_DO_ESTIMADO}</p>
              {typeof config === 'object' && config?.notice && (
                <p className="resumo__aviso-da-casa">
                  <b>Aviso da casa.</b> {config.notice}
                </p>
              )}

              {!pausada && !semPedidos && (
                <fieldset className="resumo__campos" disabled={estado === 'enviando'}>
                  <legend className="sr-only">Seus dados para o pedido</legend>
                  <div className={`campo ${erros.nome ? 'is-erro' : ''}`}>
                    <label htmlFor="pedido-nome">Seu nome</label>
                    <input
                      id="pedido-nome"
                      ref={campoNome}
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      autoComplete="name"
                      maxLength={limitesDoNome.customerName}
                      aria-invalid={Boolean(erros.nome)}
                      aria-describedby={erros.nome ? 'pedido-nome-erro' : undefined}
                      required
                    />
                    {erros.nome && (
                      <p className="campo__erro" id="pedido-nome-erro">
                        {erros.nome}
                      </p>
                    )}
                  </div>
                  <div className={`campo ${erros.telefone ? 'is-erro' : ''}`}>
                    <label htmlFor="pedido-telefone">Seu WhatsApp</label>
                    <input
                      id="pedido-telefone"
                      ref={campoTelefone}
                      type="tel"
                      inputMode="tel"
                      value={telefone}
                      onChange={(e) => setTelefone(e.target.value)}
                      onBlur={(e) => setTelefone(mascararTelefone(e.target.value))}
                      autoComplete="tel"
                      placeholder="(54) 99999-9999"
                      maxLength={limitesDoNome.customerPhone}
                      aria-invalid={Boolean(erros.telefone)}
                      aria-describedby={`pedido-telefone-ajuda${erros.telefone ? ' pedido-telefone-erro' : ''}`}
                      required
                    />
                    <p className="campo__ajuda" id="pedido-telefone-ajuda">
                      A loja confirma o pedido e combina a retirada por este número.
                    </p>
                    {conta?.semTelefone && <p className="campo__da-conta">Guardamos este número na sua conta para a próxima vez.</p>}
                    {erros.telefone && (
                      <p className="campo__erro" id="pedido-telefone-erro">
                        {erros.telefone}
                      </p>
                    )}
                  </div>
                  <div className={`campo ${erros.nota ? 'is-erro' : ''}`}>
                    <label htmlFor="pedido-nota">
                      Observação <span>(opcional)</span>
                    </label>
                    <textarea
                      id="pedido-nota"
                      ref={campoNota}
                      value={nota}
                      onChange={(e) => {
                        setNota(e.target.value);
                        gravarObservacao(e.target.value);
                      }}
                      rows={3}
                      placeholder="Ex.: jamón fatiado bem fino"
                      aria-invalid={Boolean(erros.nota)}
                      aria-describedby={`pedido-nota-conta${erros.nota ? ' pedido-nota-erro' : ''}`}
                    />
                    <p className="campo__conta" id="pedido-nota-conta">
                      {nota.length}/{limitesDoNome.note}
                    </p>
                    {erros.nota && (
                      <p className="campo__erro" id="pedido-nota-erro">
                        {erros.nota}
                      </p>
                    )}
                  </div>
                  {/* O aviso de privacidade diz o que acontece de fato. Logado: o pedido fica ligado à conta (e o
                    * WhatsApp, guardado nela se ela não tinha um). Sem conta: o aviso de guarda de dados, só com a
                    * política nova valendo (`politicaDeContasNoAr`, src/site.ts). A política abre em outra aba
                    * para não levar embora o que já foi escrito. */}
                  <p className="resumo__privacidade">
                    {logado ? (
                      <>
                        O nome, o WhatsApp e a observação vão para a loja atender este pedido. Como você entrou na sua conta, o pedido fica ligado a
                        ela e aparece em Minha conta{conta?.semTelefone ? ', e este WhatsApp fica guardado nela' : ''}.
                      </>
                    ) : politicaDeContasVale ? (
                      <>
                        O nome, o WhatsApp e a observação vão para a loja atender este pedido. A casa guarda o seu contato junto dos pedidos que você
                        faz, para atender melhor quando você voltar.
                      </>
                    ) : (
                      <>O nome, o WhatsApp e a observação vão só para a loja atender este pedido.</>
                    )}
                    {(politicaDeContasVale || modulos.privacidade) && (
                      <>
                        {' '}
                        <Link href={politicaDeContasVale ? enderecoDaPolitica : '/politica-de-privacidade'} target="_blank" rel="noopener">
                          Política de privacidade
                        </Link>
                        .
                      </>
                    )}
                  </p>
                </fieldset>
              )}

              {!pausada && !semPedidos ? (
                <button type="submit" className="botao botao--marca botao--largo resumo__enviar" disabled={!podeEnviar || estado === 'enviando'} aria-busy={estado === 'enviando'}>
                  {estado === 'enviando' ? 'Enviando…' : mudancas ? 'Confirmar e enviar' : 'Enviar pedido'} <Arrow />
                </button>
              ) : (
                <a className="botao botao--escuro botao--largo" href={contato} target="_blank" rel="noreferrer">
                  Falar com a loja <Arrow direction="upRight" />
                </a>
              )}
              <p className="resumo__depois">Depois de enviar, você abre o WhatsApp com a mensagem pronta para a loja.</p>
              <Link className="link resumo__continuar" href="/produtos">
                Continuar escolhendo <Arrow />
              </Link>
            </aside>
          )}

          {/* No celular, o total e o envio ficam sempre à mão. */}
          {!vazia && !pausada && !semPedidos && (
            <div className="barra-de-envio" aria-hidden="true">
              <div>
                <span>Total estimado</span>
                <strong>{totalTexto}</strong>
              </div>
              <button type="submit" className="botao botao--marca" disabled={!podeEnviar || estado === 'enviando'} tabIndex={-1}>
                {estado === 'enviando' ? 'Enviando…' : mudancas ? 'Confirmar' : 'Enviar pedido'}
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
