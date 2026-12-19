import type { ReactNode } from 'react';
import { Migalhas } from '../ui/Migalhas';

/*
 * O quadro das telas de entrada da conta (entrar, criar, recuperar): à
 * esquerda, o título na tipografia da casa; à direita, o formulário no painel
 * branco, como o resumo da sacola.
 */
export function Quadro({ migalha, sobre, titulo, children }: { migalha: string; sobre: string; titulo: ReactNode; children: ReactNode }) {
  return (
    <div className="conta">
      <section className="wrap conta__grade">
        <header className="conta__cabeca">
          <Migalhas itens={[{ rotulo: 'Início', href: '/' }, { rotulo: migalha }]} />
          <p className="eyebrow">{sobre}</p>
          <h1>{titulo}</h1>
        </header>
        <div className="conta__painel">{children}</div>
      </section>
    </div>
  );
}
