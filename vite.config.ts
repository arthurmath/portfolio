import { defineConfig } from 'vite';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { IncomingMessage, ServerResponse } from 'node:http';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    req.on('error', reject);
  });
}

export default defineConfig({
  server: {
    host: true,
    port: 5175,
    open: true,
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        editor: path.resolve(__dirname, 'editor.html'),
      },
    },
  },
  plugins: [
    {
      name: 'editor-save-api',
      configureServer(server) {
        server.middlewares.use(
          '/api/save',
          async (req: IncomingMessage, res: ServerResponse) => {
            if (req.method !== 'POST') {
              res.statusCode = 405;
              res.end('Method Not Allowed');
              return;
            }
            try {
              const body = JSON.parse(await readBody(req)) as {
                terrain?: string;
                stops?: string;
              };

              const writes: Promise<void>[] = [];

              if (body.terrain) {
                writes.push(
                  fs.writeFile(
                    path.resolve(__dirname, 'src/data/terrain.ts'),
                    body.terrain,
                    'utf-8',
                  ),
                );
              }
              if (body.stops) {
                writes.push(
                  fs.writeFile(
                    path.resolve(__dirname, 'src/data/stops.ts'),
                    body.stops,
                    'utf-8',
                  ),
                );
              }

              await Promise.all(writes);
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: true }));
            } catch (err) {
              console.error('[editor-save-api]', err);
              res.statusCode = 500;
              res.end(String(err));
            }
          },
        );
      },
    },
  ],
});
