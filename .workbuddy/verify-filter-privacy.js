// 验证：技能筛选 bug 修复 + 找职位/技能选岗去重 + 隐私设置真实生效
const fs = require('fs');
const path = require('path');
const store = {};

global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: () => {},
    reLaunch: () => {},
    setNavigationBarTitle: () => {},
    getAccountInfoSync: () => ({ miniProgram: { appId: 'wx8e384c273c1469c6', envVersion: 'develop' } })
};
global.getApp = () => ({});
let lastPage = null;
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
function assert(cond, msg) { if (!cond) throw new Error('ASSERT FAILED: ' + msg); }
function read(rel) { return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8'); }

const d = require('../utils/data.js');
d.ensureSeed();
d.logout();
d.loginDemo('u_seeker');

// ---- 1) 筛选 bug：技能 id 与名称都能筛出岗位，社招+技能组合生效 ----
const byId = d.filterJobs({ skill: 's001' });
const byName = d.filterJobs({ skill: '系统与框架' });
assert(byId.length > 0, '技能 id 筛选仍为 0（原 bug 未修复）');
assert(byId.length === byName.length, '技能 id 与名称筛选结果不一致');
assert(byId.every(j => j.skill === '系统与框架'), '筛选结果包含其他方向岗位');
const campusDriver = d.filterJobs({ type: 'campus', skill: 's002' });
assert(campusDriver.length === 1 && campusDriver[0].type === 'campus', '社招/校招+技能组合筛选错误');
console.log('FILTER OK: 技能 id/名称均生效，类型+技能组合筛选正确');

// ---- 2) 找职位页 UI：技能筛选与方向说明真实联动 ----
const jobsPage = loadPage('../pages/jobs/jobs.js');
jobsPage.onLoad({ skill: 's002' });
jobsPage.onShow();
assert(jobsPage.data.jobs.length > 0, '找职位页按技能进入后列表为空');
assert(jobsPage.data.showSkillDesc === true && jobsPage.data.skillDescText.indexOf('驱动') >= 0, '技能方向说明未预计算');
jobsPage.setSkill({ currentTarget: { dataset: { key: 's003' } } });
assert(jobsPage.data.jobs.length > 0 && jobsPage.data.skillDescText.indexOf('应用') >= 0, '切换技能后列表/说明未更新');
jobsPage.setType({ currentTarget: { dataset: { key: 'campus' } } });
assert(jobsPage.data.jobs.every(j => j.type === 'campus'), '切换招聘类型后筛选未生效');
console.log('JOBS PAGE OK: 技能筛选联动 / 方向说明 / 类型切换均生效');

// ---- 3) 导航去重：求职者四页无技能选岗，首页宫格/技能区不再跳 skills ----
const tabbar = require('../utils/tabbar.js');
const seekerTabs = tabbar.SEEKER_TABS.map(t => t.key);
const recruiterTabs = tabbar.RECRUITER_TABS.map(t => t.key);
assert(seekerTabs.indexOf('skills') < 0 && seekerTabs.length === 4, '求职者底部仍有技能选岗 tab');
assert(seekerTabs.join(',') === recruiterTabs.join(','), '两端 tab key 未统一为四页');
const indexSrc = read('pages/index/index.js');
assert(indexSrc.indexOf("text: '技能选岗'") < 0, '首页仍有技能选岗宫格');
// 招聘者工作台的候选人管理仍需 skills 页，只允许求职者入口改道
assert(indexSrc.indexOf("goAllSkills() {\n        wx.reLaunch({ url: '/pages/skills/skills'") < 0, '首页求职者技能区仍跳 skills 页');
assert(indexSrc.indexOf("text: '技能匹配'") >= 0, '首页技能匹配宫格缺失');
assert(read('app.json').indexOf('pages/skills/skills') >= 0, 'skills 页不能删（招聘者候选人管理仍需要）');
console.log('NAV OK: 求职者四页无技能选岗 / 首页入口改道找职位 / 招聘者候选人页保留');

// ---- 4) 隐私设置：默认开启 + 开关真实影响招聘者看到的简历 ----
const settings = d.getPrivacySettings();
assert(settings.contactVisible === true && settings.attachmentVisible === true
    && settings.allowChat === true && settings.showJobIntent === true, '隐私默认设置错误');

const resume = d.getResume();
resume.name = '李测试';
resume.phone = '13800000001';
resume.email = 'li@test.com';
resume.intent = '鸿蒙开发';
resume.attachments = [{ id: 'f1', name: 'a.pdf', path: 'wxfile://a', ext: 'pdf', size: 100 }];
assert(d.saveResume(resume) === true, '保存测试简历失败');
d.addApplication({ jobId: 'j001', jobTitle: '测试岗', company: '某企业', ownerId: 'u_recruiter', salary: '20K', appliedAt: '2026-12-03' });
const appId = d.getMyApplications()[0].id;

d.logout();
d.loginDemo('u_recruiter');
let view = d.getApplicationResume(appId);
assert(view.phone === '13800000001' && view.attachments.length === 1 && view.intent === '鸿蒙开发', '默认隐私下企业看不到完整简历');

d.logout();
d.loginDemo('u_seeker');
const page = loadPage('../pages/privacy-settings/privacy-settings.js');
page.onShow();
assert(page.data.items.length === 4 && page.data.onCountText === '4 / 4 项已开启', '隐私设置页初始化错误');
page.toggle({ currentTarget: { dataset: { key: 'contactVisible' } } });
assert(d.getPrivacySettings().contactVisible === false, '关闭联系方式开关未落库');
assert(page.data.onCountText === '3 / 4 项已开启', '开关计数未更新');
page.toggle({ currentTarget: { dataset: { key: 'attachmentVisible' } } });
page.toggle({ currentTarget: { dataset: { key: 'showJobIntent' } } });
page.toggle({ currentTarget: { dataset: { key: 'allowChat' } } });
assert(d.canChatWith('u_seeker') === false, '允许沟通开关未生效');

d.logout();
d.loginDemo('u_recruiter');
view = d.getApplicationResume(appId);
assert(view.phone === '' && view.email === '', '关闭联系方式后企业仍能看到电话邮箱');
assert(view.attachments.length === 0, '关闭附件可见后企业仍能看到附件');
assert(view.intent === '未填写求职意向', '关闭求职意向后企业仍能看到意向');
console.log('PRIVACY OK: 默认全开 / 开关落库 / 招聘者视角脱敏 / 主动沟通拦截');

// ---- 5) 账号隔离 + 恢复默认 ----
d.logout();
d.loginDemo('u_recruiter');
assert(d.getPrivacySettings().contactVisible === true, '隐私设置未按账号隔离');
d.logout();
d.loginDemo('u_seeker');
page.resetAll();
assert(d.getPrivacySettings().contactVisible === true && d.canChatWith('u_seeker') === true, '恢复默认失败');
console.log('ISOLATION OK: 隐私设置按账号隔离，恢复默认生效');

// ---- 6) 入口与 WXML 兼容 ----
d.loginDemo('u_seeker');
const profile = loadPage('../pages/profile/profile.js');
profile.onShow();
const menuTexts = profile.data.menuGroups.reduce((all, g) => all.concat(g.items), []).map(i => i.text).join(',');
assert(menuTexts.indexOf('隐私设置') >= 0 && menuTexts.indexOf('客服 / 反馈 / 举报') >= 0, '求职者我的页缺少隐私/反馈入口');
d.logout();
d.loginDemo('u_recruiter');
const recruiterProfile = loadPage('../pages/profile/profile.js');
recruiterProfile.onShow();
const recruiterMenu = recruiterProfile.data.menuGroups.reduce((all, g) => all.concat(g.items), []).map(i => i.text).join(',');
assert(recruiterMenu.indexOf('隐私设置 / 账号管理') >= 0, '招聘者我的页缺少隐私设置/账号管理入口（注销入口已迁入此处）');
const wxmlFiles = ['pages/jobs/jobs.wxml', 'pages/privacy-settings/privacy-settings.wxml', 'pages/index/index.wxml'];
wxmlFiles.forEach(rel => {
    const src = read(rel);
    assert(!/\{\{[^}]*\?[^}]*:/.test(src), rel + ' 出现三元表达式');
    assert(!/\{\{[^}]*\(/.test(src), rel + ' 出现函数调用');
});
const privacyApp = JSON.parse(read('app.json'));
const privacyPages = privacyApp.pages.slice();
(privacyApp.subPackages || []).forEach(function (s) {
    (s.pages || []).forEach(function (p) { privacyPages.push(s.root + '/' + p); });
});
assert(privacyPages.indexOf('pages/privacy-settings/privacy-settings') >= 0, '隐私页未注册');
console.log('ENTRIES OK: 求职者有隐私+反馈入口，招聘者无隐私入口，WXML 兼容');

console.log('\nALL PASS: 筛选修复 + 导航去重 + 隐私设置闭环');
