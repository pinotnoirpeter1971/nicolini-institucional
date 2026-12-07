import Link from 'next/link';
import { casa } from '../data/casa';
import { enderecoDaPolitica } from '../site';
import { Migalhas } from '../ui/Migalhas';
import { AConfirmar, TarjaDeRascunho } from './Rascunho';

/*
 * Os termos de uso da conta de cliente (Engine D-162). RASCUNHO até Pedro e a
 * casa aprovarem: /termos-de-uso só existe no laboratório enquanto
 * `politicaDeContasNoAr` (src/site.ts) for `false`. O cadastro registra a
 * versão aceita (`versaoDosTermos`, no mesmo arquivo).
 */
export function TermosDaConta({ rascunho }: { rascunho: boolean }) {
  return (
    <article className="texto-legal wrap">
      <Migalhas itens={[{ rotulo: 'Início', href: '/' }, { rotulo: 'Termos de uso' }]} />
      {rascunho && <TarjaDeRascunho />}
      <p className="eyebrow">Nicolini</p>
      <h1>
        Termos de uso <em>da conta.</em>
      </h1>
      <div className="texto-legal__corpo">
        <p className="texto-legal__lede">A conta no site da Nicolini é gratuita e opcional. Estas são as regras dela, em poucas linhas.</p>

        <h2>O que é a conta</h2>
        <p>
          Com a conta, o seu nome e o seu WhatsApp já vêm preenchidos na sacola e na reserva, e as encomendas e as reservas que você fizer logado ficam
          reunidas em Minha conta. Ela não é necessária para comprar nem para reservar: sem conta, tudo continua igual.
        </p>

        <h2>Quem pode ter</h2>
        <p>
          Qualquer pessoa com 18 anos ou mais, com um e-mail próprio. <AConfirmar>a idade mínima</AConfirmar>. A conta é pessoal: cada pessoa tem a
          sua, e você responde pelo que for feito com ela.
        </p>

        <h2>A sua senha</h2>
        <p>
          Escolha uma senha que você não usa em outro lugar e não a passe a ninguém. A casa nunca pede a sua senha por WhatsApp, por telefone nem por
          e-mail. Se desconfiar de que alguém entrou na sua conta, troque a senha em Minha conta: a conta sai na hora dos outros aparelhos.
        </p>

        <h2>Encomendas e reservas</h2>
        <p>
          A conta não muda o jeito de comprar. A encomenda feita pelo site é um pedido à loja: o total é estimado, a loja confirma os itens, o valor e
          a retirada pelo WhatsApp, e o pagamento é combinado com ela. A reserva segue as regras do Bistrô, informadas na hora de reservar. O site não
          guarda cartão, endereço nem CPF.
        </p>

        <h2>Novidades</h2>
        <p>
          A casa só manda novidades para quem marcou essa opção, que vem desmarcada. Você muda de ideia quando quiser em Minha conta. Os avisos da
          própria conta (o código de confirmação, a troca de senha) fazem parte do serviço.
        </p>

        <h2>Sair e apagar</h2>
        <p>
          Você pode sair da conta, baixar os seus dados e apagar a conta a qualquer momento, em Minha conta, sem precisar pedir a ninguém. Apagar não
          tem volta. O que acontece com os dados está na <Link href={enderecoDaPolitica}>Política de privacidade</Link>.
        </p>

        <h2>Quando a casa pode encerrar uma conta</h2>
        <p>
          A casa pode suspender ou encerrar uma conta usada para fraude, para se passar por outra pessoa, para atrapalhar o atendimento (pedidos e
          reservas falsos, por exemplo) ou para tentar burlar a segurança do site. Sempre que der, a casa avisa antes pelo e-mail da conta.
        </p>

        <h2>Mudanças nestes termos</h2>
        <p>
          Se estes termos mudarem de um jeito que afete você, a casa avisa pelo e-mail da conta ou no próprio site antes de a mudança valer. A versão
          em vigor é sempre a desta página.
        </p>

        <h2>Lei e contato</h2>
        <p>
          Valem as leis do Brasil, entre elas o Código de Defesa do Consumidor e a Lei Geral de Proteção de Dados. Dúvidas: escreva para{' '}
          <a href={`mailto:${casa.email}`}>{casa.email}</a> ou fale com a loja.
        </p>
        <p className="texto-legal__responsavel">
          {casa.razaoSocial} · CNPJ {casa.cnpj} · <AConfirmar>a data desta versão</AConfirmar>
        </p>
      </div>
    </article>
  );
}
