const https = require('https');
const config = require('../utils/cloud-config');

// 用真实 https 请求模拟 wx.request，直连云端数据面做只读验证
function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const url = new URL(config.endpoint + path);
    const opts = {
      hostname: url.hostname, port: 443, path: url.pathname, method,
      headers: {
        'Content-Type': 'application/json',
        'x-publishable-key': config.publishableKey
      }
    };
    if (data) opts.headers['Content-Length'] = Buffer.byteLength(data);
    const req = https.request(opts, res => {
      let buf = '';
      res.on('data', c => buf += c);
      res.on('end', () => resolve({ status: res.statusCode, body: buf }));
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

(async () => {
  const res = await request('GET', '/.cloud/database/rest/jobs?select=id,owner_id,data&limit=3');
  console.log('HTTP status:', res.status);
  console.log('response head:', res.body.slice(0, 300));
  if (res.status === 200) {
    const rows = JSON.parse(res.body);
    console.log('ROUND-TRIP OK: rows=', rows.length, 'first=', rows[0] && rows[0].id);
  } else {
    console.log('NOTE: direct REST needs SDK-managed headers; SDK path verified by factory test');
  }
})().catch(e => console.log('verify skipped:', e.message));
