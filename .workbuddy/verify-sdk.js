const https = require('https');
const store = {};

// 用 node https 模拟 wx.request
function wxRequest(options) {
  const url = new URL(options.url);
  const body = options.data ? (typeof options.data === 'string' ? options.data : JSON.stringify(options.data)) : null;
  const headers = Object.assign({}, options.header || options.headers || {});
  if (body) headers['Content-Length'] = Buffer.byteLength(body);
  const req = https.request({
    hostname: url.hostname, port: 443, path: url.pathname + url.search,
    method: options.method || 'GET', headers
  }, res => {
    let buf = '';
    res.on('data', c => buf += c);
    res.on('end', () => {
      let parsed = buf;
      try { parsed = JSON.parse(buf); } catch (e) {}
      if (options.success) options.success({ statusCode: res.statusCode, data: parsed, header: res.headers });
    });
  });
  req.on('error', err => { if (options.fail) options.fail({ errMsg: err.message }); });
  if (body) req.write(body);
  req.end();
  return { abort() {} };
}

global.wx = {
  request: wxRequest,
  getStorageSync: k => store[k] === undefined ? '' : store[k],
  setStorageSync: (k, v) => { store[k] = v; },
  removeStorageSync: k => { delete store[k]; },
  getAccountInfoSync: () => ({ miniProgram: { appId: 'touristappid', envVersion: 'trial' } }),
  login: o => o.success && o.success({ code: 'mock_code' }),
  showToast: () => {},
  navigateTo: () => {},
  setNavigationBarTitle: () => {}
};

const { cloud } = require('../utils/cloud.js');

(async () => {
  console.log('client constructed:', !!cloud && !!cloud.database && !!cloud.auth);
  const res = await cloud.database.from('jobs').select('id,owner_id,data').limit(3);
  if (res.error) {
    console.log('DB ERROR:', JSON.stringify(res.error));
    return;
  }
  const rows = Array.isArray(res.data) ? res.data : [];
  console.log('SDK ROUND-TRIP OK: rows=' + rows.length + ' first=' + (rows[0] && rows[0].id));
  const comp = await cloud.database.from('companies').select('id,data').limit(2);
  console.log('companies rows=' + (comp.data ? comp.data.length : 0) + (comp.error ? ' err=' + JSON.stringify(comp.error) : ''));
  const sess = await cloud.auth.getSession();
  console.log('getSession ->', sess.error ? 'error: ' + JSON.stringify(sess.error) : (sess.data && sess.data.session ? 'signed-in' : 'signed-out (expected in mock)'));
})().catch(e => console.log('verify failed:', e && e.message));
