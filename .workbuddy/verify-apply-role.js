// 验证：招聘者不能给职位投递（含自己发布的）；编辑资料等保存按钮文字居中
const fs = require('fs');
const path = require('path');
const store = {};
let lastPage = null;

global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: () => {},
    redirectTo: () => {},
    reLaunch: () => {},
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
    page.setData = function (patch, cb) { Object.assign(page.data, patch); if (cb) cb.call(page); };
    return page;
}
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function tap(page, method, dataset) {
    page[method]({ currentTarget: { dataset: dataset || {} }, detail: {} });
}
const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const d = require('../utils/data.js');
d.ensureSeed();

const detailWxml = read('pages/job-detail/job-detail.wxml');
const detailJs = read('pages/job-detail/job-detail.js');

// ---- 1) 求职者：正常显示投递与收藏 ----
d.loginDemo('u_seeker');
const jobs = d.getJobs().filter(j => {
    if (j.ownerId && j.ownerId === 'u_seeker') return false;
    return !d.hasApplied(j.id);
});
assert(jobs.length >= 1, '没有可用于测试且未投递的职位');
const jobId = jobs[0].id;
const seekerPage = loadPage('../pages/job-detail/job-detail.js');
seekerPage.onLoad({ id: jobId });
assert(seekerPage.data.isRecruiter === false, '求职者不应识别为招聘者');
assert(seekerPage.data.showApplyBar === true, '求职者应显示投递栏');
assert(seekerPage.data.showFavorite === true, '求职者应显示收藏按钮');
assert(seekerPage.data.applyText === '立即投递', '求职者投递按钮文案异常');

// ---- 2) 招聘者：隐藏投递/收藏，即使是自己发布的职位 ----
d.loginDemo('u_recruiter');
const recruiterPage = loadPage('../pages/job-detail/job-detail.js');
recruiterPage.onLoad({ id: jobId });
assert(recruiterPage.data.isRecruiter === true, '招聘者身份识别失败');
assert(recruiterPage.data.showApplyBar === false, '招聘者不应显示投递栏');
assert(recruiterPage.data.showFavorite === false, '招聘者不应显示收藏按钮');
assert(recruiterPage.data.applyBarTip.indexOf('不可投递') >= 0, '招聘者缺少不可投递提示');
// 自己发布的职位
const mine = d.getMyJobs();
assert(mine.length >= 1, '没有自己发布的职位');
const minePage = loadPage('../pages/job-detail/job-detail.js');
minePage.onLoad({ id: mine[0].id });
assert(minePage.data.isOwnJob === true, '自己发布的职位未识别');
assert(minePage.data.applyBarTip.indexOf('你发布的职位') >= 0, '自己职位缺少管理提示');
assert(minePage.data.showApplyBar === false, '自己职位仍显示投递栏');
// 方法级拦截：招聘者即使直接调用也不能投递/收藏
const before = d.getMyApplications().length;
tap(recruiterPage, 'apply', {});
assert(d.getMyApplications().length === before, '招聘者仍能投递职位');
assert(detailWxml.indexOf('wx:if="{{showApplyBar}}"') >= 0, '投递栏未按身份条件渲染');
assert(detailWxml.indexOf('owner-tip-card') >= 0, '缺少招聘者提示卡片');
assert(/getRole\(\)\s*===\s*'recruiter'/.test(detailJs), 'apply/toggleFavorite 未做身份拦截');
console.log('ROLE OK: 招聘者不显示投递/收藏 / 自己职位提示 / 方法拦截');

// ---- 3) 保存按钮文字居中（编辑资料、保存技能、保存简历） ----
const buttons = [
    { wxml: 'pages/edit-profile/edit-profile.wxml', wxss: 'pages/edit-profile/edit-profile.wxss', label: '编辑资料保存资料' },
    { wxml: 'pages/my-skills/my-skills.wxml', wxss: 'pages/my-skills/my-skills.wxss', label: '保存技能方向' },
    { wxml: 'pages/resume/resume.wxml', wxss: 'pages/resume/resume.wxss', label: '保存简历' }
];
buttons.forEach(item => {
    const wxml = read(item.wxml);
    const wxss = read(item.wxss);
    assert(wxml.indexOf('class="primary-btn save-btn"') >= 0, item.label + '不是原生 button');
    const block = wxss.split('.save-btn')[1] || '';
    assert(block.indexOf('display: flex') >= 0 && block.indexOf('align-items: center') >= 0, item.label + '未用 flex 居中');
    assert(block.indexOf('padding: 0') >= 0 && block.indexOf('box-sizing: border-box') >= 0, item.label + '未清除默认 padding');
});
console.log('BUTTON OK: 编辑资料/技能方向/简历保存按钮文字居中');
