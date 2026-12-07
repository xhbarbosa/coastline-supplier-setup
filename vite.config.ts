import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Serves api/*.ts in `npm run dev` the way Vercel does in production. */
function devApi(): Plugin {
  return {
    name: 'dev-api',
    configureServer(server) {
      server.middlewares.use('/api', async (req, res, next) => {
        const name = (req.url ?? '').split('?')[0]!.replace(/^\//, '');
        if (!['invite', 'test-order', 'hand-off', 'notify'].includes(name)) { next(); return; }
        try {
          const mod = (await server.ssrLoadModule(`/api/${name}.ts`)) as { POST: (r: Request) => Promise<Response> };
          if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          const headers = new Headers();
          for (const h of ['authorization', 'content-type']) {
            const v = req.headers[h];
            if (typeof v === 'string') headers.set(h, v);
          }
          const r = await mod.POST(new Request(`http://${req.headers.host}/api/${name}`, { method: 'POST', headers, body: Buffer.concat(chunks) }));
          res.statusCode = r.status;
          r.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(await r.text());
        } catch (e) {
          server.ssrFixStacktrace(e as Error);
          res.statusCode = 500;
          res.end(String(e));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // make .env / .env.local values (RESEND_API_KEY, EMAIL_FROM…) visible to the dev API
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''));
  return {
    plugins: [react(), devApi()],
    test: { environment: 'node' },
  };
});
