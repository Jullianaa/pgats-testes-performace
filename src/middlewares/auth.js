const jwt = require('jsonwebtoken');
const { db } = require('../storage/db');
const SECRET = process.env.JWT_SECRET || 'ecommerce-performance-lab-local-secret';
module.exports = function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Token Bearer obrigatório' });
  try { const payload = jwt.verify(token, SECRET); const user = db.users.find(u => u.id === payload.userId);
    if (!user) return res.status(401).json({ error: 'Usuário não encontrado' });
    req.user = user; next();
  } catch { return res.status(401).json({ error: 'Token inválido ou expirado' }); }
};
module.exports.SECRET = SECRET;
