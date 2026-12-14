export const scenarios = {
  // 1. Modelo Fechado: baseado em VUs com Ramp-up, Platô e Ramp-down
  jornada_compra_fechado: {
    executor: 'ramping-vus',
    exec: 'checkoutFlow',
    startVUs: 0,
    stages: [
      { duration: '20s', target: 5 }, // Ramp-up
      { duration: '40s', target: 5 }, // Platô
      { duration: '20s', target: 0 },  // Ramp-down
    ],
    gracefulRampDown: '10s',
  },

  // 2. Modelo Aberto: baseado em Throughput (requisições/segundo) independente da latência
  catalogo_aberto: {
    executor: 'ramping-arrival-rate',
    exec: 'catalogBrowseFlow',
    startRate: 5,
    timeUnit: '1s',
    preAllocatedVUs: 20,
    maxVUs: 60,
    stages: [
      { duration: '20s', target: 20 }, // Sobe para 20 req/s
      { duration: '40s', target: 20 }, // Mantém 20 req/s
      { duration: '20s', target: 0 },  // Desacelera para 0 req/s
    ],
  },
};