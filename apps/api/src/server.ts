import 'dotenv/config';
import { createApp } from './app.js';

const rawPort = process.env.PORT ?? '3001';
const port = Number.parseInt(rawPort, 10);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT environment variable: ${rawPort}`);
}

const app = createApp();

app.listen(port, () => {
  console.log(`dockclaim-api listening on port ${port}`);
});
