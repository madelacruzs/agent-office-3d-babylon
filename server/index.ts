import path from 'node:path';
import { loadConfig } from './config.js';
import { createBridge } from './bridge.js';

const root = process.cwd();
const config = await loadConfig(root);
const dev = process.argv.includes('--dev');
const vite = dev ? await (await import('vite')).createServer({
  root, server: { middlewareMode: true, hmr: false, fs: { allow: [root] } }, appType: 'spa',
}) : undefined;
const { server, sockets } = createBridge({
  ...config,
  staticRoot: path.resolve(root, 'dist'),
  middleware: vite?.middlewares,
});
server.on('error', error => {
  console.error(`Office could not start: ${error.message}`);
  process.exitCode = 1;
  void vite?.close();
  server.close();
});
server.listen(config.port, '127.0.0.1', () => {
  console.log(`Agent Office: http://127.0.0.1:${config.port}`);
  console.log('Read-only monitoring. No model calls. Connect Copilot CLI hooks or a normalized event adapter.');
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    for (const socket of sockets.clients) socket.terminate();
    server.close(); server.closeAllConnections(); void vite?.close();
  });
}
