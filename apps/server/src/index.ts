import { buildApp } from './app.js';
import { env } from './config/env.js';

async function main(): Promise<void> {
  const app = await buildApp();

  try {
    await app.listen({
      host: env.SERVER_HOST,
      port: env.SERVER_PORT,
    });

    app.log.info(`🚀 TeleDrive API running at http://${env.SERVER_HOST}:${env.SERVER_PORT}`);
    app.log.info(`📚 API Docs at http://${env.SERVER_HOST}:${env.SERVER_PORT}/docs`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

void main();
