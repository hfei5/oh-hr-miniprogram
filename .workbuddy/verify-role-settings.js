// 验证：技能方向自选 / 消息通知设置真实生效 / 职位编辑下架 / 招聘者专属界面 / tab 身份同步
async function main() {
const fs = require('fs');
const path = require('path');
const store = {};
let lastPage = null;
const navigations = [];
const tabItems = [];

global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: o => { navigations.push(o.url); if (o.fail) o.fail(); },
    redirectTo: o => { navigations.push(o.url); },
    reLaunch: o => { navigations.push(o.url); },
    switchTab: () => {},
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

function assert(ok, message) {
    if (!ok) throw new Error(message);
}

function tap(page, method, dataset) {
    page[method]({ currentTarget: { dataset: dataset || {} } });
}

const d = require('../utils/data.js');
d.ensureSeed();
const tabbar = require('../utils/tabbar.js');

// ---- 1) 演示数据 / 账号隔离 ----
d.loginDemo('u_seeker');
assert(Array.isArray(d.getMySkills()) && d.getMySkills().length > 0, '演示求职者未预置技能方向');
const settings = d.getNotificationSettings();
assert(settings.application === true && settings.interview === true && settings.chat === true, '通知默认没有全部开启');
d.loginDemo('u_recruiter');
assert(d.getMySkills().length === 0, '招聘者不该有求职者技能方向');
console.log('SEED OK: 技能方向 / 通知设置按账号隔离');

// ---- 2) 我的技能方向：页面选择 -> 保存 -> 推荐 -> 首页展示 ----
d.loginDemo('u_seeker');
const mySkillsPage = loadPage('../pages/my-skills/my-skills.js');
mySkillsPage.onShow();
assert(mySkillsPage.data.showEditor === true, '技能方向页编辑区未显示');
assert(mySkillsPage.data.groups.length === 2, '技能分组数量不对');
tap(mySkillsPage, 'toggleSkill', { name: '应用开发' });
assert(mySkillsPage.data.selected.indexOf('应用开发') >= 0, '选择技能方向失败');
mySkillsPage.save();
assert(d.getMySkills().indexOf('应用开发') >= 0, '技能方向未持久化');
assert(d.getProfile().skills.indexOf('应用开发') >= 0, '技能方向未同步到个人资料');
const recs = d.getMySkillRecommendations(3);
assert(recs.length > 0 && recs[0].matchText.indexOf('匹配') >= 0, '技能推荐职位未生成');
const jobsSeeker = loadPage('../pages/jobs/jobs.js');
jobsSeeker.onLoad({});
jobsSeeker.onShow();
assert(jobsSeeker.data.isRecruiter === false, '求职者找职位页身份判断错误');
assert(jobsSeeker.data.showSkillRecommend === true, '找职位页技能推荐区未显示');
assert(jobsSeeker.data.recommendItems.length > 0, '找职位页推荐职位为空');
const indexSeeker = loadPage('../pages/index/index.js');
indexSeeker.onShow();
assert(indexSeeker.data.showSkillRecommend === undefined, '首页仍残留技能推荐模块');
console.log('MY SKILLS OK: 自选 / 保存 / 资料同步 / 匹配推荐 / 找职位页展示');

// ---- 3) 通知设置：推荐开关控制找职位页推荐区 ----
const notifyPage = loadPage('../pages/notification-settings/notification-settings.js');
notifyPage.onShow();
assert(notifyPage.data.items.length === 6, '通知设置项数量不对');
tap(notifyPage, 'toggle', { key: 'recommend' });
assert(d.isNotifyEnabled('recommend') === false, '职位推荐开关未生效');
jobsSeeker.refresh();
assert(jobsSeeker.data.showSkillRecommend === false, '关闭推荐后找职位页仍显示推荐区');
d.saveNotificationSettings({ recommend: true });
console.log('NOTIFY OK: 设置页开关 / 找职位页推荐联动');

// ---- 4) 各类通知开关真实作用于消息生成 ----
d.loginDemo('u_recruiter');
d.saveNotificationSettings({ application: false });
d.loginDemo('u_seeker');
const appForFilter = d.addApplication({
    jobId: 'j_notify_test', jobTitle: '通知过滤测试岗位', company: '测试企业',
    ownerId: 'u_recruiter', salary: '20-30K'
});
d.loginDemo('u_recruiter');
let recruiterMsgs = d.getMessages();
assert(!recruiterMsgs.some(m => m.content && m.content.indexOf('通知过滤测试岗位') >= 0), '关闭投递通知后仍生成了消息');
d.saveNotificationSettings({ application: true });
d.loginDemo('u_seeker');
d.addApplication({
    jobId: 'j_notify_test2', jobTitle: '通知恢复测试岗位', company: '测试企业',
    ownerId: 'u_recruiter', salary: '20-30K'
});
d.loginDemo('u_recruiter');
recruiterMsgs = d.getMessages();
assert(recruiterMsgs.some(m => m.content && m.content.indexOf('通知恢复测试岗位') >= 0), '恢复投递通知后未生成消息');
console.log('NOTIFY OK: 投递进展开关过滤 / 恢复');

// 面试邀请通知
d.loginDemo('u_seeker');
d.saveNotificationSettings({ interview: false });
d.loginDemo('u_recruiter');
const invited = d.createInterview(appForFilter.id, {
    date: '2026-12-20', time: '10:00', mode: '线上视频', place: '', contact: 'HR', note: ''
});
assert(invited.ok, '创建面试邀请失败: ' + invited.message);
d.loginDemo('u_seeker');
assert(d.getMyInterviews().some(i => i.id === invited.interview.id), '面试日程未生成');
assert(!d.getMessages().some(m => m.interviewId === invited.interview.id), '关闭面试通知后仍生成了面试邀请消息');
d.saveNotificationSettings(d.DEFAULT_NOTIFY);
console.log('NOTIFY OK: 面试邀请开关过滤 / 日程仍保留');

// 免打扰时段静默
d.saveNotificationSettings({ quiet: true, quietStart: '00:00', quietEnd: '23:59' });
d.addSystemMessage('免打扰测试', '这条消息应当静默');
const silentMsg = d.getMessages()[0];
assert(silentMsg.silent === true && silentMsg.unread === false, '免打扰时段消息未静默');
d.saveNotificationSettings(d.DEFAULT_NOTIFY);
console.log('NOTIFY OK: 免打扰静默 / 恢复默认');

// ---- 5) 职位编辑与上下架 ----
d.loginDemo('u_recruiter');
const newJobId = 'j_manage_test';
assert(d.addJob({
    id: newJobId, title: '待管理测试职位', company: '测试企业', salary: '20-30K',
    city: '深圳', desc: '测试职位描述', type: 'social', skill: '应用开发',
    tags: ['应用开发'], postedAt: '2026-12-02', views: 0, isMine: true
}), '新增职位失败');
assert(d.getJob(newJobId).status === 'online', '新职位默认状态不是上架');
assert(d.updateJob(newJobId, { title: '已编辑测试职位', salary: '30-50K' }), '编辑职位失败');
assert(d.getJob(newJobId).title === '已编辑测试职位', '职位名称未更新');
assert(d.getJob(newJobId).salary === '30-50K', '薪资未更新');
assert(d.setJobStatus(newJobId, 'offline'), '下架职位失败');
assert(!d.getVisibleJobs().some(j => j.id === newJobId), '下架职位仍出现在公开列表');
assert(d.getMyJobs().some(j => j.id === newJobId), '下架职位未保留在职位管理');
assert(!d.filterJobs({ keyword: '已编辑测试职位' }).some(j => j.id === newJobId), '搜索仍返回已下架职位');
d.loginDemo('u_seeker');
assert(d.setJobStatus(newJobId, 'online') === false, '非发布人竟能修改职位状态');
console.log('JOB OK: 新增 / 编辑 / 下架 / 公开列表移除 / 权限校验');

// 编辑职位页面
d.loginDemo('u_recruiter');
const editJobPage = loadPage('../pages/edit-job/edit-job.js');
editJobPage.onLoad({ id: newJobId });
assert(editJobPage.data.showForm === true, '编辑职位页未加载表单');
assert(editJobPage.data.form.title === '已编辑测试职位', '编辑页未回填职位名称');
assert(editJobPage.data.statusText === '已下架', '编辑页状态显示错误');
editJobPage.data.form.title = '页面编辑后的职位';
await editJobPage.handleSubmit();
assert(d.getJob(newJobId).title === '页面编辑后的职位', '编辑页保存未生效');
tap(editJobPage, 'toggleStatus', {});
assert(d.getJob(newJobId).status === 'online', '编辑页重新上架失败');
console.log('EDIT JOB PAGE OK: 回填 / 保存 / 状态切换');

// 下架职位不能投递
assert(d.setJobStatus(newJobId, 'offline'), '再次下架失败');
const detailPage = loadPage('../pages/job-detail/job-detail.js');
detailPage.onLoad({ id: newJobId });
assert(detailPage.data.offline === true, '职位详情未识别下架状态');
assert(detailPage.data.applyText === '职位已下架', '下架职位按钮文案不对');
const appsBefore = d.getApplications().length;
detailPage.apply();
assert(d.getApplications().length === appsBefore, '下架职位仍可投递');
console.log('DETAIL OK: 下架职位提示并禁止投递');

// ---- 6) 招聘者专属界面 ----
const indexRecruiter = loadPage('../pages/index/index.js');
indexRecruiter.onShow();
assert(indexRecruiter.data.isRecruiter === true, '招聘者首页未切换为工作台');
assert(indexRecruiter.data.recruiterStats.length === 4, '工作台统计项不对');
assert(indexRecruiter.data.quickActions === undefined, '工作台仍保留重复快捷宫格');
assert(indexRecruiter.data.todayStats === undefined && indexRecruiter.data.todoItems === undefined, '工作台统计/待办仍重复');
assert(indexRecruiter.data.manageEntries.length === 4, '工作台招聘管理卡片应为四项');
assert(indexRecruiter.data.manageEntries.some(e => e.title === '岗位管理') && indexRecruiter.data.manageEntries.some(e => e.title === '候选人管理'), '工作台缺少岗位/候选人管理入口');
tap(indexRecruiter, 'goManage', { key: 'candidates' });
assert(navigations.some(u => u === '/pages/skills/skills'), '候选人管理未跳候选人页');
tap(indexRecruiter, 'goManage', { key: 'jobs' });
assert(navigations.some(u => u === '/pages/jobs/jobs'), '岗位管理未跳职位页');
assert(indexRecruiter.data.jobItems.length === 0, '招聘者首页仍渲染求职者职位模块');
assert(Array.isArray(indexRecruiter.data.pendingApps), '待处理投递列表异常');

const jobsTab = loadPage('../pages/jobs/jobs.js');
jobsTab.onLoad({});
assert(jobsTab.data.isRecruiter === true, '职位管理 tab 未切换');
assert(jobsTab.data.showSkillRecommend === false, '招聘者职位页仍显示求职者推荐模块');
assert(jobsTab.data.myJobs.some(j => j.id === newJobId && j.statusText === '已下架'), '职位管理未显示下架职位');
tap(jobsTab, 'handleJobAction', { id: newJobId, action: 'toggle' });
assert(d.getJob(newJobId).status === 'online', '职位管理重新上架失败');

const skillsTab = loadPage('../pages/skills/skills.js');
skillsTab.onLoad();
assert(skillsTab.data.isRecruiter === true, '投递管理 tab 未切换');
assert(skillsTab.data.applications.length > 0, '投递管理列表为空');
const firstApp = skillsTab.data.applications[0];
assert(firstApp.showChat === true, '投递卡片缺少沟通入口');
tap(skillsTab, 'handleAppAction', { id: firstApp.id, action: 'chat' });
assert(navigations.some(u => u.indexOf('/pages/chat/chat?id=') === 0), '去沟通未跳转会话');
console.log('RECRUITER UI OK: 工作台 / 职位管理 / 投递管理 / 沟通入口');

// 「我发布的职位」已由职位管理页承接；「收到的投递」由候选人管理页承接
const jobsManage = loadPage('../pages/jobs/jobs.js');
jobsManage.onLoad({});
jobsManage.onShow();
assert(jobsManage.data.myJobs.some(j => j.statusText === '在招中' || j.statusText === '已下架'), '职位管理状态未展示');
assert(jobsManage.data.myJobs.some(j => j.exposureText !== undefined), '职位管理操作未预计算');
const candManage = loadPage('../pages/skills/skills.js');
candManage.onLoad();
candManage.onShow();
assert(candManage.data.applications.some(a => a.showChat === true), '候选人管理缺少沟通按钮');
console.log('DEDICATED PAGES OK: 职位管理 / 候选人管理 / channel 万能页已下线');

// 求职者不能进入发布职位表单
d.loginDemo('u_seeker');
const postSeeker = loadPage('../pages/post-job/post-job.js');
postSeeker.onLoad();
assert(postSeeker.data.roleBlocked === true, '求职者账号仍可打开发布职位表单');
await postSeeker.handleSubmit();
assert(!d.getJobs().some(j => j.title === ''), '求职者提交产生了异常职位');
d.loginDemo('u_recruiter');
const postRecruiter = loadPage('../pages/post-job/post-job.js');
postRecruiter.onLoad();
assert(postRecruiter.data.roleBlocked === false, '招聘者无法打开发布职位表单');
console.log('ROLE GUARD OK: 发布职位仅招聘者可用');

// ---- 7) 「我的」按身份分流 ----
const profileRecruiter = loadPage('../pages/profile/profile.js');
profileRecruiter.onShow();
assert(profileRecruiter.data.title === '我的', '招聘者我的页标题应统一为我的');
assert(profileRecruiter.data.showSkillStrip === false, '招聘者仍显示技能方向条');
const recruiterMenuTexts = profileRecruiter.data.menuGroups.map(g => g.items.map(i => i.text).join('|')).join('|');
assert(recruiterMenuTexts.indexOf('发布新职位') < 0, '招聘者我的页仍保留发布职位入口');
assert(recruiterMenuTexts.indexOf('职位管理') < 0, '招聘者我的页仍保留职位管理入口');
assert(recruiterMenuTexts.indexOf('候选人 / 简历管理') < 0, '招聘者我的页仍保留候选人管理入口');
assert(recruiterMenuTexts.indexOf('我的技能方向') < 0, '招聘者仍显示求职者技能入口');
assert(recruiterMenuTexts.indexOf('消息通知管理') >= 0, '招聘者缺少消息通知管理入口');
assert(profileRecruiter.data.stats === undefined, '招聘者我的页不应再有统计模块');

d.loginDemo('u_seeker');
const profileSeeker = loadPage('../pages/profile/profile.js');
profileSeeker.onShow();
assert(profileSeeker.data.title === '我的' && profileSeeker.data.showSkillStrip === true, '求职者我的页异常');
const seekerMenus = profileSeeker.data.menuGroups.reduce((all, g) => all.concat(g.items), []);
const skillMenu = seekerMenus.filter(i => i.text === '我的技能方向')[0];
const notifyMenu = seekerMenus.filter(i => i.text === '消息通知管理')[0];
const interviewMenu = seekerMenus.filter(i => i.key === 'interviews')[0];
assert(!skillMenu, '我的页列表仍有重复的我的技能方向入口');
assert(profileSeeker.data.showSkillStrip === true, '我的技能方向绿色卡片应保留');
assert(interviewMenu && interviewMenu.path === '/pages/interviews/interviews', '我的面试未接入面试日程页');
assert(notifyMenu && notifyMenu.path === '/pages/notification-settings/notification-settings', '消息通知未改为设置页');
assert(!seekerMenus.some(i => i.text === '消息通知' && i.tab === true), '仍存在直接跳消息页的重复入口');
console.log('PROFILE OK: 双身份布局 / 新设置入口 / 删除重复跳转');

// ---- 8) 自绘底部导航：招聘者彻底去掉找职位/技能选岗 ----
d.loginDemo('u_seeker');
const seekerTabs = tabbar.getTabs('jobs');
assert(seekerTabs.length === 4, '求职者应有四个导航项');
assert(seekerTabs.some(t => t.text === '找职位') && !seekerTabs.some(t => t.text === '技能选岗'), '求职者导航应保留找职位并移除技能选岗');
assert(seekerTabs.filter(t => t.textClass === 'on').length === 1, '求职者导航应只有一个高亮');
d.loginDemo('u_recruiter');
const recruiterTabs = tabbar.getTabs('home');
assert(recruiterTabs.length === 4, '招聘者应只有四个导航项');
const recruiterTexts = recruiterTabs.map(t => t.text).join(',');
assert(recruiterTexts === '工作台,职位,消息,我的', '招聘者导航应为 工作台/职位/消息/我的，实际：' + recruiterTexts);
assert(recruiterTexts.indexOf('找职位') < 0 && recruiterTexts.indexOf('技能选岗') < 0, '招聘者仍显示找职位/技能选岗');
assert(tabbar.sync() === true, 'sync 应兼容旧调用');
console.log('TABBAR OK: 招聘者四页 / 已删除找职位与技能选岗');

// ---- 9) 新页面 WXML 不使用复杂表达式 ----
const newWxml = [
    'pages/my-skills/my-skills.wxml',
    'pages/notification-settings/notification-settings.wxml',
    'pages/edit-job/edit-job.wxml',
    'pages/jobs/jobs.wxml',
    'pages/skills/skills.wxml',
    'pages/index/index.wxml',
    'pages/profile/profile.wxml'
];
for (let i = 0; i < newWxml.length; i += 1) {
    const text = fs.readFileSync(path.join(__dirname, '..', newWxml[i]), 'utf8');
    assert(!/\{\{[^}]*\?[^}]*\}\}/.test(text), newWxml[i] + ' 存在三元表达式');
    assert(!/\{\{[^}]*\b(length|indexOf|join|map|filter)\s*\(/.test(text), newWxml[i] + ' 存在函数调用表达式');
}
console.log('WXML OK: 新页面均使用 JS 预计算字段');

console.log('\nALL ROLE / SETTINGS CHECKS PASSED');
}
main().catch(function (e) { console.error("FAIL:", e.message); process.exit(1); });
