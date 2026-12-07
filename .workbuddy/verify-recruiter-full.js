// 端到端验证：招聘者端完整功能（自绘导航 / 认证 / 公司主页 / 统计 / 职位状态 / 候选人管理 / 权益）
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
global.setTimeout = (fn) => { fn(); return 0; };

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
const tabbar = require('../utils/tabbar.js');

// ---- 1) 自绘导航：招聘者四页，无找职位/技能选岗 ----
d.loginDemo('u_recruiter');
const rtabs = tabbar.getTabs('home');
assert(rtabs.length === 4, '招聘者导航不是四页');
assert(rtabs.map(t => t.text).join(',') === '工作台,职位,消息,我的', '招聘者导航文案不对');
assert(!rtabs.some(t => t.text === '找职位' || t.text === '技能选岗'), '招聘者仍有求职导航');
assert(rtabs.filter(t => t.textClass === 'on').length === 1, '导航高亮不全');
d.loginDemo('u_seeker');
assert(tabbar.getTabs('jobs').length === 4, '求职者导航不是四页');
console.log('NAV OK: 招聘者四页 / 求职者四页 / 技能选岗已合并到找职位');

// ---- 2) 认证页：招聘者实名 + 企业认证 + 身份标注 ----
d.loginDemo('u_recruiter');
const certPage = loadPage('../pages/certification/certification.js');
certPage.onShow();
assert(certPage.data.isRecruiter === true, '认证页招聘者身份异常');
assert(certPage.data.realBadge === '已认证', '演示招聘者实名未认证');
assert(certPage.data.companyBadge === '未认证', '演示招聘者企业认证状态不对');
assert(certPage.data.showIdentityTip === true, '个人招聘者身份提示未显示');
certPage.setData({ realName: '张三', licenseNo: '91440300XXXX' });
certPage.chooseEnterprise();
assert(certPage.data.personalRecruiter === false, '切换到企业认证失败');
certPage.submitCert();
const certAfter = d.getCert();
assert(certAfter.companyVerified === true && certAfter.realName === '张三', '企业认证提交未生效');
d.loginDemo('u_seeker');
const certBlocked = loadPage('../pages/certification/certification.js');
certBlocked.onShow();
assert(certBlocked.data.isRecruiter === false, '求职者不应进入认证功能');
console.log('CERT OK: 实名/企业认证提交 / 个人身份标注 / 求职者拦截');

// ---- 3) 公司主页管理 ----
d.loginDemo('u_recruiter');
const companyPage = loadPage('../pages/company-manage/company-manage.js');
companyPage.onShow();
assert(companyPage.data.isRecruiter === true, '公司主页招聘者身份异常');
assert(companyPage.data.name === '深开鸿', '公司名回填异常');
assert(companyPage.data.onlineJobs >= 1, '在招职位数异常');
companyPage.setData({ name: '深开鸿科技', intro: '测试介绍', industry: '基础软件', scale: '1000人', address: '深圳', logoText: '深', cardName: '李招聘', cardRole: 'HR', contact: 'hr@test.com' });
companyPage.save();
assert(d.getCompanyProfile().name === '深开鸿科技', '公司主页保存未生效');
companyPage.toggleEdit();
assert(companyPage.data.editBtnText === '取消编辑', '编辑按钮文案未预计算');
console.log('COMPANY OK: 资料回填 / 编辑保存 / 在招职位展示 / 名片');

// ---- 4) 数据统计与漏斗 ----
const statsPage = loadPage('../pages/recruit-stats/recruit-stats.js');
statsPage.onShow();
assert(statsPage.data.isRecruiter === true, '统计页招聘者身份异常');
assert(statsPage.data.funnel.length === 6, '漏斗应有六步');
assert(statsPage.data.funnel[0].label === '曝光' && statsPage.data.funnel[5].label === '录用', '漏斗步骤不对');
assert(statsPage.data.funnel.every(s => typeof s.widthPercent === 'number'), '漏斗宽度未预计算');
assert(statsPage.data.jobCompare.length >= 1, '职位效果对比为空');
console.log('STATS OK: 招聘漏斗六步 / 职位效果对比 / 转化率');

