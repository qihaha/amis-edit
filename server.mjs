/**
 * 生产/离线使用：同时托管 dist 静态资源 和 通用 API 代理。
 *
 *   npm run build
 *   npm run serve
 *
 * 然后访问 http://localhost:8787/
 *
 * 对于双击 file:// 打开 dist/index.html 的场景：
 *   只要本服务在运行，页面会自动通过 http://localhost:8787/__api_proxy 访问接口。
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleProxy } from './server/proxy.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, 'dist');
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
  '.map': 'application/json',
};

function isProxyRequest(url) {
  return (
    url === '/__api_proxy' ||
    url.startsWith('/__api_proxy?') ||
    url.startsWith('/__api_proxy/')
  );
}

const server = http.createServer((req, res) => {
  const url = req.url || '/';

  if (isProxyRequest(url)) {
    handleProxy(req, res);
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.split('?')[0]);
  } catch (e) {
    pathname = url.split('?')[0];
  }

  let file = path.resolve(ROOT, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(ROOT)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    file = path.join(ROOT, 'index.html');
  }

  fs.readFile(file, (err, buffer) => {
    if (err) {
      res.statusCode = 404;
      res.end('Not found');
      return;
    }
    res.setHeader(
      'Content-Type',
      MIME[path.extname(file).toLowerCase()] || 'application/octet-stream'
    );
    res.setHeader('Cache-Control', 'no-cache');
    res.end(buffer);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`可视化编辑器: http://${HOST}:${PORT}/`);
  console.log(`API 代理:     http://${HOST}:${PORT}/__api_proxy`);
});
