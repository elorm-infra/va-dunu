import { startForgeRehearsal } from '../server/forge/rehearsal-http.mjs';

try {
  const runtime = await startForgeRehearsal({ customerPreview: true });
  console.log('Local synthetic customer preview. No sale or provider connection.');
  console.log(runtime.customerUrl);
  const stop = () => { void runtime.close().catch(() => { process.exitCode = 1; }); };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
