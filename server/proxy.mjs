/**
 * 通用 API 代理
 *
 * 作用：浏览器只请求同源 / 本地代理，由 Node 去访问真正的接口，
 * 从而绕开浏览器 CORS 限制，并同时支持 http / https（含自签名证书）。
 *
 * 使用方式：
 *   POST/GET /__api_proxy
 *   header: x-proxy-target: <encodeURIComponent(目标完整地址)>
 *
 * 注意：这是一个本地开发/内网工具，默认只监听 127.0.0.1，
 * 不要直接暴露到公网（存在 SSRF 风险）。
 */
import http from 'node:http';
import https from 'node:https';

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

/** 目标 host -> (cookieName -> cookieValue)，本地单用户场景足够 */
const cookieJar = new Map();

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader(
    'Access-Control-Allow-Methods',
    'GET,POST,PUT,PATCH,DELETE,OPTIONS,HEAD'
  );
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Expose-Headers', '*');
  // 标记这是代理返回的，前端据此判断代理是否可用
  res.setHeader('x-proxy-handled', '1');
}

function storeCookies(host, setCookie) {
  const list = Array.isArray(setCookie) ? setCookie : [setCookie];
  const jar = cookieJar.get(host) || new Map();
  for (const raw of list) {
    if (!raw) continue;
    const first = String(raw).split(';')[0];
    const idx = first.indexOf('=');
    if (idx <= 0) continue;
    const name = first.slice(0, idx).trim();
    const value = first.slice(idx + 1).trim();
    if (/max-age=0|expires=thu,\s*01\s*jan\s*1970/i.test(String(raw))) {
      jar.delete(name);
    } else {
      jar.set(name, value);
    }
  }
  cookieJar.set(host, jar);
}

function buildCookieHeader(host) {
  const jar = cookieJar.get(host);
  if (!jar || jar.size === 0) return '';
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function fail(res, error) {
  if (res.headersSent) {
    try {
      res.end();
    } catch {}
    return;
  }
  res.statusCode = 502;
  res.setHeader('x-proxy-error', '1');
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ error: String((error && error.message) || error) }));
}

function forward(targetUrl, method, baseHeaders, body, redirectsLeft, res) {
  let target;
  try {
    target = new URL(targetUrl);
  } catch (e) {
    fail(res, 'invalid target url: ' + targetUrl);
    return;
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    fail(res, 'unsupported protocol: ' + target.protocol);
    return;
  }

  const headers = { ...baseHeaders };
  headers.host = target.host;
  for (const key of Object.keys(headers)) {
    if (HOP_BY_HOP.has(key.toLowerCase())) {
      delete headers[key];
    }
  }
  const cookie = buildCookieHeader(target.host);
  if (cookie) {
    headers.cookie = cookie;
  }
  if (body && body.length) {
    headers['content-length'] = String(body.length);
  } else {
    delete headers['content-length'];
  }

  const lib = target.protocol === 'https:' ? https : http;
  const options = {
    protocol: target.protocol,
    hostname: target.hostname,
    port: target.port || (target.protocol === 'https:' ? 443 : 80),
    path: target.pathname + target.search,
    method,
    headers,
    // 支持内网自签名 https 证书
    rejectUnauthorized: false,
  };

  const upstream = lib.request(options, upstreamRes => {
    const setCookie = upstreamRes.headers['set-cookie'];
    if (setCookie) {
      storeCookies(target.host, setCookie);
    }

    const status = upstreamRes.statusCode || 502;
    const location = upstreamRes.headers.location;
    const isRedirect =
      location && [301, 302, 303, 307, 308].indexOf(status) !== -1;

    if (isRedirect && redirectsLeft > 0) {
      let nextUrl;
      try {
        nextUrl = new URL(location, target).href;
      } catch (e) {
        nextUrl = location;
      }
      let nextMethod = method;
      let nextBody = body;
      if (
        status === 303 ||
        ((status === 301 || status === 302) &&
          method !== 'GET' &&
          method !== 'HEAD')
      ) {
        nextMethod = 'GET';
        nextBody = undefined;
        delete headers['content-type'];
      }
      upstreamRes.resume();
      forward(nextUrl, nextMethod, headers, nextBody, redirectsLeft - 1, res);
      return;
    }

    const outHeaders = {};
    for (const [key, value] of Object.entries(upstreamRes.headers)) {
      const lower = key.toLowerCase();
      if (
        lower === 'set-cookie' ||
        lower.startsWith('access-control-')
      ) {
        continue;
      }
      outHeaders[key] = value;
    }
    res.writeHead(status, outHeaders);
    upstreamRes.pipe(res);
  });

  upstream.on('error', error => fail(res, error));
  if (body && body.length) {
    upstream.write(body);
  }
  upstream.end();
}

export async function handleProxy(req, res) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  let target = req.headers['x-proxy-target'];
  if (Array.isArray(target)) {
    target = target[0];
  }
  if (!target) {
    res.statusCode = 400;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        error: 'missing header: x-proxy-target',
      })
    );
    return;
  }

  try {
    target = decodeURIComponent(target);
  } catch (e) {
    // 允许未编码的 target
  }

  let body;
  try {
    body = await readBody(req);
  } catch (e) {
    fail(res, e);
    return;
  }

  const headers = {};
  for (const [key, value] of Object.entries(req.headers)) {
    const lower = key.toLowerCase();
    if (
      lower === 'x-proxy-target' ||
      lower === 'host' ||
      lower === 'connection' ||
      lower === 'content-length' ||
      lower === 'origin' ||
      lower === 'referer' ||
      lower === 'cookie' ||
      lower.startsWith('sec-')
    ) {
      continue;
    }
    headers[lower] = Array.isArray(value) ? value.join(', ') : value;
  }

  forward(target, req.method || 'GET', headers, body, 5, res);
}

export default handleProxy;
