import { notFound } from 'next/navigation';
import { imagemDaCapaDaPagina, metadadosDaPagina } from '../metadados';
import { indiceDePaginas, paginaDoSite } from '../engine/fonte';
import { descricaoDaMateria } from '../ui/descricao';
import { PaginaPropria } from './PaginaPropria';

/*
 * A rota das páginas próprias (Engine D-157), dividida em duas pastas só por
 * causa da moldura: app/bistro/[...caminho] (tema do Bistrô) e
 * app/(casa)/[...caminho] (o resto). Cada uma pega o endereço que não é página
 * fixa nem arquivo; o que não está no índice de páginas é 404 sem chamar o
 * Engine. Guardada por 60 s, como o Blog.
 */
type Params = Promise<{ caminho: string[] }>;

export function rotaDaPagina(prefixo: '' | '/bistro') {
  const caminhoDe = async (params: Params) => `${prefixo}/${(await params).caminho.join('/')}`;
  const daArea = (caminho: string) => (prefixo ? caminho.startsWith(`${prefixo}/`) : !caminho.startsWith('/bistro/'));
  return {
    async generateStaticParams() {
      return ((await indiceDePaginas()) ?? [])
        .filter((p) => daArea(p.path))
        .slice(0, 50)
        .map((p) => ({ caminho: p.path.slice(prefixo.length + 1).split('/') }));
    },
    async generateMetadata({ params }: { params: Params }) {
      const p = await paginaDoSite(await caminhoDe(params));
      if (!p) return {};
      return metadadosDaPagina({ caminho: p.path, titulo: p.title, descricao: descricaoDaMateria(p), imagem: imagemDaCapaDaPagina(p.path, p.cover) });
    },
    async Pagina({ params }: { params: Params }) {
      const p = await paginaDoSite(await caminhoDe(params));
      if (!p) notFound();
      return <PaginaPropria pagina={p} />;
    },
  };
}
