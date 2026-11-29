import { capaEmJpeg } from '../../../../src/capa-em-jpeg';
import { paginaDoSite } from '../../../../src/engine/fonte';

/*
 * /capa/pagina/<caminho>.jpg: a foto de abertura de uma página própria (Engine
 * D-157) em JPEG, para a miniatura do link no WhatsApp. /capa/pagina/bistro/eventos.jpg
 * é a de /bistro/eventos. Caminho fora do índice de páginas: 404 sem chamar o Engine.
 */
export async function GET(_: Request, { params }: { params: Promise<{ caminho: string[] }> }) {
  const partes = (await params).caminho;
  const caminho = `/${partes.join('/')}`.replace(/\.jpg$/, '');
  const pagina = await paginaDoSite(caminho);
  return capaEmJpeg(pagina?.cover ?? null);
}
