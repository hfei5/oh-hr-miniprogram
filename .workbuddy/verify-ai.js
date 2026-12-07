// 验证：本地智能引擎（简历诊断 / 人岗匹配 / 岗位排序）+ 各端入口与展示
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
    navigateBack: () => { navigations.push('BACK'); },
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
const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const d = require('../utils/data.js');
const ai = require('../utils/ai.js');
d.ensureSeed();

// ---- 1) 引擎：关键词抽取与匹配度 ----
const keywords = ai.extractKeywords('熟悉 OpenHarmony、ArkTS 与 C++，了解分布式软总线');
['OpenHarmony', 'ArkTS', 'C++', '分布式', '软总线'].forEach(k => {
    assert(keywords.indexOf(k) >= 0, '关键词未抽取：' + k);
});
const strongResume = {
    name: '测试者',
    intent: 'OpenHarmony 系统框架工程师',
    city: '深圳',
    phone: '13800000001',
    email: 'a@example.com',
    intro: '熟悉 OpenHarmony 系统框架与 ArkTS，参与多设备协同开发',
    skills: ['OpenHarmony', 'ArkTS', '系统框架', 'C++'],
    education: [{ school: '某大学', major: '计算机', degree: '本科', period: '2018-2022' }],
    works: [{ company: '某公司', role: '系统工程师', period: '2022-2026', desc: '负责 OpenHarmony 应用框架开发' }],
    projects: [{ name: '设备互联', role: '核心开发', period: '2025', desc: '完成分布式软总线适配' }]
};
const job = d.getJob('j001');
assert(!!job, '种子职位 j001 不存在');
const strongMatch = ai.matchResumeToJob(strongResume, job);
const emptyMatch = ai.matchResumeToJob({}, job);
assert(strongMatch.score >= 80, '高匹配简历得分过低：' + strongMatch.score);
assert(strongMatch.score > emptyMatch.score, '完整简历应比空简历匹配度高');
assert(strongMatch.score >= 0 && strongMatch.score <= 100 && emptyMatch.score >= 0, '匹配度超出 0-100 范围');
assert(strongMatch.levelText.length > 0 && strongMatch.levelClass.indexOf('match-') === 0, '匹配等级未预计算');
assert(strongMatch.reasons.length > 0, '匹配理由为空');
assert(emptyMatch.gaps.length > 0, '空简历未给出短板提示');
console.log('AI ENGINE OK: 关键词抽取 + 匹配度评分 + 等级与解释');

// ---- 2) 引擎：诊断、一键优化与排序 ----
const report = ai.analyzeResume({}, d.getSkills());
assert(report.checks.length === 8, '诊断检查项应为 8 项');
assert(report.issueCount === 8 && report.percent === 0, '空简历诊断异常');
assert(report.suggestions.length > 0 && report.suggestedSkills.length > 0, '未生成智能建议');
const goodReport = ai.analyzeResume(strongResume, d.getSkills());
assert(goodReport.percent > report.percent && goodReport.issueCount < report.issueCount, '完整简历诊断未改善');
const optimized = ai.applyOptimizations({ name: '原姓名', phone: '13900000000', intent: '应用开发', city: '深圳', skills: [] }, report.suggestedSkills);
assert(optimized.resume.name === '原姓名' && optimized.resume.phone === '13900000000', '一键优化改动了敏感字段');
assert(optimized.resume.skills.length > 0 && optimized.resume.intro.length >= 30, '一键优化未补充技能与自评');
assert(optimized.applied.length >= 2, '一键优化未返回执行摘要');
const ranked = ai.rankJobs(d.getVisibleJobs(), strongResume);
assert(ranked.length === d.getVisibleJobs().length, '排序后职位数量变化');
for (let i = 1; i < ranked.length; i += 1) {
    assert(ranked[i - 1].score >= ranked[i].score, '岗位未按匹配度降序');
}
assert(ranked[0].scoreText.indexOf('%') > 0 && ranked[0].reasonText.length > 0, '岗位匹配卡片字段未预计算');
console.log('AI ENGINE OK: 诊断建议 + 一键优化 + 岗位降序');

