# Testes de Performance 

Este documento consolida a estrutura e os resultados obtidos nas suítes de **Testes de Integração (Supertest/Jest)** e **Testes de Performance/Carga (K6)** para a **eCommerce Performance Lab API**.

---

## 1. Testes de Integração (Jest + Supertest)

A suíte funcional valida os fluxos críticos da aplicação e as regras de controle de acesso via JWT.

* **Cobertura Funcional:** Registro e autenticação de usuários, proteção de rotas com token `Bearer`, CRUD de produtos, busca filtrada, fluxo completo de carrinho, fechamento de pedido e dedução de estoque.
* **Segurança e Regras de Negócio:**
  * Bloqueio de acesso não autenticado (`HTTP 401`) em 16 rotas protegidas e rejeição de tokens inválidos.
  * Controle de permissões (`HTTP 403`) impedindo usuários comuns de criar ou excluir produtos.
  * Validação de estoque insuficiente (`HTTP 400/422`) e tratamento de recursos inexistentes (`HTTP 404`).
* **Boas Práticas Aplicadas:** Isolamento de estado entre testes (`beforeEach`), reutilização de autenticação via *helpers* (`createAndAuthenticateUser`) e validação via API sem acoplamento direto ao banco em memória (`db`).

---

## 2. Testes de Performance (K6)

A suíte de carga avalia o comportamento da API sob estresse combinando modelos de carga aberta e fechada.

* **Arquitetura Modular:**
  * `config/`: Variáveis de ambiente (`BASE_URL`) e configuração de cenários (`ramping-vus` e `ramping-arrival-rate`).
  * `data/`: Massa externa (`users.json`) carregada em memória compartilhada via `SharedArray`.
  * `helpers/`: Geração dinâmica de usuários únicos por VU/iteração e métricas customizadas (`Trend`, `Rate`, `Counter`).
  * `tests/`: Fluxo transacional completo (`ecommerce.js`) e isolamento de leitura (`bonus.js`).
* **Otimizações no Script K6:**
  * Pré-carga de usuários e consulta de IDs de produtos reais com estoque positivo na fase `setup()`.
  * Cache de token JWT por Virtual User (`vuToken`), evitando sobrecarga artificial no endpoint de login.
  * Uso de *tags* por endpoint (`catalog`, `orders`, `cart_add`) para rastreamento granular de latência.

---

## 3. Resultados e Gargalos Identificados (SLOs)

**Critérios de Aceite (SLO da API):** Latência média de até **400 ms** e taxa de erros inferior a **1%**.

### Execução Principal (`tests/ecommerce.js`)
* **Volume:** 1.710 requisições | **Duração média global:** 50,88 ms (`p95`: 74,83 ms).
* **Diagnóstico:** Taxa de falhas HTTP de **4,91%** e taxa de sucesso do checkout (`checkout_success_rate`) em **15,15%** (15/99), revelando degradação no fluxo transacional sob concorrência.

### Isolamento de Gargalos de Leitura (`tests/bonus.js`)
Executado sob carga aberta (`ramping-arrival-rate` de 10 até 70 req/s, média de ~51,41 req/s):

| Endpoint | Duração Média | Status / Falhas | Diagnóstico |
| :--- | :---: | :---: | :--- |
| `GET /products?page=1&limit=20` | **611,21 ms** | 100% HTTP 200 (0% erro) | **Viola o SLO** (+52% acima do limite de 400 ms) |
| `GET /search/products?q=Notebook&page=1&limit=20` | **1,40 s (1.400 ms)** | 100% HTTP 200 (0% erro) | **Viola o SLO** (3,5x acima do limite de 400 ms) |

---

## 4. Artefatos do Repositório

* `dashboard-ecommerce.html` — Relatório visual da execução completa.
* `bonus-products.html` e `bonus-search.html` — Dashboards individuais dos endpoints que violaram o SLO de latência.
* `evidencias_bonus_performance_k6.pdf` — Relatório técnico com prints, métricas e análise de causa raiz.