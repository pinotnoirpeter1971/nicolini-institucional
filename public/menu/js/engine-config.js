window.CAPILANO_ENGINE = Object.freeze({
  sdkVersion: '0.2.0',
  apiBaseUrl: 'https://gestao.capilanocreative.com',
  publicApiBaseUrl: '/menu-engine',
  reservationApiBaseUrl: 'https://gestao.capilanocreative.com',
  restaurantKey: 'nicolini',
  // O aviso de guarda de dados na reserva (conta de cliente, Engine D-162). É a mesma chave
  // `politicaDeContasNoAr` de src/site.ts, que este app estático não lê: as duas mudam juntas,
  // quando Pedro aprovar a política nova (o next.config.ts derruba o build se ficarem diferentes).
  customerRecordNotice: false
});
