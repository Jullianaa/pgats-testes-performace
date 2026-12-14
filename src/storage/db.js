const db = { users: [], categories: [], products: [], carts: new Map(), orders: [] };
let ids = { user: 1, category: 1, product: 1, order: 1 };
function nextId(type) { return ids[type]++; }
function resetIds() { ids = { user: 1, category: 1, product: 1, order: 1 }; }
function resetDb() { db.users=[]; db.categories=[]; db.products=[]; db.carts=new Map(); db.orders=[]; resetIds(); }
module.exports = { db, nextId, resetDb };
