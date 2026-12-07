// 验证：发布成功页新增「查看职位」按钮，按钮文字垂直居中，发布页传递 jobId
const fs = require('fs');
const path = require('path');
const store = {};
const navigations = [];
let lastPage = null;

global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: o => { navigations.push(o.url); },
    redirectTo: o => { navigations.push(o.url); },
    reLaunch: o => { navigations.push(o.url); },
    switchTab: o => { navigations.push(o.url); },
    navigateBack: () => {},
    setNavigationBarTitle: () => {},
    getAccountInfoSync: () => ({ miniProgram: { appId: 'wx8e384c273c1469c6', envVersion: 'develop' } })
};
global.getApp = () => ({});
global.Page = cfg => { lastPage = cfg; };
global.setTimeout = fn => { fn(); return 0; };

function loadPage(rel) {
    delete require.cache[require.resolve(rel)];
    require(rel);
    const cfg = lastPage;
    const page = Object.assign({}, cfg);
    page.data = JSON.parse(JSON.stringify(cfg.data));
    page.setData = function (patch) { Object.assign(page.data, patch); };
    return page;
}
function assert(ok, msg) { if (!ok) throw new Error(msg); }

const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

// ---- 1) 发布页把新职位 id 带到成功页 ----
const postJs = read('pages/post-job/post-job.js');
assert(/const jobId = 'j' \+ Date\.now\(\)/.test(postJs), '发布页未生成 jobId');
assert(/id: jobId/.test(postJs), '发布职位未使用 jobId');
assert(/submit-result\?status=success&jobId=' \+ jobId/.test(postJs), '发布页未传递 jobId');
console.log('POST OK: 发布页携带新职位 ID 跳转结果页');

// ---- 2) 结果页三个按钮齐全，且按钮用 flex 垂直居中 ----
const resultWxml = read('pages/submit-result/submit-result.wxml');
['bindtap="viewJob">查看职位', 'bindtap="backHome">返回首页', 'bindtap="continuePost">继续发布'].forEach(token => {
    assert(resultWxml.indexOf(token) >= 0, '结果页缺少按钮：' + token);
});
const resultWxss = read('pages/submit-result/submit-result.wxss');
assert(/display:\s*flex/.test(resultWxss) && /align-items:\s*center/.test(resultWxss) && /justify-content:\s*center/.test(resultWxss), '结果页按钮未使用 flex 居中');
assert(/padding:\s*0/.test(resultWxss), '结果页按钮未清除默认 padding');
const postWxss = read('pages/post-job/post-job.wxss');
const submitBlock = postWxss.slice(postWxss.indexOf('.submit-btn {'));
assert(/display:\s*flex/.test(submitBlock) && /align-items:\s*center/.test(submitBlock), '发布按钮未使用 flex 居中');
console.log('BUTTON OK: 结果页新增查看职位，按钮文字 flex 居中');

// ---- 3) 查看职位跳转行为 ----
const page = loadPage('../pages/submit-result/submit-result.js');
navigations.length = 0;
page.onLoad({ status: 'success', jobId: 'j123' });
assert(page.data.jobId === 'j123', 'onLoad 未保存 jobId');
page.viewJob();
assert(navigations[navigations.length - 1] === '/pages/job-detail/job-detail?id=j123', '查看职位未跳到对应职位详情：' + navigations.join(','));

navigations.length = 0;
const pageNoId = loadPage('../pages/submit-result/submit-result.js');
pageNoId.onLoad({ status: 'success' });
pageNoId.viewJob();
assert(navigations[navigations.length - 1] === '/pages/jobs/jobs', '无 jobId 时未回退到职位列表');
console.log('NAV OK: 有 ID 直达职位详情，无 ID 回退职位列表');

console.log('ALL PASS: 发布结果页交互修复完成');
