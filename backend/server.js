'use strict';

require('dotenv').config();

const app = require('./src/app');

const PORT = process.env.PORT || 4000;

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`LabLink backend listening on http://localhost:${PORT}`);
});