// ---- 5) 职位管理状态 Tab / 刷新 / 复制 / 发布 ----
const jobsPage = loadPage('../pages/jobs/jobs.js');
jobsPage.onLoad({});
jobsPage.onShow();
assert(jobsPage.data.isRecruiter === true, '职位管理页招聘者身份异常');
assert(jobsPage.data.statusTabs.length === 5, '职位状态 Tab 应为五个');
assert(jobsPage.data.myJobs.length >= 1, '职位管理列表为空');
assert(jobsPage.data.myJobs[0].exposureText !== undefined, '职位数据未预计算');
const firstJobId = jobsPage.data.myJobs[0].id;
const beforeExposure = d.getJob(firstJobId).exposure || d.getJob(firstJobId).views || 0;
tap(jobsPage, 'handleJobAction', { id: firstJobId, action: 'refresh' });
const afterExposure = d.getJob(firstJobId).exposure || d.getJob(firstJobId).views || 0;
assert(afterExposure === beforeExposure + 20, '刷新未提升职位曝光');
tap(jobsPage, 'handleJobAction', { id: firstJobId, action: 'copy' });
const drafts = d.getMyJobs().filter(j => j.status === 'draft');
assert(drafts.length >= 1, '复制未生成草稿');
jobsPage.setStatusTab({ currentTarget: { dataset: { key: 'draft' } } });
assert(jobsPage.data.myJobs.length >= 1 && jobsPage.data.myJobs[0].statusText === '草稿', '草稿 Tab 筛选异常');
tap(jobsPage, 'handleJobAction', { id: drafts[0].id, action: 'toggle' });
assert(d.getJob(drafts[0].id).status === 'online', '草稿发布失败');
console.log('JOBS OK: 状态Tab / 刷新提曝光(无额度) / 复制草稿 / 草稿发布');

// ---- 6) 候选人管理：状态筛选 / 职位筛选 / 录用 / 不合适 / 收藏 ----
const candPage = loadPage('../pages/skills/skills.js');
candPage.onLoad();
candPage.onShow();
assert(candPage.data.isRecruiter === true, '候选人页招聘者身份异常');
assert(candPage.data.candidateTabs.length === 6, '候选人状态 Tab 应为六个');
assert(candPage.data.jobFilters.length >= 2, '职位筛选列表异常');
assert(candPage.data.applications.length >= 1, '候选人列表为空');
const appId = candPage.data.applications[0].id;
const applicantId = d.getReceivedApplications()[0].applicantId;
tap(candPage, 'handleAppAction', { id: appId, action: 'favorite' });
assert(d.isFavoriteJob(applicantId) === true, '收藏候选人失败');
tap(candPage, 'handleAppAction', { id: appId, action: 'hire' });
assert(candPage.data.showConfirm === true && candPage.data.confirmAction === 'hire', '录用未弹二次确认');
assert(d.getApplication(appId).status !== 'hired', '确认前不应立即录用');
tap(candPage, 'confirmAction', {});
assert(d.getApplication(appId).status === 'hired', '标记录用失败');
candPage.setCandidateTab({ currentTarget: { dataset: { key: 'hired' } } });
assert(candPage.data.applications.length >= 1, '已录用筛选为空');
console.log('CANDIDATES OK: 状态筛选 / 职位筛选 / 录用 / 收藏候选人');

// ---- 7) 工作台：今日数据 / 待办 / 权益 / 快捷入口 ----
d.loginDemo('u_recruiter');
const homePage = loadPage('../pages/index/index.js');
homePage.onShow();
assert(homePage.data.isRecruiter === true, '工作台招聘者身份异常');
assert(homePage.data.recruiterStats.length === 4, '招聘概览应为四项');
assert(homePage.data.todayStats === undefined, '工作台仍有重复的今日数据卡');
assert(homePage.data.todoItems === undefined, '工作台仍有重复的待办事项卡');
assert(homePage.data.quickActions === undefined, '工作台仍有重复的五宫格快捷入口');
assert(homePage.data.manageEntries.length === 4, '招聘管理卡片应为四项（含面试日程与数据统计）');
assert(homePage.data.manageEntries.every(e => e.countText !== undefined), '招聘管理数量未预计算');
assert(homePage.data.benefitsText === undefined, '工作台仍保留免费版权益条');
assert(homePage.data.tabItems.map(t => t.text).join(',') === '工作台,职位,消息,我的', '工作台自绘导航异常');
console.log('WORKBENCH OK: 招聘概览 / 招聘管理 / 投递与面试 / 去重 / 自绘导航');

