// 验证：职位操作结果用自动消失的轻提示；我的页移除统计/面试日程；工作台承接这两个入口
const fs = require('fs');
const path = require('path');
const store = {};
const navigations = [];
const timers = [];
let lastPage = null;
let currentPage = null;
let failNavigate = false;

global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: o => {
        navigations.push(o.url);
        if (failNavigate && o.fail) o.fail();
    },
    redirectTo: o => { navigations.push(o.url); },
    reLaunch: o => { navigations.push('RELAUNCH:' + o.url); },
    switchTab: o => { navigations.push(o.url); },
    navigateBack: () => {},
    setNavigationBarTitle: () => {},
    getAccountInfoSync: () => ({ miniProgram: { appId: 'wx8e384c273c1469c6', envVersion: 'develop' } })
};
global.getApp = () => ({});
global.Page = cfg => { lastPage = cfg; };
global.getCurrentPages = () => currentPage ? [currentPage] : [];
// 定时器不立即执行，便于验证轻提示的显示/消失两个阶段
global.setTimeout = fn => { timers.push(fn); return timers.length; };
global.clearTimeout = () => {};

function loadPage(rel) {
    delete require.cache[require.resolve(rel)];
    require(rel);
    const cfg = lastPage;
    const page = Object.assign({}, cfg);
    page.data = JSON.parse(JSON.stringify(cfg.data));
    page.setData = function (patch, cb) {
        Object.assign(page.data, patch);
        if (cb) cb.call(page);
    };
    currentPage = page;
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

// ---- 1) 上下架结果用居中轻提示，显示后自动消失 ----
d.loginDemo('u_recruiter');
const jobsJs = read('pages/jobs/jobs.js');
assert(jobsJs.indexOf("require('../../utils/toast.js')") >= 0, '职位页未引入全局轻提示');
assert(jobsJs.indexOf('showActionResult') < 0 && jobsJs.indexOf('action-mask') < 0, '职位页仍保留手动关闭的弹窗');
const jobsWxml = read('pages/jobs/jobs.wxml');
assert(jobsWxml.indexOf('global-toast-mask') >= 0, '职位页缺少全局轻提示结构');
assert(jobsWxml.indexOf('action-mask') < 0, '职位页仍保留旧弹层');

const jobsPage = loadPage('../pages/jobs/jobs.js');
jobsPage.onLoad();
jobsPage.onShow();
const myJobs = d.getMyJobs();
assert(myJobs.length > 0, '没有可测试的职位');
timers.length = 0;
tap(jobsPage, 'handleJobAction', { id: myJobs[0].id, action: 'toggle' });
assert(jobsPage.data.globalToastShow === true, '上下架后未显示轻提示');
assert(/已下架|已重新上架|草稿已发布/.test(jobsPage.data.globalToastText), '轻提示文案不对：' + jobsPage.data.globalToastText);
assert(timers.length >= 1, '轻提示未设置自动消失定时器');
const hideFn = timers[timers.length - 1];
hideFn();
assert(jobsPage.data.globalToastShow === false, '轻提示未自动消失');
console.log('TOAST OK: 上下架结果居中显示并自动消失');

// ---- 2) 我的页移除统计块与面试日程/数据统计菜单 ----
const profile = loadPage('../pages/profile/profile.js');
profile.onShow();
assert(profile.data.stats === undefined, '我的页仍有统计模块');
const profileWxml = read('pages/profile/profile.wxml');
assert(profileWxml.indexOf('handleStat') < 0 && profileWxml.indexOf('class="stats') < 0, '我的页仍渲染统计区块');
const menuTexts = profile.data.menuGroups.reduce((all, g) => all.concat(g.items), []).map(i => i.text).join(',');
assert(menuTexts.indexOf('面试日程') < 0 && menuTexts.indexOf('数据统计') < 0, '我的页菜单仍有面试日程/数据统计：' + menuTexts);
console.log('PROFILE OK: 我的页不再承载统计与面试日程');

// ---- 3) 工作台承接数据统计与面试日程 ----
const home = loadPage('../pages/index/index.js');
home.onShow();
assert(home.data.recruiterStats.length === 4, '工作台招聘概览异常');
const keys = home.data.manageEntries.map(e => e.key).join(',');
assert(keys.indexOf('interviews') >= 0 && keys.indexOf('stats') >= 0, '工作台缺少面试日程/数据统计入口：' + keys);
const homeWxml = read('pages/index/index.wxml');
assert(/class="section-head" bindtap="goInterviews"/.test(homeWxml), '近期面试安排标题区域不可点击');
navigations.length = 0;
tap(home, 'goManage', { key: 'interviews' });
assert(navigations.some(u => u.indexOf('/pages/interviews/interviews') >= 0), '工作台面试日程入口未跳转');
navigations.length = 0;
tap(home, 'goManage', { key: 'stats' });
assert(navigations.some(u => u.indexOf('/pages/recruit-stats/recruit-stats') >= 0), '工作台数据统计入口未跳转');
console.log('WORKBENCH OK: 工作台有统计/面试入口且可跳转');

// ---- 4) 页面栈过深时跳转失败自动回退 reLaunch ----
failNavigate = true;
navigations.length = 0;
home.goInterviews();
assert(navigations.indexOf('RELAUNCH:/pages/interviews/interviews') >= 0, '面试日程跳转失败后未回退');
navigations.length = 0;
home.goStats();
assert(navigations.indexOf('RELAUNCH:/pages/recruit-stats/recruit-stats') >= 0, '数据统计跳转失败后未回退');
console.log('FALLBACK OK: navigateTo 失败时自动 reLaunch');

console.log('ALL PASS: 轻提示与工作台入口迁移完成');
