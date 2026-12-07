// 验证：管理员只保留举报后台一个页面 + 两个管理页左上角大返回箭头
const fs = require('fs');
const assert = require('assert');
const store = {};
const nav = [];
const hiddenHomeCalls = [];
let currentRoute = '';

global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: o => { nav.push(o.url); },
    redirectTo: o => { nav.push(o.url); },
    reLaunch: o => { nav.push(o.url); if (o.success) o.success(); },
    navigateBack: () => {},
    setNavigationBarTitle: () => {},
    hideHomeButton: () => { hiddenHomeCalls.push(true); },
    getAccountInfoSync: () => ({ miniProgram: { appId: 'wx8e384c273c1469c6', envVersion: 'develop' } })
};
global.getApp = () => ({});
global.getCurrentPages = () => currentRoute ? [{ route: currentRoute }] : [];
let lastCfg = null;
global.Page = cfg => { lastCfg = cfg; };

function loadPage(rel) {
    delete require.cache[require.resolve(rel)];
    require(rel);
    const cfg = lastCfg;
    const page = Object.assign({}, cfg);
    page.data = JSON.parse(JSON.stringify(cfg.data || {}));
    page.setData = function (patch, cb) { Object.assign(page.data, patch); if (typeof cb === 'function') cb.call(page); };
    return page;
}

const d = require('../utils/data.js');
d.ensureSeed();
const adminGuard = require('../utils/admin-guard.js');
const tabbar = require('../utils/tabbar.js');

// ---- 1) 管理员误入普通页面会被拉回后台 ----
assert(d.loginDemo('u_admin'), '管理员账号不可用');
currentRoute = 'pages/index/index';
nav.length = 0;
assert(adminGuard.enforce() === true, '管理员进入普通首页未被拦截');
assert(nav[nav.length - 1] === '/pages/report-admin/report-admin', '管理员未被拉回举报后台');

currentRoute = 'pages/report-admin/report-admin';
nav.length = 0;
assert(adminGuard.enforce() === false, '管理员在后台不应被重复跳转');
assert(nav.length === 0, '管理员在后台出现多余跳转');

currentRoute = 'pages/jobs/jobs';
nav.length = 0;
assert(tabbar.sync() === true, 'tabbar.sync 兼容性被破坏');
assert(nav.some(u => u === '/pages/report-admin/report-admin'), 'tabbar.sync 未把管理员拉回后台');

// ---- 2) 管理员没有底部四页导航 ----
currentRoute = '';
assert(tabbar.currentRole() === 'admin', '管理员角色识别失败');
assert(tabbar.getTabs('home').length === 0, '管理员仍显示求职/招聘底部导航');
nav.length = 0;
assert(tabbar.go('home') === false, '管理员仍能通过底部导航进入首页');
assert(nav.length === 0, '管理员底部导航产生了页面跳转');

// ---- 3) 普通账号不受影响 ----
assert(d.loginDemo('u_recruiter'), '招聘者账号不可用');
currentRoute = 'pages/index/index';
nav.length = 0;
assert(adminGuard.enforce() === false, '普通招聘者被误拦截');
assert(tabbar.getTabs('home').length === 4, '招聘者底部导航应仍为四项');
nav.length = 0;
assert(tabbar.go('jobs') === true, '招聘者底部导航失效');
assert(nav.some(u => u === '/pages/jobs/jobs'), '招聘者底部导航跳转异常');
console.log('ADMIN ISOLATION OK: 普通页拉回后台、零底部导航、普通账号不受影响');

// ---- 4) 后台隐藏微信主页按钮 + 明显退出按钮 + 专属样式 ----
assert(d.loginDemo('u_admin'), '重新登录管理员失败');
hiddenHomeCalls.length = 0;
const adminPage = loadPage('../pages/report-admin/report-admin.js');
adminPage.onLoad();
assert(hiddenHomeCalls.length >= 1, '管理员后台未隐藏微信主页按钮');
adminPage.onShow();
assert(hiddenHomeCalls.length >= 2, '管理员后台 onShow 未再次确保隐藏主页按钮');

const adminWxml = fs.readFileSync('pages/report-admin/report-admin.wxml', 'utf8');
assert((adminWxml.match(/bindtap="logout"/g) || []).length >= 2, '后台顶部/底部退出登录按钮不足两个');
assert(adminWxml.indexOf('admin-hero') >= 0 && adminWxml.indexOf('hero-title') >= 0, '后台缺少管理员专属头部');
assert(adminWxml.indexOf('身份：平台管理员') >= 0, '后台未明确显示管理员身份');
assert(adminWxml.indexOf('cust-tabbar') < 0, '管理员后台不应出现底部四页导航');
const adminWxss = fs.readFileSync('pages/report-admin/report-admin.wxss', 'utf8');
assert(/\.admin-hero\s*\{/.test(adminWxss) && /\.admin-logout-footer\s*\{/.test(adminWxss), '管理员后台专属样式缺失');

const appJs = fs.readFileSync('app.js', 'utf8');
assert(appJs.indexOf("require('./utils/admin-guard.js')") >= 0 && /onShow\(\)\s*\{[\s\S]*?adminGuard\.enforce\(\)/.test(appJs), 'App onShow 未做管理员隔离');
const indexJs = fs.readFileSync('pages/index/index.js', 'utf8');
assert(indexJs.indexOf('adminGuard.enforce()') >= 0, '首页未拦截管理员');
console.log('ADMIN PAGE OK: 隐藏主页按钮、专属头部、双退出入口、无普通导航');

// ---- 5) 两个管理页用 navigateTo 进入，返回箭头由微信导航栏提供 ----
['jobs', 'skills'].forEach(function (name) {
    const wxml = fs.readFileSync('pages/' + name + '/' + name + '.wxml', 'utf8');
    const wxss = fs.readFileSync('pages/' + name + '/' + name + '.wxss', 'utf8');
    assert(wxml.indexOf('back-bar') < 0, name + ' 页仍在页面内自绘返回栏');
    assert(wxml.indexOf('back-arrow') < 0, name + ' 页仍在页面内自绘返回箭头');
    assert(wxml.indexOf('返回工作台') < 0, name + ' 页仍有返回工作台文案');
    assert(wxss.indexOf('.back-bar') < 0 && wxss.indexOf('.back-arrow') < 0, name + ' 页仍保留自绘箭头样式');
});
assert(indexJs.indexOf("url: '/pages/jobs/jobs',\n            fail: () => wx.reLaunch") >= 0, '工作台进入职位管理未用 navigateTo');
assert(indexJs.indexOf("url: '/pages/skills/skills',\n            fail: () => wx.reLaunch") >= 0, '工作台进入候选人管理未用 navigateTo');
console.log('SYSTEM BACK ARROW OK: 管理页用 navigateTo 进入，无页面内自绘箭头');

console.log('\nALL ADMIN ONLY & BACK ARROW CHECKS PASSED');
