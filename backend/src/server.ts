import { createApp } from './app.js';
import { loadConfig } from './core/config.js';
import { connectDb, disconnectDb } from './db/connection.js';

const config = loadConfig();
await connectDb(config.MONGODB_URI);

const server = createApp(config.CORS_ORIGIN).listen(config.PORT, () => {
  console.log(`TenderLens API listening on port ${config.PORT}`);
});

function shutdown(): void {
  server.close(() => void disconnectDb());
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
