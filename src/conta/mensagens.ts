import { RestaurantsAccountError } from '../engine/conta';

/*
 * O que as telas da conta dizem quando o Engine recusa ou não responde. Os
 * motivos tratados à parte chegam com a frase pronta, em português
 * (`invalid_credentials`, `invalid_code`, `code_expired`, `weak_password`,
 * `captcha`, `signup_closed`, `resend_wait`, `session`); aqui ficam os casos
 * sem motivo: limite (429), campo inválido (400) e falha.
 */
export type Recusa = {
  texto: string;
  /** O `reason` do Engine, para a tela decidir o que oferecer (pedir outro código, entrar de novo). */
  motivo: string | null;
  /** Segundos até poder tentar de novo, quando o Engine diz. */
  espera: number | null;
};

export function quantoFalta(segundos: number) {
  if (segundos < 60) return `${segundos} ${segundos === 1 ? 'segundo' : 'segundos'}`;
  const minutos = Math.ceil(segundos / 60);
  return `${minutos} ${minutos === 1 ? 'minuto' : 'minutos'}`;
}

export function recusaDe(erro: unknown): Recusa {
  if (erro instanceof RestaurantsAccountError) {
    const espera = erro.retryAfterSeconds;
    if (erro.reason) return { texto: erro.message, motivo: erro.reason, espera };
    if (erro.status === 429)
      return { texto: `Muitas tentativas em pouco tempo. Aguarde ${espera ? quantoFalta(espera) : 'um pouco'} e tente de novo.`, motivo: null, espera };
    if (erro.status === 400) return { texto: 'Algum campo não passou na conferência. Confira o que você escreveu e tente de novo.', motivo: null, espera: null };
    if (erro.status === 401) return { texto: 'Entre na sua conta para continuar.', motivo: 'session', espera: null };
  }
  return { texto: 'Não foi possível concluir agora. Tente de novo em instantes.', motivo: null, espera: null };
}

/*
 * A mesma conferência do Engine, só para avisar antes de enviar: depois de
 * tirar os espaços das pontas, até 254 caracteres e o padrão de e-mail do zod 4
 * (`z.email()`, zod 4.6.5), copiado de lá para a tela não aceitar o que o
 * Engine recusa (ponto no começo ou dobrado, domínio sem letras no fim) nem o
 * contrário. Se o Engine trocar de versão do zod, confira o padrão outra vez.
 */
const EMAIL = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
export const emailValido = (valor: string) => {
  const email = valor.trim();
  return email.length <= 254 && EMAIL.test(email);
};