// ---- 8) 聊天页招聘者增强 ----
const chats = d.getChats();
if (chats.length > 0) {
    const chatPage = loadPage('../pages/chat/chat.js');
    chatPage.onLoad({ id: chats[0].id });
    assert(chatPage.data.isRecruiter === true, '聊天页招聘者身份异常');
    assert(chatPage.data.showQuickReplies === true && chatPage.data.quickReplyItems.length >= 1, '快捷回复未展示');
    chatPage.quickReply({ currentTarget: { dataset: { index: 0 } } });
    chatPage.sendJobCard();
    const chatAfter = d.getChat(chats[0].id);
    const hasCard = chatAfter.messages.some(m => m.content.indexOf('职位推荐') >= 0);
    assert(hasCard, '职位卡片未发送');
    console.log('CHAT OK: 快捷回复 / 职位卡片 / 招聘者工具');
}

// ---- 9) 我的页招聘者新菜单 ----
d.loginDemo('u_recruiter');
const profilePage = loadPage('../pages/profile/profile.js');
profilePage.onShow();
const allMenus = profilePage.data.menuGroups.reduce((all, g) => all.concat(g.items), []);
const menuTexts = allMenus.map(i => i.text).join(',');
assert(menuTexts.indexOf('企业 / 招聘者认证') >= 0, '缺少认证入口');
assert(menuTexts.indexOf('公司主页管理') >= 0, '缺少公司主页入口');
assert(menuTexts.indexOf('数据统计') < 0, '我的页不应再放数据统计');
assert(menuTexts.indexOf('面试日程') < 0, '我的页不应再放面试日程');
assert(menuTexts.indexOf('套餐 / 权益') < 0, '我的页不应再有套餐权益入口');
assert(menuTexts.indexOf('客服 / 反馈 / 举报') >= 0, '缺少客服反馈入口');
assert(menuTexts.indexOf('消息通知管理') >= 0, '缺少消息通知管理入口');
assert(menuTexts.indexOf('发布新职位') < 0, '我的页不应再有发布职位');
assert(menuTexts.indexOf('职位管理') < 0, '我的页不应再有职位管理');
assert(menuTexts.indexOf('候选人 / 简历管理') < 0, '我的页不应再有候选人管理');
assert(profilePage.data.title === '我的', '我的页标题异常');
const profileWxmlFull = fs.readFileSync(path.join(__dirname, '..', 'pages/profile/profile.wxml'), 'utf8');
assert(profileWxmlFull.indexOf('profile-hero') < 0, '我的页仍有 PROFILE 标题区');
assert(profileWxmlFull.indexOf('hero-eyebrow') < 0, '我的页仍有 PROFILE 眉标');
console.log('PROFILE OK: 认证 / 公司主页 / 统计 / 客服 / 通知管理，套餐权益与发布岗位已移出');

// ---- 10) WXML 兼容性：新页面无三元/复杂表达式 ----
const wxmlFiles = [
    'pages/certification/certification.wxml',
    'pages/company-manage/company-manage.wxml',
    'pages/recruit-stats/recruit-stats.wxml',
    'pages/index/index.wxml',
    'pages/jobs/jobs.wxml',
    'pages/skills/skills.wxml',
    'pages/post-job/post-job.wxml'
];
for (let i = 0; i < wxmlFiles.length; i += 1) {
    const text = fs.readFileSync(path.join(__dirname, '..', wxmlFiles[i]), 'utf8');
    assert(!/\{\{[^}]*\?[^}]*\}\}/.test(text), wxmlFiles[i] + ' 存在三元表达式');
    assert(!/\{\{[^}]*\b(length|indexOf|join|map|filter)\s*\(/.test(text), wxmlFiles[i] + ' 存在函数调用表达式');
}
// 原生 tabBar 已移除
const appJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'app.json'), 'utf8'));
assert(appJson.tabBar === undefined, '原生 tabBar 未移除，招聘者仍会看到找职位/技能选岗');
console.log('WXML/CONFIG OK: 无复杂表达式 / 原生 tabBar 已移除');

console.log('\nALL RECRUITER CHECKS PASSED');
