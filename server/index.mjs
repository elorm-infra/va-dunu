import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApiRequest } from './handler.mjs';
import { isSupabaseConfigured } from './store.mjs';

export function createApiRequestListener(handler = handleApiRequest, logger = console) {
  return (req, res) => {
    Promise.resolve()
      .then(() => handler(req, res))
      .catch((err) => {
        logger.error('Unhandled API request error:', err);
        if (!res.headersSent && !res.writableEnded) {
          res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Internal server error' }));
        }
      });
  };
}

export function createApiServer(handler = handleApiRequest, logger = console) {
  return http.createServer(createApiRequestListener(handler, logger));
}

const isMain = Boolean(
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
);

if (isMain) {
  const PORT = Number(process.env.PORT || 8787);
  const server = createApiServer();
  server.listen(PORT, '127.0.0.1', () => {
    const engine = isSupabaseConfigured() ? 'supabase-postgres' : 'node-sqlite';
    console.log(`Va Dunu API running on http://127.0.0.1:${PORT} (engine: ${engine})`);
  });
}
