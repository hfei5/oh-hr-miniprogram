// 验证：老设备升级补齐管理员演示账号 + 职位/候选人管理左上角返回工作台
const fs = require('fs');
const assert = require('assert');
const store = {};
const nav = [];

global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: o => { nav.push(o.url); },
    redirectTo: o => { nav.push(o.url); },
    reLaunch: o => { nav.push(o.url); },
    navigateBack: () => {},
    setNavigationBarTitle: () => {},
    getAccountInfoSync: () => ({ miniProgram: { appId: 'wx8e384c273c1469c6', envVersion: 'develop' } })
};
global.getApp = () => ({});
global.getCurrentPages = () => [];
let lastCfg = null;
global.Page = cfg => { lastCfg = cfg; };

function loadPage(rel) {
    delete require.cache[require.resolve(rel)];
    require(rel);
    const cfg = lastCfg;
    const page = Object.assign({}, cfg);
    page.data = JSON.parse(JSON.stringify(cfg.data || {}));
    page.setData = function (patch, cb) { Object.assign(page.data, patch); if (cb) cb.call(page); };
    return page;
}

const d = require('../utils/data.js');

// 1) 模拟老设备：storage 里只有两个旧演示账号，没有管理员
const dataText = fs.readFileSync('utils/data.js', 'utf8');
const keyMatch = dataText.match(/const KEY_ACCOUNTS\s*=\s*'([^']+)'/);
assert(keyMatch, '未找到账号存储 key');
const accKey = keyMatch[1];
store[accKey] = [
    { id: 'u_seeker', phone: '13800000001', nickname: '鸿小明', role: 'seeker', source: 'demo' },
    { id: 'u_recruiter', phone: '13900000001', nickname: '深开鸿 HR', role: 'recruiter', source: 'demo' }
];
d.ensureSeed();
const accounts = d.getAccounts();
assert(accounts.length === 3, '升级后账号数量应为 3，实际 ' + accounts.length);
assert(accounts.some(a => a.id === 'u_admin'), '老设备升级后管理员账号未补入');
assert(accounts.filter(a => a.id === 'u_seeker')[0].nickname === '鸿小明', '升级覆盖了旧账号数据');
assert(d.loginDemo('u_admin') && d.isCurrentUserAdmin(), '升级后管理员账号不可登录');
d.ensureSeed();
assert(d.getAccounts().length === 3, '重复初始化导致管理员账号重复写入');
console.log('UPGRADE OK: 老设备升级补齐管理员账号，不重复、不覆盖旧数据');

// 2) 两个管理页用 navigateTo 进入，返回箭头由微信导航栏提供，页面内不再自绘
['jobs', 'skills'].forEach(function (name) {
    const wxml = fs.readFileSync('pages/' + name + '/' + name + '.wxml', 'utf8');
    const wxss = fs.readFileSync('pages/' + name + '/' + name + '.wxss', 'utf8');
    assert(wxml.indexOf('back-bar') < 0 && wxml.indexOf('back-arrow') < 0, name + ' 页仍在页面内自绘返回箭头');
    assert(wxss.indexOf('.back-bar') < 0 && wxss.indexOf('.back-arrow') < 0, name + ' 页仍保留自绘箭头样式');
});
const indexJs2 = fs.readFileSync('pages/index/index.js', 'utf8');
assert(indexJs2.indexOf("wx.navigateTo({\n            url: '/pages/jobs/jobs',") >= 0, '职位管理未用 navigateTo 进入');
assert(indexJs2.indexOf("wx.navigateTo({\n            url: '/pages/skills/skills',") >= 0, '候选人管理未用 navigateTo 进入');
console.log('SYSTEM BACK ARROW OK: 管理页由微信导航栏提供系统返回箭头');

// 3) 点击返回回到工作台
const jobsPage = loadPage('../pages/jobs/jobs.js');
jobsPage.goWorkbench();
assert(nav.some(u => u === '/pages/index/index'), '返回按钮未跳回工作台');
console.log('BACK NAV OK: 返回按钮跳回工作台');

console.log('UPGRADE AND BACK OK');
