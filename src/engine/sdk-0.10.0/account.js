export class RestaurantsAccountError extends Error {
    status;
    code;
    reason;
    retryAfterSeconds;
    constructor(message, status, code, reason, retryAfterSeconds) {
        super(message);
        this.status = status;
        this.code = code;
        this.reason = reason;
        this.retryAfterSeconds = retryAfterSeconds;
    }
}
const endpoint = (input, action) => `${input.accountBaseUrl.replace(/\/$/, "")}/${action}`;
async function call(input, action, method, payload) {
    const response = await fetch(endpoint(input, action), {
        method,
        headers: { accept: "application/json", "x-conta": "1", ...(payload === undefined ? {} : { "content-type": "application/json" }) },
        body: payload === undefined ? undefined : JSON.stringify(payload),
        credentials: "same-origin",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        signal: input.signal,
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
        const error = body?.error ?? {};
        const header = Number(response.headers.get("retry-after"));
        throw new RestaurantsAccountError(error.message ?? "Não foi possível concluir. Tente de novo.", response.status, error.code ?? "TEMPORARY", error.reason ?? null, Number.isFinite(header) && header > 0 ? header : null);
    }
    if (!body || typeof body !== "object" || !("data" in body))
        throw new RestaurantsAccountError("Resposta inválida.", 502, "TEMPORARY", null, null);
    return body.data;
}
/** O nome do cookie legível que diz que talvez haja sessão (valor `1`). O da sessão é `HttpOnly`. */
export const accountHintCookie = (restaurantKey) => `conta-${restaurantKey}`;
/** Lê o cookie de aviso, sem rede. `false`: não há sessão neste navegador. */
export function accountMaybeSignedIn(restaurantKey, cookies = typeof document === "undefined" ? "" : document.cookie) {
    const name = `${accountHintCookie(restaurantKey)}=`;
    return cookies.split(";").some((part) => part.trim().startsWith(name) && part.trim().slice(name.length) === "1");
}
/** Apaga o cookie de aviso neste navegador (o da sessão é `HttpOnly`: só o Engine o apaga). */
export function forgetAccountHint(restaurantKey) {
    if (typeof document === "undefined")
        return;
    const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${accountHintCookie(restaurantKey)}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
}
/** Se a casa tem conta de cliente e se aceita cadastros. `null`: a casa não tem o recurso (404). */
export async function fetchAccountConfig(input) {
    try {
        return await call(input, "config", "GET");
    }
    catch (error) {
        if (error instanceof RestaurantsAccountError && error.status === 404)
            return null;
        throw error;
    }
}
/**
 * Pede o cadastro: o Engine manda um código ao e-mail e guarda o pedido neste navegador por 15
 * minutos. A resposta é a mesma se o e-mail já tiver conta (o e-mail que chega é que avisa).
 */
export async function signUp(input) {
    await call(input, "signup", "POST", input.signup);
}
/** Confirma o cadastro com o código do e-mail, no mesmo navegador do pedido. A conta nasce e a pessoa já entra. */
export async function confirmSignUp(input) {
    return (await call(input, "signup-confirm", "POST", { code: input.code })).account;
}
/** Manda outro código para o pedido em curso (cadastro ou recuperação). No máximo um por minuto. */
export async function resendAccountCode(input) {
    await call(input, "code-resend", "POST", {});
}
/** Entra. Erro de e-mail ou de senha responde igual (`invalid_credentials`). `captcha`: como em `signUp`. */
export async function signIn(input) {
    return (await call(input, "login", "POST", { email: input.email, password: input.password, ...(input.captcha ? { captcha: input.captcha } : {}) })).account;
}
/** Sai deste navegador. */
export async function signOut(input) {
    await call(input, "logout", "POST", {});
}
/** Pede o código de recuperação. A resposta é a mesma se o e-mail não tiver conta. */
export async function requestPasswordReset(input) {
    await call(input, "password-forgot", "POST", { email: input.email, ...(input.captcha ? { captcha: input.captcha } : {}) });
}
/** Troca a senha com o código do e-mail, no mesmo navegador do pedido. Encerra as outras sessões e entra. */
export async function resetPassword(input) {
    return (await call(input, "password-reset", "POST", { code: input.code, password: input.password })).account;
}
/** Troca a senha com a senha atual. Encerra as sessões dos outros aparelhos. */
export async function changePassword(input) {
    await call(input, "password-change", "POST", { current: input.current, password: input.password });
}
/**
 * A conta desta sessão. `null`: não há sessão (401; o Engine apaga o cookie de aviso) ou a casa
 * não tem mais o recurso (404). No segundo caso o Engine não responde pela casa e o cookie de aviso
 * fica: apague-o com `forgetAccountHint`, para o site parar de perguntar a cada visita.
 */
export async function fetchAccount(input) {
    try {
        return (await call(input, "me", "GET")).account;
    }
    catch (error) {
        if (error instanceof RestaurantsAccountError && (error.status === 401 || error.status === 404))
            return null;
        throw error;
    }
}
/** Corrige o nome, o WhatsApp (`null` apaga) ou a autorização de novidades. */
export async function updateAccount(input) {
    return (await call(input, "me", "PATCH", input.changes)).account;
}
/** As encomendas e as reservas feitas com a pessoa logada, das mais recentes para as mais antigas. */
export async function fetchAccountHistory(input) {
    return call(input, "history", "GET");
}
/**
 * Avisa a conta, **antes** de enviar, do token da encomenda (o do recibo) ou da reserva (o de
 * gerenciar). Ao gravar, o Engine liga o pedido à conta. Nunca lança: se falhar, o pedido é feito
 * do mesmo jeito, só não aparece em Minha conta. Devolve se o aviso foi aceito.
 */
export async function announceAccountOrder(input) {
    try {
        await call(input, "intents", "POST", { kind: input.kind, token: input.token });
        return true;
    }
    catch {
        return false;
    }
}
/** Baixa os dados da conta. Pede a senha digitada na hora. */
export async function exportAccount(input) {
    return (await call(input, "export", "POST", { password: input.password })).export;
}
/** Apaga a conta de vez. Pede a senha digitada na hora. */
export async function deleteAccount(input) {
    await call(input, "delete", "POST", { password: input.password });
}
