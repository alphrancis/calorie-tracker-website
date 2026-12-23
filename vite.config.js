import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

/** Runs api/scan.js during `npm run dev`, the way Vercel runs it on the live site. */
const scanFunction = {
  name: 'scan-function',
  apply: 'serve',
  configureServer(server) {
    const { mode, envDir } = server.config;
    Object.assign(process.env, loadEnv(mode, envDir || process.cwd(), ['GEMINI_', 'VITE_']));
    server.middlewares.use('/api/scan', async (req, res) => {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const { POST } = await server.ssrLoadModule('/api/scan.js');
      const answer = req.method === 'POST'
        ? await POST(new Request('http://localhost/api/scan', { method: 'POST', headers: req.headers, body: Buffer.concat(chunks) }))
        : new Response(null, { status: 405 });
      res.writeHead(answer.status, Object.fromEntries(answer.headers));
      res.end(await answer.text());
    });
  },
};

export default defineConfig({
  plugins: [react(), scanFunction],
  build: { chunkSizeWarningLimit: 900 },
});
