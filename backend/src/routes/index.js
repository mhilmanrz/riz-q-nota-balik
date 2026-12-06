const express = require('express');
const { authenticate } = require('../middleware/auth');
const auth = require('../controllers/authController');
const nota = require('../controllers/notaBalikController');

const router = express.Router();

// Publik
router.post('/auth/login', auth.login);

// Wajib login
router.use(authenticate);
router.get('/auth/me', auth.me);

router.get('/nota-balik', nota.list);
router.post('/nota-balik', nota.create);
router.get('/nota-balik/:id', nota.getById);
router.put('/nota-balik/:id', nota.update);
router.delete('/nota-balik/:id', nota.remove);

module.exports = router;
