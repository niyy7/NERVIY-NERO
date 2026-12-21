import { loadConfig } from './config/env.js';
import { buildNexusCoreApp } from './app.js';
import { emitStructuredLog } from './utils/logger.js';

async function main() {
  const config = loadConfig();
  const app = await buildNexusCoreApp(config);

  await app.listen({ port: config.port, host: config.host });
  emitStructuredLog('info', 'nexus_core_started', {
    host: config.host,
    port: config.port,
    budgetTier: config.budgetTier,
  });
}

main().catch((err) => {
  emitStructuredLog('error', 'nexus_core_boot_failed', {
    message: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
