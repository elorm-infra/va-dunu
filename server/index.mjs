import http from 'node:http';
import { handleApiRequest } from './handler.mjs';
import { isSupabaseConfigured } from './store.mjs';

const PORT = Number(process.env.PORT || 8787);

const server = http.createServer((req, res) => {
  void handleApiRequest(req, res);
});

server.listen(PORT, '127.0.0.1', () => {
  const engine = isSupabaseConfigured() ? 'supabase-postgres' : 'node-sqlite';
  console.log(`Va Dunu API running on http://127.0.0.1:${PORT} (engine: ${engine})`);
});
