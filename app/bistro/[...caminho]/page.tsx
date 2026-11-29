import { rotaDaPagina } from '../../../src/paginas/rota-da-pagina';

/* Páginas próprias sob /bistro (ex.: /bistro/eventos; Engine D-157), com a moldura do Bistrô. Ver src/paginas/rota-da-pagina.tsx. */
export const revalidate = 60;
const rota = rotaDaPagina('/bistro');
export const generateStaticParams = rota.generateStaticParams;
export const generateMetadata = rota.generateMetadata;
export default rota.Pagina;
