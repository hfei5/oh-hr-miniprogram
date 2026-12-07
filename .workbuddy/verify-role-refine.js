// 验证本轮调整：招聘者「我的」精简 / 工作台候选人岗位管理 / 通知管理按身份差异化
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
    page.setData = function (patch, cb) {
        Object.assign(page.data, patch);
        if (cb) cb.call(page);
    };
    return page;
}
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function tap(page, method, dataset) {
    page[method]({ currentTarget: { dataset: dataset || {} }, detail: {} });
}

const d = require('../utils/data.js');
d.ensureSeed();

// ---- 1) 招聘者「我的」：无发布/岗位/投递/沟通入口 ----
d.loginDemo('u_recruiter');
const profileRecruiter = loadPage('../pages/profile/profile.js');
profileRecruiter.onShow();
const menus = profileRecruiter.data.menuGroups.reduce((all, g) => all.concat(g.items), []);
const texts = menus.map(i => i.text).join(',');
assert(texts.indexOf('发布新职位') < 0, '我的页仍有发布职位');
assert(texts.indexOf('职位管理') < 0, '我的页仍有职位管理');
assert(texts.indexOf('投递管理') < 0, '我的页仍有投递管理');
assert(texts.indexOf('沟通消息') < 0, '我的页仍有沟通消息');
assert(texts.indexOf('候选人 / 简历管理') < 0, '我的页仍有候选人管理');
assert(texts.indexOf('面试日程') < 0 && texts.indexOf('数据统计') < 0, '面试与统计应移出我的页、放到工作台');
assert(texts.indexOf('消息通知管理') >= 0, '我的页缺少消息通知管理');
assert(profileRecruiter.data.title === '我的', '我的页标题不是我的');
assert(profileRecruiter.data.showSkillStrip === false, '招聘者仍显示技能方向');
console.log('PROFILE OK: 招聘者我的仅保留企业/记录/设置');

// ---- 2) 工作台：候选人与岗位管理入口 ----
const home = loadPage('../pages/index/index.js');
home.onShow();
assert(home.data.isRecruiter === true, '工作台身份异常');
assert(home.data.manageEntries.length === 4, '招聘管理卡片应为四项');
assert(home.data.manageEntries[0].title === '候选人管理' && home.data.manageEntries[1].title === '岗位管理'
    && home.data.manageEntries[2].title === '面试日程' && home.data.manageEntries[3].title === '数据统计', '招聘管理卡片标题不对');
assert(home.data.manageEntries.every(e => typeof e.countText === 'string' && typeof e.showCount === 'boolean'), '招聘管理数量未预计算');
assert(home.data.quickActions === undefined, '工作台仍保留重复快捷宫格');
assert(home.data.todayStats === undefined && home.data.todoItems === undefined, '工作台统计/待办仍重复');
navigations.length = 0;
tap(home, 'goManage', { key: 'candidates' });
assert(navigations.indexOf('/pages/skills/skills') >= 0, '候选人入口未跳候选人管理');
navigations.length = 0;
tap(home, 'goManage', { key: 'jobs' });
assert(navigations.indexOf('/pages/jobs/jobs') >= 0, '岗位入口未跳职位管理');
console.log('WORKBENCH OK: 候选人与岗位管理收拢到工作台');

// ---- 3) 消息通知管理：两种身份不同内容 ----
d.loginDemo('u_seeker');
const notifySeeker = loadPage('../pages/notification-settings/notification-settings.js');
notifySeeker.onShow();
const seekerTitles = notifySeeker.data.items.map(i => i.title).join(',');
assert(notifySeeker.data.roleLabel === '求职者', '求职者通知身份标签错误');
assert(seekerTitles.indexOf('投递进展') >= 0 && seekerTitles.indexOf('职位推荐') >= 0, '求职者通知项不对');
assert(seekerTitles.indexOf('招聘数据提醒') < 0, '求职者不应有招聘数据提醒');
assert(notifySeeker.data.items.length === 6, '求职者通知项应为六项');

d.loginDemo('u_recruiter');
const notifyRecruiter = loadPage('../pages/notification-settings/notification-settings.js');
notifyRecruiter.onShow();
const recruiterTitles = notifyRecruiter.data.items.map(i => i.title).join(',');
assert(notifyRecruiter.data.roleLabel === '招聘者', '招聘者通知身份标签错误');
assert(recruiterTitles.indexOf('新投递提醒') >= 0 && recruiterTitles.indexOf('候选人沟通提醒') >= 0 && recruiterTitles.indexOf('招聘数据提醒') >= 0, '招聘者通知项不对');
assert(recruiterTitles.indexOf('投递进展') < 0 && recruiterTitles.indexOf('职位推荐') < 0, '招聘者仍显示求职者通知项');
assert(notifyRecruiter.data.items.length === 6, '招聘者通知项应为六项');
assert(notifyRecruiter.data.summaryText.indexOf('招聘者') >= 0, '通知摘要未标注身份');
assert(notifyRecruiter.data.introDesc.indexOf('新投递') >= 0, '招聘者通知说明未差异化');

