import http from 'k6/http';
import { check } from 'k6';

import { BASE_URL } from '../config/env.js';

const endpointName = __ENV.ENDPOINT || 'products';
const endpoints = {
  products: {
    path: '/products?page=1&limit=20',
    tag: 'products',
  },
  search: {
    path: '/search/products?q=Notebook&page=1&limit=20',
    tag: 'search_products',
  },
};
const endpoint = endpoints[endpointName];

if (!endpoint) {
  throw new Error(`ENDPOINT inválido: ${endpointName}. Use "products" ou "search".`);
}

export const options = {
  scenarios: {
    bonus_endpoint_over_60_rps: {
      executor: 'ramping-arrival-rate',
      exec: 'bonusEndpointFlow',
      startRate: 10,
      timeUnit: '1s',
      preAllocatedVUs: 150,
      maxVUs: 200,
      stages: [
        { duration: '20s', target: 70 },
        { duration: '30s', target: 70 },
        { duration: '20s', target: 0 },
      ],
    },
  },
  thresholds: {
    [`http_req_duration{endpoint:${endpoint.tag}}`]: ['avg<400'],
    [`http_req_failed{endpoint:${endpoint.tag}}`]: ['rate<0.01'],
  },
};

export function bonusEndpointFlow() {
  const response = http.get(`${BASE_URL}${endpoint.path}`, {
    tags: { endpoint: endpoint.tag },
  });

  check(response, {
    [`${endpointName}: HTTP 200`]: (res) => res.status === 200,
  });
}
