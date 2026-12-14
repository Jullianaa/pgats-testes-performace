import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { SharedArray } from 'k6/data';
import { randomItem } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

import { BASE_URL } from '../config/env.js';
import { scenarios } from '../config/scenarios.js';
import { generateUniqueUser } from '../helpers/dataGenerator.js';
import {
  checkoutDuration,
  checkoutSuccessRate,
  ordersCreatedCounter,
} from '../helpers/metrics.js';

// Carrega a massa de dados uma única vez na memória compartilhada entre todos os VUs
const usersData = new SharedArray('seed-users', () =>
  JSON.parse(open('../data/users.json'))
);

// Cache em nível de VU (persiste entre iterações do mesmo Virtual User)
let vuToken = null;
let cachedProductIds = [];

// Configurações globais de execução e critérios de aceite (SLOs)
export const options = {
  scenarios,
  thresholds: {
    http_req_duration: ['p(95)<1500'],
    http_req_failed: ['rate<0.10'],
    checkout_duration: ['p(95)<1000'],
    checkout_success_rate: ['rate>0.90'],
    // Thresholds específicos por endpoint usando tags
    'http_req_duration{endpoint:catalog}': ['p(95)<500'],
    'http_req_duration{endpoint:orders}': ['p(95)<1000'],
  },
};

/**
 * Helper: Monta cabeçalhos HTTP padrão com suporte opcional a autenticação Bearer.
 */
function buildHeaders(token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

/**
 * Helper: Calcula dinamicamente o número máximo de VUs necessários em qualquer cenário configurado.
 */
function calculateTotalMaxVUs(scenariosConfig) {
  return Object.values(scenariosConfig).reduce((total, sc) => {
    if (sc.maxVUs) return total + sc.maxVUs;
    if (sc.vus) return total + sc.vus;
    if (sc.stages) {
      const peak = sc.stages.reduce((max, s) => Math.max(max, s.target), sc.startVUs || 0);
      return total + peak;
    }
    return total;
  }, 0);
}

/**
 * Setup: Executado uma única vez antes do início da carga.
 * Prepara a massa de usuários pré-registrados e obtém uma lista válida de produtos.
 */
export function setup() {
  const runId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const totalVUs = calculateTotalMaxVUs(scenarios);
  const usersByVu = [];

  // 1. Cria um usuário exclusivo para cada VU previsto
  for (let vu = 1; vu <= totalVUs; vu++) {
    const template = usersData[(vu - 1) % usersData.length];
    const user = generateUniqueUser(`setup_${runId}_vu_${vu}`, template);

    const regRes = http.post(
      `${BASE_URL}/auth/register`,
      JSON.stringify(user),
      { headers: buildHeaders(), tags: { endpoint: 'setup_register' } }
    );

    const created = check(regRes, {
      [`setup: usuário VU ${vu} criado (201)`]: (r) => r.status === 201,
    });

    if (!created) {
      throw new Error(`Falha crítica no setup ao criar usuário VU ${vu}: HTTP ${regRes.status}`);
    }

    usersByVu.push(user);
  }

  // 2. Busca produtos reais do catálogo para evitar erros 404/estoque zerado durante a carga
  const catalogRes = http.get(`${BASE_URL}/products?page=1&limit=100`, {
    tags: { endpoint: 'setup_catalog' },
  });

  let availableProductIds = [];
  if (catalogRes.status === 200) {
    const body = catalogRes.json();
    const items = Array.isArray(body) ? body : body.items || [];
    // Filtra apenas produtos que possuem estoque positivo
    availableProductIds = items.filter((p) => p.stock > 0).map((p) => p.id);
  }

  if (availableProductIds.length === 0) {
    throw new Error('Nenhum produto com estoque disponível encontrado no setup.');
  }

  return { runId, usersByVu, availableProductIds };
}

/**
 * Cenário 1: Jornada de Compra (Modelo Fechado / VUs)
 * Simula cadastro, autenticação, adição ao carrinho e fechamento de pedido.
 */
export function checkoutFlow(data) {
  const user = data.usersByVu[(__VU - 1) % data.usersByVu.length];
  if (!user) {
    throw new Error(`Usuário não encontrado para o VU ${__VU}`);
  }

  // Carrega a lista de produtos no cache local do VU na primeira iteração
  if (cachedProductIds.length === 0) {
    cachedProductIds = data.availableProductIds;
  }

  group('01. Autenticação e Cadastro', () => {
    // Testa o endpoint de cadastro com usuário único por iteração
    const template = usersData[(__VU - 1) % usersData.length];
    const uniqueUser = generateUniqueUser(`vu_${data.runId}_${__VU}_${__ITER}`, template);

    const regRes = http.post(
      `${BASE_URL}/auth/register`,
      JSON.stringify(uniqueUser),
      { headers: buildHeaders(), tags: { endpoint: 'register' } }
    );
    check(regRes, { 'cadastro único (201)': (r) => r.status === 201 });

    // Realiza login apenas se o VU ainda não possuir um token válido em cache
    if (!vuToken) {
      const loginRes = http.post(
        `${BASE_URL}/auth/login`,
        JSON.stringify({ email: user.email, password: user.password }),
        { headers: buildHeaders(), tags: { endpoint: 'login' } }
      );

      const loginOk = check(loginRes, { 'login (200)': (r) => r.status === 200 });
      if (loginOk) {
        vuToken = loginRes.json('token');
      }
    }
  });

  // Se falhou ao obter token, contabiliza falha no checkout e aborta a iteração
  if (!vuToken) {
    checkoutSuccessRate.add(false);
    return;
  }

  sleep(1); // Simula tempo de navegação do usuário (Think Time)

  group('02. Carrinho e Fechamento de Pedido', () => {
    const authHeaders = buildHeaders(vuToken);
    const productId = randomItem(cachedProductIds);

    // Adiciona 1 unidade de um produto válido ao carrinho
    const cartRes = http.post(
      `${BASE_URL}/cart/items`,
      JSON.stringify({ productId, quantity: 1 }),
      { headers: authHeaders, tags: { endpoint: 'cart_add' } }
    );

    const cartAdded = check(cartRes, { 'item adicionado ao carrinho (201)': (r) => r.status === 201 });
    if (!cartAdded) {
      checkoutSuccessRate.add(false);
      // Limpa o token caso tenha expirado (401) para forçar novo login na próxima iteração
      if (cartRes.status === 401) vuToken = null;
      return;
    }

    sleep(1); // Think time antes de confirmar pagamento/pedido

    // Finaliza o pedido
    const orderRes = http.post(`${BASE_URL}/orders`, null, {
      headers: authHeaders,
      tags: { endpoint: 'orders' },
    });

    const orderSuccess = check(orderRes, { 'pedido criado (201)': (r) => r.status === 201 });

    // Registra métricas customizadas
    checkoutDuration.add(orderRes.timings.duration);
    checkoutSuccessRate.add(orderSuccess);

    if (orderSuccess) {
      ordersCreatedCounter.add(1);
    } else if (orderRes.status === 401) {
      vuToken = null;
    }
  });

  sleep(1);
}
