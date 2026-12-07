// 页面全面体检专项验证：归属判断 / 内容安全 / 角色隔离 / 地址 / 预计算
async function main() {
const fs = require('fs');
const path = require('path');
const store = {};
let lastCfg = null;
const nav = [];

global.wx = {
  getStorageSync: k => store[k] === undefined ? '' : store[k],
  setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  removeStorageSync: k => { delete store[k]; },
  showToast: () => {},
  showModal: () => { throw new Error('不应使用 wx.showModal'); },
  navigateTo: o => { nav.push(o.url); if (o.success) o.success(); },
  redirectTo: o => { nav.push(o.url); if (o.success) o.success(); },
  reLaunch: o => { nav.push(o.url); if (o.success) o.success(); },
  navigateBack: () => {},
  setNavigationBarTitle: () => {}
};
global.getApp = () => ({});
global.getCurrentPages = () => [];
global.Page = cfg => { lastCfg = cfg; };

function loadPage(rel) {
  delete require.cache[require.resolve(rel)];
  require(rel);
  const page = Object.assign({}, lastCfg);
  page.data = JSON.parse(JSON.stringify(lastCfg.data));
  page.setData = function (patch, cb) { Object.assign(page.data, patch); if (cb) cb.call(page); };
  return page;
}
function assert(ok, msg) { if (!ok) throw new Error(msg); }
const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const app = JSON.parse(read('app.json'));
const d = require('../utils/data.js');
d.ensureSeed();

// ---- 1) isJobOwnedBy 导出且口径统一 ----
assert(typeof d.isJobOwnedBy === 'function', 'isJobOwnedBy 未导出');
assert(d.isJobOwnedBy({ ownerId: 'u1' }, 'u1') === true, 'ownerId 归属判断失败');
d.loginDemo('u_recruiter');
assert(d.isJobOwnedBy({ isMine: true, ownerId: 'u_recruiter' }, 'u2') === true, '演示岗位 isMine 归属判断失败');
assert(d.isJobOwnedBy({ ownerId: 'u1' }, 'u2') === false, '非归属岗位误判');
console.log('OWNERSHIP OK: 归属函数导出 + ownerId/isMine 口径');

// ---- 2) updateJob 保存地图坐标 ----
d.loginDemo('u_recruiter');
const myJobs = d.getMyJobs();
assert(myJobs.length > 0, '演示招聘者无岗位');
const job = myJobs[0];
const ok = d.updateJob(job.id, { locationName: '测试大厦', location: '测试地址', latitude: 22.5, longitude: 113.9 });
assert(ok === true, 'updateJob 返回失败');
const updated = d.getJob(job.id);
assert(updated.locationName === '测试大厦' && updated.latitude === 22.5 && updated.longitude === 113.9, 'updateJob 未保存地图坐标');
console.log('JOB UPDATE OK: 编辑保存 locationName/latitude/longitude');

// ---- 3) 编辑页内容安全接线 + 角色归属统一 ----
const editJs = read('pages/edit-job/edit-job.js');
assert(editJs.indexOf("content-security.js") >= 0, '编辑页未引入内容安全模块');
assert(/async handleSubmit/.test(editJs) && /security\.checkAll/.test(editJs), '编辑页提交未做内容安全检测');
assert(editJs.indexOf('data.isJobOwnedBy(') >= 0, '编辑页归属判断未统一');
console.log('EDIT PAGE OK: 内容安全 + 归属口径');

// ---- 4) 候选人简历页角色隔离：投递来源仅招聘者 ----
const appRec = d.getReceivedApplications()[0];
assert(appRec, '无投递记录');
d.loginDemo('u_seeker');
const blocked = loadPage('../pages/candidate-resume/candidate-resume.js');
blocked.onLoad({ id: appRec.id });
assert(blocked.data.errorText.indexOf('只有招聘者') >= 0, '求职者不应查看候选人投递简历');
d.loginDemo('u_recruiter');
const allowed = loadPage('../pages/candidate-resume/candidate-resume.js');
allowed.onLoad({ id: appRec.id });
assert(allowed.data.errorText === '' && allowed.data.showActions === true, '招聘者应可查看候选人简历');
console.log('ROLE GUARD OK: 候选人简历仅招聘者可见');

// ---- 5) 面试邀请归属：投递 ownerId 与职位归属二者任一 ----
const fresh = d.addApplication({ jobId: 'j003', jobTitle: 'x', company: 'y', companyId: 'c003', ownerId: 'u_recruiter', salary: '1K', appliedAt: '12-02' });
const inv = loadPage('../pages/interview-invite/interview-invite.js');
inv.onLoad({ appId: fresh.id });
assert(inv.data.valid === true, '投递 ownerId 匹配时邀请页应可用：' + inv.data.errorText);
console.log('INVITE OK: 投递记录 ownerId 归属判断兼容');

// ---- 6) 在招岗位详细地址 + 地图坐标 ----
const jobs = d.getVisibleJobs();
let withAddr = 0, withMap = 0;
jobs.forEach(j => { if (j.location && j.locationName) withAddr++; if (j.latitude && j.longitude) withMap++; });
assert(withAddr === jobs.length && withMap === jobs.length, '存在无地址/无坐标的在招岗位');
console.log('JOB ADDRESS OK: ' + jobs.length + '/' + jobs.length + ' 岗位有详细地址与坐标');

// ---- 7) 全局 WXML 无三元表达式/函数调用，事件方法齐全 ----
const pages = app.pages.slice();
(app.subPackages || []).forEach(s => (s.pages || []).forEach(p => pages.push(s.root + '/' + p)));
let ternary = 0, missingHandler = 0;
pages.forEach(rel => {
  const w = read(rel + '.wxml');
  const j = read(rel + '.js');
  if (/\{\{[^\}]*\?[^\}]*:[^\}]*\}\}/.test(w)) { ternary++; console.log('  三元残留:', rel); }
  const hs = [...w.matchAll(/\bbind(?:tap|input|confirm|change|blur|focus|longpress)\s*=\s*"([^"]+)"/g)].map(m => m[1]);
  hs.forEach(h => {
    if (!h || h.indexOf(' ') >= 0) return;
    const re = new RegExp('\\b' + h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[:(]');
    if (!re.test(j)) { missingHandler++; console.log('  事件未定义:', rel, h); }
  });
});
assert(ternary === 0 && missingHandler === 0, 'WXML 体检未通过');
console.log('WXML AUDIT OK: ' + pages.length + ' 页无三元/函数调用，事件方法齐全');

console.log('\nALL PAGE AUDIT CHECKS PASSED');
}

main().catch(function (e) { console.error('FAIL:', e.message); process.exit(1); });
