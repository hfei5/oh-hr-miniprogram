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
// 验证：① 先登录求职者再切招聘者，角色/底部导航立即切换；② 待处理投递丰富卡片与快捷操作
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
    setNavigationBarTitle: () => {},
    getAccountInfoSync: () => ({ miniProgram: { appId: 'wx8e384c273c1469c6', envVersion: 'develop' } })
};
global.getApp = () => ({});
global.Page = cfg => { lastPage = cfg; };

function loadPage(rel) {
    delete require.cache[require.resolve(rel)];
    require(rel);
    const cfg = lastPage;
    const page = Object.assign({}, cfg);
    page.data = JSON.parse(JSON.stringify(cfg.data));
    page.setData = function (patch, cb) { Object.assign(page.data, patch); if (typeof cb === 'function') cb.call(page); };
    return page;
}
function assert(ok, msg) { if (!ok) throw new Error(msg); }

const root = path.join(__dirname, '..');
const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
const d = require('../utils/data.js');
d.ensureSeed();
const tabbar = require('../utils/tabbar.js');

// ---- 1) 登录切换：先求职者，再招聘者 ----
d.logout();
d.loginDemo('u_seeker');
assert(d.getRole() === 'seeker', '登录求职者后角色应为求职者');
assert(tabbar.getTabs('home').length === 4, '求职者底部导航应四项');
assert(tabbar.getTabs('home').some(t => t.text === '找职位'), '求职者导航应含找职位');

d.logout();
d.loginDemo('u_recruiter');
assert(d.getRole() === 'recruiter', '切换招聘者后角色应仍为招聘者（bug 回归）');
const recruiterTabs = tabbar.getTabs('home').map(t => t.text);
assert(recruiterTabs.length === 4, '招聘者底部导航应四项');
assert(recruiterTabs.indexOf('工作台') >= 0 && recruiterTabs.indexOf('职位') >= 0, '招聘者导航应为工作台/职位/消息/我的');
assert(recruiterTabs.indexOf('找职位') < 0 && recruiterTabs.indexOf('技能选岗') < 0, '招聘者导航不应出现找职位/技能选岗');

// 首页按招聘者渲染
const home = loadPage(path.join(root, 'pages/index/index.js'));
home.onShow();
assert(home.data.isRecruiter === true, '切换招聘者后首页应按招聘者渲染（bug 回归）');
assert(home.data.tabItems.length === 4 && home.data.tabItems[0].text === '工作台', '首页导航文案未随身份切换');
console.log('SWITCH OK: 先求职者后招聘者，角色/导航/首页即时切换');

// ---- 2) 真机旧数据：scoped KEY_ROLE 残留求职者，仍按账号身份判定 ----
// loginDemo 已同步角色；这里再手动把当前账号的 scoped 角色写成 seeker 模拟残留
const uid = d.getCurrentUserId();
store['hy_role_v1_' + uid] = 'seeker';
assert(d.getRole() === 'recruiter', 'scoped 角色残留时仍应按账号身份判定');
console.log('ROLE SOURCE OK: 角色以账号锁定身份为准，不受残留缓存影响');

// ---- 3) 待处理投递丰富卡片 ----
delete store['hy_role_v1_' + uid];
const home2 = loadPage(path.join(root, 'pages/index/index.js'));
home2.onShow();
assert(home2.data.pendingApps.length >= 1, '应有待处理投递');
const app = home2.data.pendingApps[0];
assert(app.applicantName && app.avatarText, '待处理投递缺候选人姓名/头像');
assert(app.jobTitle && app.metaText, '待处理投递缺岗位/投递信息');
assert(typeof app.showSkills === 'boolean' && Array.isArray(app.skillTags), '待处理投递技能标签未预计算');
assert(app.statusText === '待处理' || app.statusText === '已查看', '待处理投递状态文案异常');
assert(app.showGreet === true && typeof app.showInvite === 'boolean' && typeof app.showViewed === 'boolean', '待处理投递操作按钮未预计算');

const wxml = fs.readFileSync(path.join(root, 'pages/index/index.wxml'), 'utf8');
assert(wxml.indexOf('pending-card') >= 0, '待处理投递丰富卡片 WXML 缺失');
assert(wxml.indexOf('handlePendingAction') >= 0, '待处理投递操作未绑定');
console.log('PENDING UI OK: 候选人信息/技能标签/简历摘要/快捷操作齐全');

// ---- 4) 待处理投递操作跳转 ----
navigations.length = 0;
home2.handlePendingAction({ currentTarget: { dataset: { id: app.id, action: 'greet' } } });
assert(navigations.some(u => u.indexOf('/pages/chat/chat?id=') === 0), '打招呼应打开聊天页');
navigations.length = 0;
home2.handlePendingAction({ currentTarget: { dataset: { id: app.id, action: 'resume' } } });
assert(navigations.some(u => u.indexOf('/pages/candidate-resume/candidate-resume?id=') === 0), '看简历应打开候选人简历页');
navigations.length = 0;
home2.handlePendingAction({ currentTarget: { dataset: { id: app.id, action: 'invite' } } });
assert(navigations.some(u => u.indexOf('/pages/interview-invite/interview-invite?appId=') === 0), '邀面试应打开面试邀请页');
console.log('PENDING ACTION OK: 打招呼/看简历/邀面试跳转正确');

// ---- 5) 工作台「待处理投递」全部入口与卡片跳独立页，不跳候选人管理 ----
const indexWxml = fs.readFileSync(path.join(root, 'pages/index/index.wxml'), 'utf8');
assert(indexWxml.indexOf('goPendingApplications') >= 0, '工作台待处理投递入口未改为独立页');
navigations.length = 0;
home2.goPendingApplications();
assert(navigations.some(u => u === '/pages/pending-applications/pending-applications'), '工作台应跳独立待处理投递页');
console.log('WORKBENCH LINK OK: 待处理投递全部/卡片进独立页，不再跳候选人管理');

// ---- 6) 独立待处理投递页：注册/概览/筛选/卡片/操作 ----
assert(__registeredPages(appJson).indexOf('pages/pending-applications/pending-applications') >= 0, 'app.json 未注册独立待处理投递页');
const pend = loadPage(path.join(root, 'pages/pending-applications/pending-applications.js'));
pend.onShow();
assert(pend.data.isRecruiter === true && pend.data.applications.length >= 1, '独立页招聘者身份/投递数据异常');
assert(pend.data.overview.length === 4 && pend.data.statusTabs.length === 6, '独立页概览/状态筛选异常');
assert(pend.data.jobFilters.length >= 2, '独立页职位筛选异常');
const first = pend.data.applications[0];
assert(first.statusText === '待处理', '独立页应把待处理投递排在最前');
assert(first.applicantName && first.avatarText && Array.isArray(first.skillTags), '独立页卡片候选人信息异常');
assert(first.showHire === true || first.showReject === true, '独立页卡片缺处理操作');
const pendWxml = fs.readFileSync(path.join(root, 'pages/pending-applications/pending-applications.wxml'), 'utf8');
assert(pendWxml.indexOf('handleAppAction') >= 0 && pendWxml.indexOf('cust-tabbar') >= 0, '独立页操作/导航绑定缺失');
// 状态筛选
pend.setStatusTab({ currentTarget: { dataset: { key: 'submitted' } } });
assert(pend.data.applications.length >= 1 && pend.data.applications.every(a => a.statusText === '待处理'), '独立页状态筛选异常');
console.log('STANDALONE PAGE OK: 注册/概览/筛选/卡片排序/操作齐全');

console.log('\nALL SWITCH & PENDING CHECKS PASSED');
