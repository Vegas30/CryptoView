import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 3000,
    proxy: {
      '/binance-api': {
        target: 'https://api.binance.com',
        changeOrigin: true,
        secure: false,
        rewrite: (path) => path.replace(/^\/binance-api/, ''),
        configure: (proxy) => {
          proxy.on('error', (err, req, res) => {
            console.error('Binance proxy error:', err.message);
            if (!res.headersSent) {
              res.writeHead(502, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'Proxy error', message: err.message }));
            }
          });
          proxy.on('proxyReq', (proxyReq, req) => {
            console.log('Proxying Binance:', req.url);
          });
        },
      },
      '/okx-api': {
        target: 'https://www.okx.com',
        changeOrigin: true,
        secure: false,
        rewrite: (path) => path.replace(/^\/okx-api/, ''),
        configure: (proxy) => {
          proxy.on('error', (err, req, res) => {
            console.error('OKX proxy error:', err.message);
            if (!res.headersSent) {
              res.writeHead(502, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'Proxy error', message: err.message }));
            }
          });
          proxy.on('proxyReq', (proxyReq, req) => {
            console.log('Proxying OKX:', req.url);
          });
        },
      },
    },
  },
});
