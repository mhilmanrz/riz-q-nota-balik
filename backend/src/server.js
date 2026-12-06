const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const app = require('./app');

const PORT = Number(process.env.PORT || 5050);

app.listen(PORT, () => {
  console.log(`🧾 RIZ-Q Nota Balik API berjalan di http://localhost:${PORT}`);
});