// 招聘数据开关真实生效：关闭后不再写入招聘数据提醒
d.saveNotificationSettings({ recruitData: false });
const before = d.getMessages().filter(m => (m.title || '').indexOf('招聘数据') >= 0).length;
d.addSystemMessage('招聘数据提醒', '职位曝光周报测试消息');
const after = d.getMessages().filter(m => (m.title || '').indexOf('招聘数据') >= 0).length;
assert(after === before, '关闭招聘数据提醒后仍写入消息');
d.saveNotificationSettings(d.DEFAULT_NOTIFY);
d.addSystemMessage('招聘数据提醒', '职位曝光周报恢复消息');
assert(d.getMessages().some(m => (m.content || '').indexOf('职位曝光周报恢复消息') >= 0), '恢复招聘数据提醒后未写入消息');
console.log('NOTIFY OK: 身份差异化 / 招聘数据开关真实生效');

// ---- 4) WXML 兼容性 ----
const wxmlFiles = [
    'pages/index/index.wxml',
    'pages/profile/profile.wxml',
    'pages/notification-settings/notification-settings.wxml'
];
for (let i = 0; i < wxmlFiles.length; i += 1) {
    const text = fs.readFileSync(path.join(__dirname, '..', wxmlFiles[i]), 'utf8');
    assert(!/\{\{[^}]*\?[^}]*\}\}/.test(text), wxmlFiles[i] + ' 存在三元表达式');
    assert(!/\{\{[^}]*\b(length|indexOf|join|map|filter)\s*\(/.test(text), wxmlFiles[i] + ' 存在函数调用表达式');
}
console.log('WXML OK: 无三元/复杂表达式');

// ---- 5) 候选人管理页：内容充实 / 统计 / 无退出登录 / 无一堆 0 ----
d.loginDemo('u_recruiter');
const cand = loadPage('../pages/skills/skills.js');
cand.onLoad();
cand.onShow();
assert(cand.data.isRecruiter === true, '候选人页身份异常');
assert(cand.data.overview.length === 4, '候选人概览应为四项');
assert(cand.data.applications.length >= 5, '候选人投递数据过少：' + cand.data.applications.length);
const candNames = cand.data.applications.map(a => a.applicantName).join(',');
assert(candNames.indexOf('陈思远') >= 0 && candNames.indexOf('林若涵') >= 0, '演示候选人未显示');
assert(cand.data.applications[0].avatarText !== undefined, '候选人头像文字未预计算');
assert(cand.data.applications[0].showSkills === true, '候选人技能标签未展示');
const statusTabs = cand.data.candidateTabs;
for (let i = 0; i < statusTabs.length; i += 1) {
    assert(statusTabs[i].countText !== undefined && typeof statusTabs[i].showCount === 'boolean', '状态 Tab 计数未预计算');
}
const hiredTab = statusTabs.filter(t => t.key === 'hired')[0];
assert(hiredTab && hiredTab.showCount === true, '已录用 Tab 不应为 0');
assert(cand.data.showLogoutConfirm === undefined, '候选人页不应有退出确认状态');
assert(cand.logout === undefined && cand.confirmLogout === undefined, '候选人页不应有退出登录方法');
const skillsWxml = fs.readFileSync(path.join(__dirname, '..', 'pages/skills/skills.wxml'), 'utf8');
assert(skillsWxml.indexOf('退出登录') < 0, '候选人页 WXML 仍显示退出登录');
const profileWxml = fs.readFileSync(path.join(__dirname, '..', 'pages/profile/profile.wxml'), 'utf8');
assert(profileWxml.indexOf('退出登录') >= 0, '「我的」页应保留退出登录入口');
console.log('CANDIDATES OK: 多位候选人 / 概览统计 / 技能标签 / 退出登录仅在「我的」页');

// ---- 6) 工作台无免费版权益条 ----
const homeForBenefits = loadPage('../pages/index/index.js');
homeForBenefits.onShow();
assert(homeForBenefits.data.benefitsText === undefined, '工作台仍有免费版权益条');
const homeWxml = fs.readFileSync(path.join(__dirname, '..', 'pages/index/index.wxml'), 'utf8');
assert(homeWxml.indexOf('benefits-bar') < 0 && homeWxml.indexOf('免费版') < 0, '工作台 WXML 仍有免费版权益条');
console.log('BENEFITS OK: 工作台免费版权益条已删除');

console.log('\nALL ROLE REFINEMENT CHECKS PASSED');
