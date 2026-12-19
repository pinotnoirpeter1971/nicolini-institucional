'use client';

import dynamic from 'next/dynamic';

/*
 * O aviso do laboratório nas telas da conta (qual código vale, que nenhum
 * e-mail sai). Só no `next dev` com a conta simulada: no build de produção a
 * condição é `false` e o import some, como o painel (src/moldura/Hospedes.tsx).
 */
export const AvisoDoLaboratorio =
  process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_SITE_DADOS !== 'engine' && process.env.NEXT_PUBLIC_DEMONSTRACAO !== '1' ? dynamic(() => import('../laboratorio/AvisoDaConta'), { ssr: false }) : null;
