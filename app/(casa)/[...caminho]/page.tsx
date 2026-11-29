import { rotaDaPagina } from '../../../src/paginas/rota-da-pagina';

/* Páginas próprias do site fora do Bistrô (Engine D-157), com a moldura do empório. Ver src/paginas/rota-da-pagina.tsx. */
export const revalidate = 60;
const rota = rotaDaPagina('');
export const generateStaticParams = rota.generateStaticParams;
export const generateMetadata = rota.generateMetadata;
export default rota.Pagina;
