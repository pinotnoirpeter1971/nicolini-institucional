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

/* A mesma conferência do Engine, só para avisar antes de enviar. */
export const emailValido = (valor: string) => valor.trim().length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor.trim());
