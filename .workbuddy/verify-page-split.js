function __registeredPages(appJson) {
  var list = (appJson.pages || []).slice();
  var subs = appJson.subPackages || appJson.subpackages || [];
  for (var i = 0; i < subs.length; i += 1) {
    var root = subs[i].root || "";
    var pages = subs[i].pages || [];
    for (var j = 0; j < pages.length; j += 1) list.push(root + "/" + pages[j]);
  }
  return list;
}
// 验证：万能 channel 页下线，功能拆成独立页，所有跳转指向各自专属页
const fs = require('fs');
const path = require('path');
const store = {};
let lastPage = null;
const navigations = [];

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
function tap(page, method, dataset) {
    page[method]({ currentTarget: { dataset: dataset || {} }, detail: {} });
}

const root = path.join(__dirname, '..');
const d = require('../utils/data.js');
d.ensureSeed();

// ---- 1) channel 万能页彻底下线 ----
const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
assert(__registeredPages(appJson).indexOf('pages/channel/channel') < 0, 'app.json 仍注册 channel');
assert(!fs.existsSync(path.join(root, 'pages/channel')), 'channel 页文件仍存在');
console.log('CHANNEL OK: 万能页已从注册与文件中移除');

// ---- 2) 四个独立页都已注册、文件齐全 ----
const newPages = ['applications', 'favorites', 'companies', 'about'];
for (let i = 0; i < newPages.length; i += 1) {
    const key = newPages[i];
    const registered = __registeredPages(appJson);
    let rel = 'pages/' + key + '/' + key;
    for (let r = 0; r < registered.length; r += 1) {
        if (registered[r].indexOf('/' + key + '/' + key) >= 0) { rel = registered[r]; break; }
    }
    assert(registered.indexOf(rel) >= 0, key + ' 未注册');
    const base = path.join(root, rel);
    ['js', 'wxml', 'wxss', 'json'].forEach(ext => {
        assert(fs.existsSync(base + '.' + ext), key + '.' + ext + ' 缺失');
    });
}
console.log('PAGES OK: 我的投递/我的收藏/生态企业/关于 四个独立页齐全');

// ---- 3) 业务代码无任何 channel 跳转 ----
const jsFiles = [];
function walk(dir) {
    fs.readdirSync(dir).forEach(name => {
        const full = path.join(dir, name);
        if (fs.statSync(full).isDirectory()) walk(full);
        else if (name.endsWith('.js')) jsFiles.push(full);
    });
}
walk(path.join(root, 'pages'));
walk(path.join(root, 'utils'));
for (let i = 0; i < jsFiles.length; i += 1) {
    const text = fs.readFileSync(jsFiles[i], 'utf8');
    assert(text.indexOf('channel?type=') < 0, jsFiles[i] + ' 仍有 channel 跳转');
}
console.log('ROUTES OK: 无 channel?type 残留跳转');

// ---- 4) 首页宫格：校招/社招走职位页，企业/投递走独立页 ----
d.loginDemo('u_seeker');
const home = loadPage('../pages/index/index.js');
home.onShow();
const entries = home.data.entries;
assert(entries.length === 5, '首页宫格应保留五项');
const paths = entries.map(e => e.path);
assert(paths.indexOf('/pages/jobs/jobs?type=campus') >= 0, '校园招聘未走职位页筛选');
assert(paths.indexOf('/pages/jobs/jobs?type=social') >= 0, '社会招聘未走职位页筛选');
assert(paths.indexOf('/pages/companies/companies') >= 0, '生态企业未走独立页');
assert(paths.indexOf('/pages/applications/applications') >= 0, '我的投递未走独立页');
assert(!paths.some(p => p.indexOf('channel') >= 0), '首页宫格仍有 channel 入口');
assert(!paths.some(p => p.indexOf('learn') >= 0 || p.indexOf('event') >= 0), '首页仍有学习/活动静态入口');
navigations.length = 0;
tap(home, 'goEntry', { index: 0 });
assert(navigations.indexOf('/pages/jobs/jobs?type=campus') >= 0, '校园招聘跳转异常');
console.log('HOME OK: 宫格入口分流到各自页面 / 无同页重复');

// ---- 5) 独立页数据加载正确 ----
const appPage = loadPage('../pages/applications/applications.js');
appPage.onShow();
assert(appPage.data.applications.length >= 2, '我的投递页数据异常');
assert(appPage.data.showInterviewEntry === true, '我的投递页面试入口缺失');
const favPage = loadPage('../pages/favorites/favorites.js');
favPage.onShow();
assert(Array.isArray(favPage.data.jobs), '我的收藏页数据异常');
const compPage = loadPage('../pages/companies/companies.js');
compPage.onShow();
assert(compPage.data.companies.length >= 1, '生态企业页数据异常');
const aboutPage = loadPage('../pages/about/about.js');
aboutPage.onLoad();
console.log('DATA OK: 投递/收藏/企业/关于 独立页均可加载');

// ---- 6) 我的页菜单：投递/收藏/关于各自独立页 ----
const profile = loadPage('../pages/profile/profile.js');
profile.onShow();
const menus = profile.data.menuGroups.reduce((all, g) => all.concat(g.items), []);
const appMenu = menus.filter(i => i.text === '我的投递')[0];
const favMenu = menus.filter(i => i.text === '我的收藏')[0];
const aboutMenu = menus.filter(i => i.text === '关于鸿云人才')[0];
assert(appMenu && appMenu.path === '/pages/applications/applications', '我的投递菜单未指向独立页');
assert(favMenu && favMenu.path === '/pages/favorites/favorites', '我的收藏菜单未指向独立页');
assert(aboutMenu && aboutMenu.path === '/pages/about/about', '关于菜单未指向独立页');
console.log('PROFILE OK: 投递/收藏/关于 菜单指向各自独立页');

// ---- 7) WXML 兼容：新页面无复杂表达式 ----
const wxmls = ['applications', 'favorites', 'companies', 'about'];
for (let i = 0; i < wxmls.length; i += 1) {
    const registered = __registeredPages(appJson);
    let rel = 'pages/' + wxmls[i] + '/' + wxmls[i];
    for (let r = 0; r < registered.length; r += 1) {
        if (registered[r].indexOf('/' + wxmls[i] + '/' + wxmls[i]) >= 0) { rel = registered[r]; break; }
    }
    const text = fs.readFileSync(path.join(root, rel + '.wxml'), 'utf8');
    assert(!/\{\{[^}]*\?[^}]*\}\}/.test(text), wxmls[i] + ' 存在三元表达式');
    assert(!/\{\{[^}]*\b(length|indexOf|join|map|filter)\s*\(/.test(text), wxmls[i] + ' 存在函数调用表达式');
}
console.log('WXML OK: 新页面无复杂表达式');

console.log('\nALL PAGE SPLIT CHECKS PASSED');
