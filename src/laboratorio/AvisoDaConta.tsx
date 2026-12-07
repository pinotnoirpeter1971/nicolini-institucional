'use client';

import { CODIGO_DO_LABORATORIO, CODIGO_VENCIDO, CONTA_DE_EXEMPLO, pedidoEmCurso } from '../engine/simulado/conta';

/*
 * SÓ NO LABORATÓRIO (`next dev` com a conta simulada). Diz, nas telas da conta,
 * o que o simulado aceita. No build de produção este arquivo nem entra no
 * pacote (src/conta/laboratorio.tsx).
 */
const ESTILO = `
.aviso-do-laboratorio { margin: 0; padding: 10px 12px; border: 1px dashed #b07a1e; color: #6b4a10; background: #fff6df; font: 12px/1.5 var(--sans); }
.aviso-do-laboratorio b { font-weight: 650; }
.aviso-do-laboratorio code { font: 600 12px/1 ui-monospace, monospace; }
`;

export default function AvisoDaConta({ lugar }: { lugar: 'entrar' | 'codigo' | 'senha' }) {
  const emCurso = lugar === 'codigo' ? pedidoEmCurso() : null;
  return (
    <p className="aviso-do-laboratorio">
      <style>{ESTILO}</style>
      <b>Laboratório.</b>{' '}
      {lugar === 'codigo' && (
        <>
          Nenhum e-mail é enviado: o código é <code>{CODIGO_DO_LABORATORIO}</code>. <code>{CODIGO_VENCIDO}</code> mostra o código vencido.
          {emCurso?.semCodigo &&
            (emCurso.para === 'signup'
              ? ' Este e-mail já tem conta: de verdade, o e-mail avisaria e nenhum código valeria. Aqui também não vale.'
              : ' Este e-mail não tem conta: de verdade, nenhum e-mail sairia. Aqui nenhum código vale.')}
        </>
      )}
      {lugar === 'entrar' && (
        <>
          As contas são simuladas e ficam só neste navegador. A de exemplo: <code>{CONTA_DE_EXEMPLO.email}</code>, senha <code>{CONTA_DE_EXEMPLO.senha}</code>{' '}
          (crie-a pelo painel do laboratório).
        </>
      )}
      {lugar === 'senha' && (
        <>
          Na conta de exemplo a senha é <code>{CONTA_DE_EXEMPLO.senha}</code>.
        </>
      )}
    </p>
  );
}
