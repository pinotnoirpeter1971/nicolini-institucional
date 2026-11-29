import { capaEmJpeg } from '../../../src/capa-em-jpeg';
import { indiceDoBlog, materia as lerMateria } from '../../../src/engine/fonte';

/*
 * /capa/<slug>.jpg: a capa da matéria (ou do evento) em JPEG, no domínio do
 * site, para a miniatura do link no WhatsApp (src/capa-em-jpeg.ts).
 */
export async function GET(_: Request, { params }: { params: Promise<{ arquivo: string }> }) {
  const slug = (await params).arquivo.replace(/\.jpg$/, '');
  const indice = await indiceDoBlog();
  const m = indice?.some((x) => x.slug === slug) ? await lerMateria(slug) : null;
  return capaEmJpeg(m?.cover ?? null);
}
