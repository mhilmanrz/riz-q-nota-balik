const express = require('express');
const { authenticate } = require('../middleware/auth');
const auth = require('../controllers/authController');
const nota = require('../controllers/notaBalikController');
const periode = require('../controllers/periodeController');

const router = express.Router();

// Publik
router.post('/auth/login', auth.login);

// Wajib login
router.use(authenticate);
router.get('/auth/me', auth.me);

router.get('/nota-balik', nota.list);
router.get('/nota-balik/pengirim', nota.listPengirim); // harus sebelum /:id
router.post('/nota-balik', nota.create);
router.get('/nota-balik/:id', nota.getById);
router.put('/nota-balik/:id', nota.update);
router.delete('/nota-balik/:id', nota.remove);

// Buka/tutup buku (periode) — sama dengan endpoint di pembukuan-semangka
router.get('/periode', periode.getAll);
router.get('/periode/aktif', periode.getAktif);
router.post('/periode/buka', periode.bukaBuku);
router.put('/periode/tutup', periode.tutupBuku);
router.put('/periode/:id', periode.update);
router.delete('/periode/:id', periode.remove);

module.exports = router;
