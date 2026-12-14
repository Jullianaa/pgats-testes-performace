const request = require('supertest');
const { app, seed } = require('../src/app');

/**
 * Helper: Autentica um usuário existente e retorna o token JWT.
 */
async function loginAs(email, password = '123456') {
  const response = await request(app)
    .post('/auth/login')
    .send({ email, password });

  return response.body.token;
}

/**
 * Helper: Registra um novo usuário, realiza o login e retorna o token JWT e os dados.
 */
async function createAndAuthenticateUser({ name, email, password = '123456' }) {
  await request(app)
    .post('/auth/register')
    .send({ name, email, password });

  const token = await loginAs(email, password);
  return { token, email };
}

let adminToken;

// Reinicia o estado do banco antes de CADA teste para evitar efeitos colaterais entre eles
beforeEach(async () => {
  await seed();
  adminToken = await loginAs('admin@ecommerce.local', '123456');
});

describe('Fluxos principais da aplicação', () => {
  test('registra e autentica usuário; protege /auth/me por JWT', async () => {
    const { token } = await createAndAuthenticateUser({
      name: 'Teste',
      email: 'teste@example.local',
    });

    expect(token).toBeTruthy();

    // Acessa rota protegida com token válido
    const meResponse = await request(app)
      .get('/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(meResponse.status).toBe(200);
    expect(meResponse.body.user.email).toBe('teste@example.local');

    // Bloqueia acesso sem token
    const unauthenticatedResponse = await request(app).get('/auth/me');
    expect(unauthenticatedResponse.status).toBe(401);
  });

  test('cria produto protegido e consulta produto', async () => {
    const createResponse = await request(app)
      .post('/products')
      .set('Authorization', `Bearer ${adminToken}`) .send({ name: 'Produto de teste', categoryId: 1, price: 15, stock: 8 });  expect(createResponse.status).toBe(201); expect(createResponse.body.id).toBeDefined();  // Consulta o produto pela rota pública const getResponse = await request(app).get(`/products/${createResponse.body.id}`);
    expect(getResponse.status).toBe(200);
    expect(getResponse.body.name).toBe('Produto de teste');
  });

  test('busca produtos por texto e filtro', async () => {
    const response = await request(app).get(
      '/search/products?q=Notebook&category=Electronics&limit=2'
    );

    expect(response.status).toBe(200);
    expect(response.body.items.length).toBeGreaterThan(0);
    expect(response.body.items.length).toBeLessThanOrEqual(2);

    // Valida o conteúdo retornado sem depender de suposições
    for (const item of response.body.items) {
      expect(item.name.toLowerCase()).toContain('notebook');
    }
  });

  test('adiciona item ao carrinho, cria pedido e atualiza estoque via API', async () => {
    const { token: buyerToken } = await createAndAuthenticateUser({
      name: 'Comprador',
      email: 'comprador@example.local',
    });

    // 1. Consulta produtos disponíveis pela API (sem acoplar ao objeto interno db)
    const listResponse = await request(app).get('/products');
    expect(listResponse.status).toBe(200);

    const targetProduct = listResponse.body.items
      ? listResponse.body.items[0]
      : listResponse.body[0];
    const startingStock = targetProduct.stock;
    const quantityToBuy = 2;

    // 2. Adiciona item ao carrinho
    const addCartResponse = await request(app)
      .post('/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`) .send({ productId: targetProduct.id, quantity: quantityToBuy }); expect(addCartResponse.status).toBe(201);  // 3. Finaliza o pedido const orderResponse = await request(app) .post('/orders') .set('Authorization', `Bearer ${buyerToken}`);
    expect(orderResponse.status).toBe(201);
    expect(orderResponse.body.total).toBe(
      Number((targetProduct.price * quantityToBuy).toFixed(2))
    );

    // 4. Verifica a atualização do estoque consultando o endpoint do produto
    const updatedProductResponse = await request(app).get(`/products/${targetProduct.id}`); expect(updatedProductResponse.body.stock).toBe(startingStock - quantityToBuy);  // 5. Confirma consulta do pedido pelo ID const lookupResponse = await request(app) .get(`/orders/${orderResponse