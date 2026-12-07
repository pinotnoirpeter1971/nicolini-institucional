/**
 * Conta do cliente no site da casa (D-162): criar conta, confirmar o e-mail, entrar, sair,
 * recuperar a senha e "Minha conta" (dados, encomendas e reservas, baixar os dados, apagar).
 *
 * Diferente do resto do SDK, a conta **não** fala direto com o Engine: o navegador chama o próprio
 * domínio da casa (`accountBaseUrl`, por exemplo `/conta-api`), e o site repassa ao Engine por
 * rewrite. A sessão vive num cookie `HttpOnly` desse domínio, que o script não lê; por isso toda
 * chamada vai com `credentials: "same-origin"` e o cabeçalho `X-Conta: 1`.
 *
 * O site sabe se **talvez** haja sessão por um segundo cookie, legível (`accountHintCookie`), sem
 * chamar a rede: visitante sem conta não gera chamada nenhuma.
 */
import type { PublicOrderLineData, PublicOrderStatus } from "./orders.js";
export type AccountConfigData = {
    /** A casa aceita cadastros novos agora. Fechado: quem já tem conta entra normalmente. */
    signupOpen: boolean;
    /** A chave pública do desafio contra robô (Turnstile), pedido ao criar conta, entrar e recuperar a senha. `null`: sem desafio. */
    captchaSiteKey: string | null;
    limits: {
        passwordMin: number;
        passwordMax: number;
        codeDigits: number;
        resendSeconds: number;
    };
};
export type AccountData = {
    name: string;
    email: string;
    /** O WhatsApp informado pela pessoa, na forma guardada (DDD e número, ou +país). */
    phone: string | null;
    /** Autorizou receber novidades. */
    marketing: boolean;
    createdAt: string;
};
export type AccountOrderData = {
    number: number;
    status: PublicOrderStatus;
    createdAt: string;
    estimatedTotalCents: number;
    currency: string;
    items: PublicOrderLineData[];
};
export type AccountReservationStatus = "pending" | "confirmed" | "seated" | "completed" | "cancelled" | "no_show" | "rejected";
export type AccountReservationData = {
    /** `AAAA-MM-DD`, no fuso da casa. */
    date: string;
    /** `HH:MM`. */
    arrivalTime: string;
    partySize: number;
    status: AccountReservationStatus;
    createdAt: string;
};
export type AccountHistoryData = {
    orders: AccountOrderData[];
    reservations: AccountReservationData[];
};
export type AccountExportData = {
    exportedAt: string;
    house: string;
    account: AccountData & {
        termsVersion: string | null;
        termsAcceptedAt: string | null;
        marketingChangedAt: string | null;
    };
    orders: AccountOrderData[];
    reservations: AccountReservationData[];
};
export type AccountSignupInput = {
    name: string;
    email: string;
    password: string;
    /** "Quero receber novidades": só `true` explícito liga. */
    marketing?: boolean;
    /** A versão dos termos e da política que a pessoa aceitou. */
    termsVersion: string;
    /** A resposta do desafio contra robô, quando `captchaSiteKey` veio em `fetchAccountConfig`. */
    captcha?: string;
};
/**
 * Os motivos de recusa que o site trata à parte:
 * - `invalid_credentials`: e-mail ou senha incorretos (a mesma resposta para conta inexistente);
 * - `invalid_code`: código errado; `code_expired`: venceu, esgotou as tentativas ou o navegador não é o do pedido;
 * - `signup_closed`: a casa não está aceitando cadastros;
 * - `weak_password`: senha igual ao e-mail ou conhecida em vazamentos;
 * - `captcha`: o desafio contra robô falhou;
 * - `resend_wait`: pediu outro código cedo demais;
 * - `session`: não há sessão válida (401).
 */
