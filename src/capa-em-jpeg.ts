import sharp from 'sharp';
import { fotoDaCapa, recorteDaCapa } from './metadados';
import { siteUrl } from './site';

/*
 * A capa (de matéria, evento ou página) em JPEG, recortada em 1,91:1 no foco,
 * para a miniatura do link no WhatsApp, que não mostra WebP (o que o Engine
 * entrega). Usada por /capa/<slug>.jpg e /capa/pagina/<caminho>.jpg. O endereço
 * leva ?v=<foto e foco> (src/metadados.ts), então a CDN guarda por um ano.
 */
export async function capaEmJpeg(capa: Parameters<typeof fotoDaCapa>[0]): Promise<Response> {
  const foto = fotoDaCapa(capa);
  if (!foto) return new Response('Sem capa', { status: 404 });

  const origem = await fetch(new URL(foto.fonte, siteUrl));
  if (!origem.ok) return new Response('Capa indisponível', { status: 502 });
  const imagem = sharp(Buffer.from(await origem.arrayBuffer()));
  const { width = 0, height = 0 } = await imagem.metadata();
  if (!width || !height) return new Response('Capa ilegível', { status: 502 });
  const r = recorteDaCapa(width, height, foto.foco);
  const jpeg = await imagem
    .extract({ left: r.left, top: r.top, width: r.width, height: r.height })
    .resize(r.saida.width, r.saida.height)
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();

  return new Response(new Uint8Array(jpeg), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'public, max-age=86400, s-maxage=31536000, stale-while-revalidate=86400',
    },
  });
}
