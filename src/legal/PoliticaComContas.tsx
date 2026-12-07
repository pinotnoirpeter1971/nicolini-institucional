import Link from 'next/link';
import { casa } from '../data/casa';
import { Migalhas } from '../ui/Migalhas';
import { AConfirmar, TarjaDeRascunho } from './Rascunho';

/*
 * A política de privacidade NOVA, com a conta de cliente (Engine D-162). É
 * RASCUNHO até Pedro e a casa aprovarem: entra em /politica-de-privacidade
 * quando `politicaDeContasNoAr` (src/site.ts) virar `true`; antes disso, só no
 * laboratório, em /politica-de-privacidade/rascunho.
 *
 * O que o texto afirma tem de bater com o que o Engine e as telas fazem
 * (prazos, o que apagar a conta apaga, quais e-mails saem, em que telas o
 * desafio contra robô carrega, o que a sacola guarda na conta, a consulta de
 * senha vazada): ao mudar um, mude o outro.
 */
export function PoliticaComContas({ rascunho }: { rascunho: boolean }) {
  return (
    <article className="texto-legal wrap">
      <Migalhas itens={[{ rotulo: 'Início', href: '/' }, { rotulo: 'Política de privacidade' }]} />
      {rascunho && <TarjaDeRascunho />}
      <p className="eyebrow">Nicolini</p>
      <h1>
        Política de <em>privacidade.</em>
      </h1>
      <div className="texto-legal__corpo">
        <p className="texto-legal__lede">
          O site da Nicolini pede o mínimo. Dá para comprar e reservar sem cadastro; a conta é opcional, e os dados dela são seus: você corrige, baixa
          ou apaga quando quiser.
        </p>

        <h2>Quem cuida dos seus dados</h2>
        <p>
          A responsável é a {casa.razaoSocial} (CNPJ {casa.cnpj}), a Nicolini. A Capilano Creative, que faz e mantém o site, trata os dados em nome da
          casa e só para o que está escrito aqui. Ninguém vende nem repassa os seus dados para anúncios.
        </p>

        <h2>A conta, que é opcional</h2>
        <p>
          Para criar a conta pedimos o seu nome, um e-mail e uma senha. O WhatsApp não é pedido no cadastro: ele entra depois, se você quiser. Cada
          dado tem um motivo:
        </p>
        <ul>
          <li>
            <b>Nome:</b> para a casa saber de quem é a encomenda ou a reserva, e para o site preencher os formulários por você.
          </li>
          <li>
            <b>E-mail:</b> para entrar na conta, confirmar que o endereço é seu (por um código), recuperar a senha e mandar os avisos da própria conta.
          </li>
          <li>
            <b>Senha:</b> fica guardada só como um resumo embaralhado (hash), que não permite ler a senha. Nem a casa nem a Capilano conseguem vê-la.
            Ao criar ou trocar a senha, conferimos se ela já apareceu em vazamentos de outros sites: para isso, só os 5 primeiros caracteres de um
            resumo dela (SHA-1) vão a um serviço de fora, o Have I Been Pwned. Esse pedaço não revela a senha nem identifica você. Se o serviço não
            responde, a senha passa sem essa conferência.
          </li>
          <li>
            <b>WhatsApp:</b> para a casa falar com você sobre a encomenda ou a reserva. Com ele na conta, o campo já vem preenchido. Você informa em
            Minha conta; e, se a conta ainda não tem um, o da primeira encomenda que você enviar logado fica guardado nela (a sacola avisa ao lado do
            campo). Você troca ou apaga quando quiser.
          </li>
          <li>
            <b>Encomendas e reservas feitas com você logado:</b> ficam ligadas à conta, para você reencontrá-las em Minha conta e para a casa atender
            melhor quem volta.
          </li>
          <li>
            <b>O aceite:</b> a data e a versão dos termos e desta política que você aceitou ao criar a conta.
          </li>
          <li>
            <b>Entradas na conta:</b> a data e a hora de cada entrada, por segurança, guardadas por 180 dias.
          </li>
        </ul>

        <h2>Encomendas e reservas, com ou sem conta</h2>
        <p>
          Ao enviar uma encomenda, mandamos à loja os itens, o seu nome, o seu WhatsApp e a observação, se houver. O recibo fica acessível pelo link por
          60 dias. Ao reservar uma mesa, mandamos ao Bistrô o nome, o WhatsApp, o e-mail (se você informar), a data, a hora, o número de pessoas e as
          observações.
        </p>
        <p>
          Quem compra ou reserva sem conta também fica registrado: a casa guarda o contato (nome e WhatsApp, e o e-mail quando informado) junto dos
          pedidos feitos, numa lista separada da de quem tem conta. Esse registro não é uma conta: não tem senha nem acesso. Serve para a casa atender
          e reconhecer quem volta. <AConfirmar>por quanto tempo esse registro fica guardado sem um novo pedido (hoje, sem prazo)</AConfirmar>. Você
          pode pedir que ele seja apagado pelo e-mail abaixo.
        </p>

        <h2>Novidades só com a sua autorização</h2>
        <p>
          A casa só manda novidades (lançamentos, eventos, ofertas) para quem autorizou. Na conta, a opção vem desmarcada, e você marca ou desmarca
          quando quiser em Minha conta. Quem compra sem conta não recebe novidades. Os avisos da própria conta não são novidades e não dependem dessa
          autorização.
        </p>

        <h2>Os e-mails da conta</h2>
        <p>
          São cinco e só de serviço: o código para confirmar o cadastro, o código para recuperar a senha, o aviso de que a senha foi trocada, o aviso
          de que alguém tentou criar uma conta com um e-mail que já tem uma e a confirmação de que a conta foi apagada, mandada na hora em que você
          a apaga. Eles saem por um serviço de envio de e-mails contratado pela casa, que recebe só o endereço e o texto da mensagem.{' '}
          <AConfirmar>o nome do serviço de envio</AConfirmar>.
        </p>

        <h2>Cookies e o que fica no seu navegador</h2>
        <p>
          O site não usa cookies de anúncios nem de rastreio. Quem tem conta recebe só os cookies essenciais para ela funcionar: um que mantém você
          logado (o site não consegue lê-lo por script), um que apenas avisa o site de que talvez haja uma sessão, e um temporário, de 15 minutos,
          enquanto um código está a caminho do seu e-mail. A sessão acaba sozinha depois de 90 dias sem uso, e no máximo em um ano; “Sair da conta”
          encerra na hora.
        </p>
        <p>
          A sacola guarda no próprio navegador os produtos e as quantidades que você escolheu, e os últimos pedidos feitos neste aparelho, para você
          reencontrar o recibo. Você pode apagar isso quando quiser.
        </p>

        <h2>Proteção contra robôs</h2>
        <p>
          As telas de criar conta, de entrar e de recuperar a senha mostram uma verificação da Cloudflare (Turnstile), que confere dados técnicos do
          navegador para separar pessoas de robôs. Ela só é carregada nessas três telas, e é o que segura quem tenta adivinhar senhas ou criar contas
          em massa.
        </p>

        <h2>Por quanto tempo guardamos</h2>
        <ul>
          <li>
            <b>A conta:</b> enquanto ela existir. Você pode apagá-la a qualquer momento.
          </li>
          <li>
            <b>Ao apagar a conta:</b> o nome, o e-mail, o WhatsApp, a senha e as sessões somem na hora. As encomendas e as reservas já encerradas perdem
            o seu nome, o contato e a observação; ficam só os itens, os valores e as datas, sem identificação. As que estão em andamento continuam com
            a casa, com o contato, até serem concluídas.
          </li>
          <li>
            <b>O recibo de uma encomenda:</b> acessível pelo link por 60 dias.
          </li>
          <li>
            <b>O registro de quem compra sem conta:</b> <AConfirmar>prazo</AConfirmar>.
          </li>
        </ul>

        <h2>Os seus direitos</h2>
        <p>
          Em Minha conta você corrige o nome e o WhatsApp, troca a senha, baixa um arquivo com tudo o que a conta guarda e apaga a conta. Se você não
          tem conta, ou quer confirmar, corrigir ou apagar qualquer dado seu que esteja com a casa, escreva para o e-mail abaixo. Esses direitos são
          os da Lei Geral de Proteção de Dados (LGPD).
        </p>

        <h2>Com quem o site fala</h2>
        <p>
          As fontes e as fotos saem do próprio site. Nas matérias com vídeo, a imagem de capa pode vir do YouTube, e o player só é carregado se você
          tocar nele, no modo sem cookies de rastreio. As páginas com mapa mostram o Google Maps. Na conta, três serviços de fora entram em cena, cada
          um já explicado acima: a verificação contra robôs da Cloudflare, o serviço que envia os e-mails da conta e a conferência de senha vazada.
          Não usamos ferramentas de anúncios.
        </p>

        <h2>Como contamos as visitas</h2>
        <p>
          Para saber o que funciona no site, contamos as visitas sem cookies e sem guardar nada no seu navegador: as páginas abertas e por quanto
          tempo, de onde você chegou (um link do Instagram, uma busca), o tipo de aparelho, a cidade aproximada e em quais links e botões você
          tocou. Nunca o que você digita. O seu endereço de internet não é guardado: ele vira um código que muda todo dia e não pode ser desfeito.
          O caminho de cada visita fica guardado por 90 dias e só a loja e a Capilano, que cuida do site, veem; depois, ficam só os
          totais do dia. Essa contagem não é ligada à sua conta. Nada disso é vendido nem usado para anúncios.
        </p>

        <h2>Dúvidas e pedidos</h2>
        <p>
          Escreva para <a href={`mailto:${casa.email}`}>{casa.email}</a> ou fale com a loja. As regras de uso da conta estão nos{' '}
          <Link href="/termos-de-uso">Termos de uso</Link>.
        </p>
        <p className="texto-legal__responsavel">
          {casa.razaoSocial} · CNPJ {casa.cnpj} · <AConfirmar>a data desta versão</AConfirmar>
        </p>
      </div>
    </article>
  );
}