export type AccountRefusalReason = "invalid_credentials" | "invalid_code" | "code_expired" | "signup_closed" | "weak_password" | "captcha" | "resend_wait" | "session" | "origin";
export declare class RestaurantsAccountError extends Error {
    readonly status: number;
    readonly code: string;
    readonly reason: AccountRefusalReason | string | null;
    readonly retryAfterSeconds: number | null;
    constructor(message: string, status: number, code: string, reason: AccountRefusalReason | string | null, retryAfterSeconds: number | null);
}
type Base = {
    accountBaseUrl: string;
    signal?: AbortSignal;
};
/** O nome do cookie legível que diz que talvez haja sessão (valor `1`). O da sessão é `HttpOnly`. */
export declare const accountHintCookie: (restaurantKey: string) => string;
/** Lê o cookie de aviso, sem rede. `false`: não há sessão neste navegador. */
export declare function accountMaybeSignedIn(restaurantKey: string, cookies?: string): boolean;
/** Apaga o cookie de aviso neste navegador (o da sessão é `HttpOnly`: só o Engine o apaga). */
export declare function forgetAccountHint(restaurantKey: string): void;
/** Se a casa tem conta de cliente e se aceita cadastros. `null`: a casa não tem o recurso (404). */
export declare function fetchAccountConfig(input: Base): Promise<AccountConfigData | null>;
/**
 * Pede o cadastro: o Engine manda um código ao e-mail e guarda o pedido neste navegador por 15
 * minutos. A resposta é a mesma se o e-mail já tiver conta (o e-mail que chega é que avisa).
 */
export declare function signUp(input: Base & {
    signup: AccountSignupInput;
}): Promise<void>;
/** Confirma o cadastro com o código do e-mail, no mesmo navegador do pedido. A conta nasce e a pessoa já entra. */
export declare function confirmSignUp(input: Base & {
    code: string;
}): Promise<AccountData>;
/** Manda outro código para o pedido em curso (cadastro ou recuperação). No máximo um por minuto. */
export declare function resendAccountCode(input: Base): Promise<void>;
/** Entra. Erro de e-mail ou de senha responde igual (`invalid_credentials`). `captcha`: como em `signUp`. */
export declare function signIn(input: Base & {
    email: string;
    password: string;
    captcha?: string;
}): Promise<AccountData>;
/** Sai deste navegador. */
export declare function signOut(input: Base): Promise<void>;
/** Pede o código de recuperação. A resposta é a mesma se o e-mail não tiver conta. */
export declare function requestPasswordReset(input: Base & {
    email: string;
    captcha?: string;
}): Promise<void>;
/** Troca a senha com o código do e-mail, no mesmo navegador do pedido. Encerra as outras sessões e entra. */
export declare function resetPassword(input: Base & {
    code: string;
    password: string;
}): Promise<AccountData>;
/** Troca a senha com a senha atual. Encerra as sessões dos outros aparelhos. */
export declare function changePassword(input: Base & {
    current: string;
    password: string;
}): Promise<void>;
/**
 * A conta desta sessão. `null`: não há sessão (401; o Engine apaga o cookie de aviso) ou a casa
 * não tem mais o recurso (404). No segundo caso o Engine não responde pela casa e o cookie de aviso
 * fica: apague-o com `forgetAccountHint`, para o site parar de perguntar a cada visita.
 */
export declare function fetchAccount(input: Base): Promise<AccountData | null>;
/** Corrige o nome, o WhatsApp (`null` apaga) ou a autorização de novidades. */
export declare function updateAccount(input: Base & {
    changes: {
        name?: string;
        phone?: string | null;
        marketing?: boolean;
    };
}): Promise<AccountData>;
/** As encomendas e as reservas feitas com a pessoa logada, das mais recentes para as mais antigas. */
export declare function fetchAccountHistory(input: Base): Promise<AccountHistoryData>;
/**
 * Avisa a conta, **antes** de enviar, do token da encomenda (o do recibo) ou da reserva (o de
 * gerenciar). Ao gravar, o Engine liga o pedido à conta. Nunca lança: se falhar, o pedido é feito
 * do mesmo jeito, só não aparece em Minha conta. Devolve se o aviso foi aceito.
 */
export declare function announceAccountOrder(input: Base & {
    kind: "order" | "reservation";
    token: string;
}): Promise<boolean>;
/** Baixa os dados da conta. Pede a senha digitada na hora. */
export declare function exportAccount(input: Base & {
    password: string;
}): Promise<AccountExportData>;
/** Apaga a conta de vez. Pede a senha digitada na hora. */
export declare function deleteAccount(input: Base & {
    password: string;
}): Promise<void>;
export {};
