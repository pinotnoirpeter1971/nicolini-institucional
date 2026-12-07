(function () {
  'use strict';

  var config = window.CAPILANO_ENGINE || {};
  var base = String(config.reservationApiBaseUrl || config.apiBaseUrl || '').replace(/\/$/, '');
  var restaurantKey = String(config.restaurantKey || '');
  var resource = base + '/api/v1/public/restaurants/' + encodeURIComponent(restaurantKey) + '/reservations';

  function randomIdempotencyKey() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    var bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    var hex = Array.prototype.map.call(bytes, function (byte) { return byte.toString(16).padStart(2, '0'); }).join('');
    return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
  }

  function randomManageToken() {
    var bytes = new Uint8Array(32);
    window.crypto.getRandomValues(bytes);
    var binary = '';
    bytes.forEach(function (byte) { binary += String.fromCharCode(byte); });
    return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function ApiError(message, status, code, details) {
    this.name = 'ReservationApiError';
    this.message = message;
    this.status = status;
    this.code = code || null;
    this.details = details || null;
  }
  ApiError.prototype = Object.create(Error.prototype);
  ApiError.prototype.constructor = ApiError;

  async function request(path, options) {
    if (!base || !restaurantKey) {
      throw new ApiError('As reservas ainda não foram configuradas.', 0, 'NOT_CONFIGURED');
    }

    var controller = new AbortController();
    var timer = window.setTimeout(function () { controller.abort(); }, 12000);
    var init = Object.assign({
      method: 'GET',
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { Accept: 'application/json' },
      signal: controller.signal
    }, options || {});

    if (init.body) {
      init.headers = Object.assign({}, init.headers, { 'Content-Type': 'application/json' });
    }

    try {
      var response = await fetch(resource + path, init);
      var payload = null;
      try { payload = await response.json(); } catch (_) { /* resposta vazia ou inválida */ }
      if (!response.ok) {
        var error = payload && payload.error ? payload.error : payload;
        throw new ApiError(
          error && error.message ? error.message : 'Não foi possível concluir a reserva.',
          response.status,
          error && error.code,
          error && error.details
        );
      }
      if (!payload || typeof payload !== 'object') {
        throw new ApiError('O serviço de reservas respondeu de forma inesperada.', response.status, 'INVALID_RESPONSE');
      }
      if (!Object.prototype.hasOwnProperty.call(payload, 'data')) {
        throw new ApiError('O serviço de reservas respondeu de forma inesperada.', response.status, 'INVALID_RESPONSE');
      }
      return payload.data;
    } catch (error) {
      if (error && error.name === 'AbortError') {
        throw new ApiError('O serviço demorou para responder. Tente novamente.', 0, 'TIMEOUT');
      }
      if (error instanceof ApiError) throw error;
      throw new ApiError('Não foi possível falar com o serviço de reservas.', 0, 'NETWORK_ERROR');
    } finally {
      window.clearTimeout(timer);
    }
  }

  /* --- Conta de cliente (Engine D-162) -------------------------------------
   * Quem está logado no site reserva com os dados da conta, e a reserva aparece
   * em Minha conta. O site grava um cookie de aviso legível (conta-<casa>=1)
   * junto do cookie da sessão, que é HttpOnly. SEM o aviso, nada aqui chama a
   * rede: quem não tem conta reserva exatamente como sempre.
   *
   * A conta não fala direto com o Engine: chama /conta-api/<ação> no próprio
   * domínio (o site repassa, next.config.ts), com o cookie da sessão
   * (credentials same-origin) e o cabeçalho X-Conta. Nada daqui lança nem segura
   * a reserva: a espera é curta, e qualquer falha vale como "sem conta" (o 401 e
   * o 404 do Engine também; no 404 o aviso é apagado, ver forgetAccountHint). */
  var ACCOUNT_BASE = '/conta-api';
  var ACCOUNT_TIMEOUT_MS = 2500;

  function accountMaybeSignedIn() {
    if (!restaurantKey) return false;
    var name = 'conta-' + restaurantKey + '=';
    return String(document.cookie || '').split(';').some(function (part) {
      var item = part.trim();
      return item.indexOf(name) === 0 && item.slice(name.length) === '1';
    });
  }

  /* A casa sem a conta (o recurso desligado no Engine) responde 404 e, diferente do 401, não apaga
   * o cookie de aviso, que dura até um ano: apagá-lo aqui é o que impede uma chamada a /conta-api a
   * cada visita ao menu. Só vale a resposta do Engine (JSON com `error`): o 404 do próprio site (no
   * laboratório, que responde pela conta simulada sem repasse) não diz nada sobre a sessão. */
  function forgetAccountHint() {
    var secure = window.location && window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = 'conta-' + restaurantKey + '=; Path=/; Max-Age=0; SameSite=Lax' + secure;
  }

  function accountCall(action, body) {
    if (!accountMaybeSignedIn()) return Promise.resolve(null);
    var controller = new AbortController();
    var timer = window.setTimeout(function () { controller.abort(); }, ACCOUNT_TIMEOUT_MS);
    var headers = { Accept: 'application/json', 'X-Conta': '1' };
    if (body) headers['Content-Type'] = 'application/json';
    function done(data) {
      window.clearTimeout(timer);
      return data;
    }
    try {
      return fetch(ACCOUNT_BASE + '/' + action, {
        method: body ? 'POST' : 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
        referrerPolicy: 'no-referrer',
        headers: headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal
      }).then(function (response) {
        if (response.status === 404) {
          return response.json().then(function (payload) {
            if (payload && payload.error) forgetAccountHint();
            return null;
          });
        }
        return response.ok ? response.json() : null;
      }).then(function (payload) {
        /* Resposta aceita sem conteúdo (o aviso do token) vale como um objeto vazio. */
        return done(payload && typeof payload === 'object' && 'data' in payload ? payload.data || {} : null);
      }).catch(function () {
        return done(null);
      });
    } catch (_) {
      return Promise.resolve(done(null));
    }
  }

  var account = Object.freeze({
    maybeSignedIn: accountMaybeSignedIn,
    /* Os dados da conta ({ name, email, phone }), ou null (sem sessão, falha ou demora). */
    profile: function () {
      return accountCall('me').then(function (data) { return data && data.account ? data.account : null; });
    },
    /* Avisa a conta do token de gerenciar, ANTES de criar a reserva: é o que liga a reserva à conta.
     * Devolve se o aviso foi aceito; a reserva segue de qualquer jeito. */
    announce: function (manageToken) {
      return accountCall('intents', { kind: 'reservation', token: manageToken }).then(function (data) { return !!data; });
    }
  });

  window.BISTRO_RESERVATIONS = Object.freeze({
    randomIdempotencyKey: randomIdempotencyKey,
    randomManageToken: randomManageToken,
    account: account,
    /* O aviso de guarda de dados na reserva só aparece com a política nova no ar (engine-config.js). */
    customerRecordNotice: config.customerRecordNotice === true,
    config: function () { return request('/config'); },
    availability: function (date, partySize) {
      return request('/availability?date=' + encodeURIComponent(date) + '&partySize=' + encodeURIComponent(partySize));
    },
    availabilityForManagement: function (date, partySize, manageToken) {
      return request('/availability', {
        method: 'POST',
        body: JSON.stringify({ date: date, partySize: partySize, manageToken: manageToken })
      });
    },
    create: function (data) {
      return request('', { method: 'POST', body: JSON.stringify(data) });
    },
    manage: function (manageToken) {
      return request('/manage', { method: 'POST', body: JSON.stringify({ manageToken: manageToken }) });
    },
    cancel: function (manageToken, expectedRevision) {
      return request('/cancel', {
        method: 'POST',
        body: JSON.stringify({ manageToken: manageToken, expectedRevision: expectedRevision })
      });
    },
    reschedule: function (manageToken, expectedRevision, date, arrivalTime) {
      return request('/reschedule', {
        method: 'POST',
        body: JSON.stringify({
          manageToken: manageToken,
          expectedRevision: expectedRevision,
          date: date,
          arrivalTime: arrivalTime
        })
      });
    }
  });
})();
