const jwt = require('jsonwebtoken');

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET belum diisi di .env');
  return secret;
}

/** Verifikasi JWT dari header Authorization: Bearer <token> */
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Silakan login terlebih dahulu' });
  }
  try {
    req.user = jwt.verify(header.slice(7), getSecret());
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Sesi login sudah berakhir, silakan login ulang' });
    }
    return res.status(401).json({ error: 'Token tidak valid' });
  }
}

module.exports = { authenticate, getSecret };
