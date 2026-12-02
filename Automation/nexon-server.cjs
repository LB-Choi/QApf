const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const routes = { '/': 'index.html', '/index.html': 'index.html', '/mock-charge.html': 'mock-charge.html', '/nexon.css': 'nexon.css', '/nexon-main.js': 'nexon-main.js', '/nexon-charge.js': 'nexon-charge.js' };
http.createServer((req, res) => {
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'self'");
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const file = routes[new URL(req.url, 'http://localhost').pathname];
  if (req.method !== 'GET' || !file) { res.writeHead(404); return res.end('Not found'); }
  const type = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' }[path.extname(file)];
  res.setHeader('Content-Type', `${type}; charset=utf-8`);
  res.end(fs.readFileSync(path.join(__dirname, 'public', file)));
}).listen(4318, '127.0.0.1', () => console.log('NEXON QA: http://127.0.0.1:4318'));
