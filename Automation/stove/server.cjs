const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const sessions = new Map();
const methods = require('./public/methods.json');
const files = { '/': 'index.html', '/History/UserCashList.aspx': 'index.html', '/payment/stove': 'index.html', '/app.js': 'app.js', '/style.css': 'style.css', '/methods.json': 'methods.json' };
const server = http.createServer(async (req, res) => {
  res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'self'");
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const json = (status, data) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(data)); };
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    let sid = /(?:^|; )stove_demo=([a-f0-9-]+)/.exec(req.headers.cookie || '')?.[1];
    if (!sessions.has(sid)) {
      sid = randomUUID(); sessions.set(sid, { balance: 0, orders: [], attempts: new Map() });
      res.setHeader('Set-Cookie', `stove_demo=${sid}; HttpOnly; SameSite=Strict; Path=/`);
    }
    const state = sessions.get(sid);
    if (req.method === 'GET' && url.pathname === '/api/account') return json(200, { balance: state.balance, orders: state.orders });
    if (req.method !== 'POST' || url.pathname !== '/api/charge') return json(404, { error: '지원하지 않는 요청입니다.' });
    try {
      let raw = '';
      for await (const chunk of req) { raw += chunk; if (raw.length > 4096) return json(413, { error: '요청이 너무 큽니다.' }); }
      const { amount, method, agreed, outcome, key } = JSON.parse(raw);
      if (!Number.isInteger(amount) || amount < 1000 || amount > 500000 || amount % 1000) return json(400, { error: '1,000원~500,000원 사이에서 1,000원 단위로 입력해주세요.' });
      const policy = methods.find(item => item.id === method);
      if (!policy || policy.unavailable || agreed !== true || !['success', 'failure', 'cancel', 'timeout'].includes(outcome) || typeof key !== 'string' || key.length < 8 || key.length > 100) return json(400, { error: '결제 수단과 필수 동의를 확인해주세요.' });
      if (amount < policy.min || amount > policy.max) return json(400, { error: '결제수단별 최소/최대 충전 금액을 확인해주세요.' });
      const fingerprint = JSON.stringify([amount, method, outcome]);
      if (state.attempts.has(key)) {
        const old = state.attempts.get(key);
        return old.fingerprint === fingerprint ? json(old.status, old.body) : json(409, { error: '동일 주문의 내용이 변경되었습니다.' });
      }
      let status = 200, body;
      if (outcome !== 'success') {
        status = outcome === 'timeout' ? 504 : 422;
        body = { error: { failure: '모의 승인이 거절되었습니다. 다시 시도해주세요.', cancel: '결제가 취소되었습니다. 잔액은 변경되지 않았습니다.', timeout: '모의 응답 시간이 초과되었습니다. 다시 시도해주세요.' }[outcome] };
      } else {
        const order = { id: randomUUID(), amount, method, date: new Date().toISOString() };
        state.balance += amount; state.orders.unshift(order);
        body = { order, balance: state.balance };
      }
      state.attempts.set(key, { fingerprint, status, body });
      return json(status, body);
    } catch { return json(400, { error: '올바르지 않은 요청입니다.' }); }
  }
  const file = files[url.pathname];
  if (req.method !== 'GET' || !file) { res.writeHead(404); return res.end('Not found'); }
  res.setHeader('Content-Type', ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' })[path.extname(file)]);
  res.end(fs.readFileSync(path.join(__dirname, 'public', file)));
});
server.listen(4317, '127.0.0.1', () => console.log('STOVE QA sample: http://127.0.0.1:4317'));
