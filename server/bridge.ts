import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { eventSchema } from '../shared/protocol.js';
import { OfficeState } from './state.js';

type Middleware = (request: IncomingMessage, response: ServerResponse, next: () => void) => void;
interface BridgeOptions {
  token: string;
  port: number;
  state?: OfficeState;
  staticRoot?: string;
  middleware?: Middleware;
}
const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

export function createBridge(options: BridgeOptions) {
  const state = options.state ?? new OfficeState();
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  const alive = new WeakSet<WebSocket>();
  const localHost = (request: IncomingMessage) =>
    request.headers.host === `127.0.0.1:${options.port}`;
  const originAllowed = (request: IncomingMessage) =>
    !request.headers.origin || request.headers.origin === `http://127.0.0.1:${options.port}`;
  function json(response: ServerResponse, status: number, body: object) {
    response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify(body));
  }
  function broadcast() {
    const data = JSON.stringify(state.snapshot());
    for (const socket of sockets.clients) {
      if (socket.bufferedAmount > 1024 * 1024) socket.terminate();
      else if (socket.readyState === WebSocket.OPEN) socket.send(data);
    }
  }
  const server = createServer((request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:; frame-ancestors 'none'");
    if (!localHost(request) || !originAllowed(request)) {
      json(response, 403, { error: 'Only the exact loopback host and same origin are allowed.' }); return;
    }
    void handle(request, response).catch(error => {
      console.error('Bridge request failed:', error instanceof Error ? error.message : 'unknown failure');
      if (!response.headersSent) json(response, 500, { error: 'Bridge request failed.' });
      else response.destroy();
    });
  });
  async function handle(request: IncomingMessage, response: ServerResponse) {
    const url = new URL(request.url ?? '/', `http://127.0.0.1:${options.port}`);
    let pathname: string;
    try { pathname = decodeURIComponent(url.pathname); }
    catch { json(response, 400, { error: 'Invalid URL.' }); return; }
    if (pathname.split(/[\\/]/).some(segment => /^(\.local|\.git|\.env(?:\..*)?)$/i.test(segment))) {
      json(response, 403, { error: 'Private files are not served.' }); return;
    }
    if (url.pathname === '/api/events' && request.method === 'POST') {
      if (request.headers.origin) { json(response, 403, { error: 'Browser ingestion is disabled.' }); return; }
      const supplied = Buffer.from(request.headers.authorization ?? '');
      const expected = Buffer.from(`Bearer ${options.token}`);
      if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
        json(response, 401, { error: 'Invalid bridge credentials.' }); return;
      }
      if (request.headers['content-type'] !== 'application/json') {
        json(response, 415, { error: 'Use application/json.' }); return;
      }
      let bytes = 0;
      const chunks: Buffer[] = [];
      for await (const chunk of request) {
        bytes += Buffer.byteLength(chunk);
        if (bytes > 8192) { json(response, 413, { error: 'Event exceeds 8 KiB.' }); return; }
        chunks.push(Buffer.from(chunk));
      }
      let value: unknown;
      try { value = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch { json(response, 400, { error: 'Invalid JSON.' }); return; }
      const parsed = eventSchema.safeParse(value);
      if (!parsed.success || parsed.data.timestamp > Date.now() + 60_000) {
        json(response, 400, { error: 'Invalid sanitized event schema or future timestamp.' }); return;
      }
      try {
        const accepted = state.accept(parsed.data);
        if (accepted) broadcast();
        json(response, 200, { accepted });
      } catch (error) {
        json(response, 409, { error: error instanceof Error ? error.message : 'State capacity exceeded.' });
      }
      return;
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      json(response, 405, { error: 'Read-only office; no agent controls.' }); return;
    }
    if (url.pathname === '/api/health') {
      json(response, 200, { ok: true, protocolVersion: 1, provider: 'normalized-events', agents: state.snapshot().agents.length }); return;
    }
    if (url.pathname === '/api/snapshot') { json(response, 200, state.snapshot()); return; }
    if (url.pathname.startsWith('/api/')) { json(response, 404, { error: 'Unknown endpoint.' }); return; }
    if (options.middleware) {
      options.middleware(request, response, () => json(response, 404, { error: 'Not found.' }));
      return;
    }
    if (!options.staticRoot) { json(response, 404, { error: 'UI not built.' }); return; }
    const file = path.resolve(options.staticRoot, `.${pathname === '/' ? '/index.html' : pathname}`);
    if (!file.startsWith(options.staticRoot + path.sep)) { json(response, 403, { error: 'Invalid path.' }); return; }
    if (pathname.split(/[\\/]/).some(segment => segment.startsWith('.'))) {
      json(response, 403, { error: 'Private files are not served.' }); return;
    }
    try {
      const data = await readFile(file);
      response.writeHead(200, { 'Content-Type': mime[path.extname(file)] ?? 'application/octet-stream' });
      response.end(request.method === 'HEAD' ? undefined : data);
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
        json(response, 404, { error: 'Not found. Run npm run build first.' });
      } else throw error;
    }
  }
  server.on('upgrade', (request, socket, head) => {
    if (!localHost(request) || request.headers.origin !== `http://127.0.0.1:${options.port}` || request.url !== '/ws') {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return;
    }
    if (sockets.clients.size >= 16) { socket.destroy(); return; }
    sockets.handleUpgrade(request, socket, head, client => sockets.emit('connection', client, request));
  });
  sockets.on('connection', socket => {
    alive.add(socket);
    socket.on('pong', () => alive.add(socket));
    socket.on('error', () => {
      console.warn('Office stream connection failed.');
      socket.terminate();
    });
    socket.send(JSON.stringify(state.snapshot()));
    socket.on('message', () => socket.close(1008, 'Read-only stream'));
  });
  const interval = setInterval(() => {
    for (const socket of sockets.clients) {
      if (!alive.has(socket)) socket.terminate();
      else { alive.delete(socket); socket.ping(); }
    }
    broadcast();
  }, 15_000);
  interval.unref();
  server.on('close', () => { clearInterval(interval); for (const socket of sockets.clients) socket.terminate(); sockets.close(); });
  server.requestTimeout = 5000;
  server.headersTimeout = 5000;
  return { server, state, sockets };
}