// ---- 3) 发简历入口：顶部可见 + 底部工具条共存 ----
const chatWxml = read('pages/chat/chat.wxml');
assert(chatWxml.indexOf('class="peer-resume"') >= 0, '聊天页顶部缺少发简历入口');
assert(chatWxml.indexOf('class="seeker-tools"') >= 0, '聊天页底部工具条被移除');
assert(chatWxml.indexOf('bindtap="sendResume"') >= 0, '发简历按钮未绑定事件');
assert(chatWxml.indexOf('?') < 0, '聊天页 WXML 不应含三元表达式');
const chatCss = read('pages/chat/chat.wxss');
assert(/\.peer-resume\s*\{/.test(chatCss), '顶部发简历按钮缺少样式');

// ---- 4) 页面注册与入口 ----
const appJsonForPages = JSON.parse(read('app.json'));
const pages = appJsonForPages.pages.slice();
(appJsonForPages.subPackages || []).forEach(function (s) {
    (s.pages || []).forEach(function (p) { pages.push(s.root + '/' + p); });
});
['pages/ai-resume/ai-resume', 'pages/job-match/job-match'].forEach(p => {
    assert(pages.indexOf(p) >= 0, '页面未注册：' + p);
});
assert(read('pages/resume/resume.wxml').indexOf('bindtap="goAiOptimize"') >= 0, '简历页缺少智能优化入口');
assert(read('pages/resume/resume.js').indexOf('/pages/ai-resume/ai-resume') >= 0, '简历页未接入优化页');
assert(read('pages/jobs/jobs.wxml').indexOf('bindtap="goJobMatch"') >= 0, '找职位页缺少智能匹配入口');
assert(read('pages/jobs/jobs.js').indexOf('/pages/job-match/job-match') >= 0, '找职位页未接入匹配页');
['pages/ai-resume/ai-resume.wxml', 'pages/job-match/job-match.wxml'].forEach(p => {
    assert(read(p).indexOf('global-toast-mask') >= 0, '新页面缺少全局轻提示结构：' + p);
    assert(read(p).indexOf('?') < 0, '新页面 WXML 不应含三元表达式：' + p);
});
console.log('ENTRY OK: 页面注册 + 简历/找职位入口 + 全局提示结构');

// ---- 5) 页面运行：诊断页与匹配页 ----
d.loginDemo('u_seeker');
d.saveResume(strongResume);
const aiResumePage = loadPage('../pages/ai-resume/ai-resume.js');
aiResumePage.onShow();
assert(aiResumePage.data.showReport === true, '诊断页未加载报告');
assert(parseInt(aiResumePage.data.percent, 10) > 0, '诊断页得分为 0');
assert(aiResumePage.data.checks.length === 8, '诊断页检查清单异常');
const before = d.getResume().skills.length;
aiResumePage.optimize();
const after = d.getResume().skills.length;
assert(after >= before, '一键优化后技能不应减少');

// AI 深度诊断结果一键保存：技能 + 自评写入，敏感字段不变
d.saveResume({ name: '原姓名', phone: '13900000000', intent: '应用开发', city: '深圳', skills: [] });
aiResumePage.setData({
    aiSkills: ['OpenHarmony', 'AI新增技能甲', 'AI新增技能乙'],
    aiIntro: '这是一段由 AI 生成的可直接使用的自我评价草稿，用于验证保存逻辑是否正确写入简历。'
});
aiResumePage.saveAiResult();
const savedResume = d.getResume();
assert(savedResume.skills.indexOf('AI新增技能甲') >= 0, '保存 AI 优化未写入建议技能');
assert(savedResume.skills.indexOf('AI新增技能乙') >= 0, '保存 AI 优化未写入全部建议技能');
assert(savedResume.intro === aiResumePage.data.aiIntro, '保存 AI 优化未写入自评草稿');
assert(savedResume.name === '原姓名' && savedResume.phone === '13900000000', '保存 AI 优化改动了敏感字段');
const skillsAfterSave = savedResume.skills.length;
aiResumePage.saveAiResult();
assert(d.getResume().skills.length === skillsAfterSave, '重复保存不应重复追加技能');
const aiWxml = read('pages/ai-resume/ai-resume.wxml');
assert(aiWxml.indexOf('bindtap="saveAiResult"') >= 0, 'AI 深度诊断卡片缺少保存按钮');
console.log('AI SAVE OK: AI 优化结果一键保存 + 敏感字段保护 + 去重');

const matchPage = loadPage('../pages/job-match/job-match.js');
matchPage.onShow();
assert(matchPage.data.showList === true && matchPage.data.isSeeker === true, '匹配页未加载');
assert(matchPage.data.items.length > 0, '匹配页职位列表为空');
assert(matchPage.data.items[0].score >= matchPage.data.items[matchPage.data.items.length - 1].score, '匹配页未降序');
matchPage.openJob({ currentTarget: { dataset: { id: matchPage.data.items[0].id } } });
assert(navigations.some(u => u.indexOf('/pages/job-detail/job-detail?id=') >= 0), '匹配页未跳转职位详情');
console.log('PAGES OK: 诊断页 + 匹配页可运行且交互完整');

// ---- 6) 招聘者端：投递列表与候选人简历展示匹配度 ----
d.loginDemo('u_recruiter');
const pending = loadPage('../pages/pending-applications/pending-applications.js');
pending.onShow();
assert(pending.data.applications.length > 0, '招聘者没有投递数据');
const withMatch = pending.data.applications.filter(a => a.showMatch);
assert(withMatch.length > 0, '投递列表未计算匹配度');
assert(withMatch[0].matchScoreText.indexOf('%') > 0 && withMatch[0].matchLevelText.length > 0, '投递列表匹配度字段异常');
const pendingWxml = read('pages/pending-applications/pending-applications.wxml');
assert(pendingWxml.indexOf('人岗匹配度') >= 0 && pendingWxml.indexOf('{{item.matchScoreText}}') >= 0, '投递列表未展示匹配度');

const received = d.getReceivedApplications();
const candidate = loadPage('../pages/candidate-resume/candidate-resume.js');
candidate.onLoad({ id: received[0].id });
assert(candidate.data.showMatch === true, '候选人简历未计算匹配度');
assert(candidate.data.matchScoreText.indexOf('%') > 0, '候选人简历匹配度字段异常');
assert(read('pages/candidate-resume/candidate-resume.wxml').indexOf('{{matchScoreText}}') >= 0, '候选人简历未展示匹配度');
console.log('RECRUITER OK: 投递列表与简历页均展示人岗匹配度');

console.log('ALL PASS: 本地智能引擎、两端入口与匹配度展示完成');
