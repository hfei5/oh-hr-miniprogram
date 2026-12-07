// 验证：AI 本地问答灵活应对各类问题 + 招聘者隐私设置真实可调
const fs = require('fs');
const path = require('path');
const store = {};

global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {}, navigateTo: () => {}, reLaunch: () => {},
    setNavigationBarTitle: () => {},
    getAccountInfoSync: () => ({ miniProgram: { appId: 'wx8e384c273c1469c6', envVersion: 'develop' } })
};
global.getApp = () => ({});
global.getCurrentPages = () => [];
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

// ---- 1) AI 本地问答：按城市/校招/技能给具体岗位，不再固定兜底 ----
d.loginDemo('u_seeker');
const ai = require('../utils/ai.js');
const ctx = { jobs: d.getVisibleJobs(), companies: d.getCompanies() };
const resume = d.getResume();

const shenzhen = ai.localAnswer('深圳有哪些系统框架的岗位', resume, ctx);
assert(shenzhen.indexOf('深开鸿') >= 0 && shenzhen.indexOf('深圳') >= 0, '城市+方向问答未给具体岗位');
assert(shenzhen.indexOf('暂时没有完全符合') < 0, '有匹配岗位却返回无结果');

const campus = ai.localAnswer('找个鸿蒙方向的校招', resume, ctx);
assert(campus.indexOf('校园招聘') >= 0 || campus.indexOf('实习生') >= 0, '校招问答未识别岗位类型');

const salary = ai.localAnswer('薪资一般多少', resume, ctx);
assert(/\d+K|\d+\/\天/.test(salary), '薪资问答未给具体区间');

const company = ai.localAnswer('有哪些公司', resume, ctx);
assert(company.indexOf('深开鸿') >= 0, '公司问答未列真实企业');

const fallback = ai.localAnswer('一个完全没见过的奇怪问题', resume, ctx);
assert(fallback.indexOf('只能用本地规则回答') < 0, '兜底仍在说固定话术');
assert(fallback.indexOf('实习') >= 0 && fallback.length > 40, '兜底未给有用引导');

// 无匹配时给出放宽建议
const none = ai.localAnswer('找一个不存在的火星岗位', resume, ctx);
assert(none.indexOf('放宽') >= 0 || none.indexOf('筛选') >= 0, '无结果时未引导放宽条件');
console.log('AI FLEXIBLE OK: 城市/校招/薪资/公司/兜底均能灵活应对');

// ---- 2) 招聘者隐私设置：三项可调 + 主动沟通拦截真实生效 ----
d.logout();
d.loginDemo('u_recruiter');
const privacy = loadPage('../pages/privacy-settings/privacy-settings.js');
privacy.onShow();
assert(privacy.data.isRecruiter === true, '招聘者身份判定错误');
assert(privacy.data.items.length === 3, '招聘者应有3项隐私设置');
assert(privacy.data.summaryTitle === '招聘信息可见范围', '招聘者隐私标题错误');
const keys = privacy.data.items.map(i => i.key).join(',');
assert(keys.indexOf('recruiterAllowChat') >= 0 && keys.indexOf('recruiterContactVisible') >= 0
    && keys.indexOf('recruiterCompanyVisible') >= 0, '招聘者隐私项不全');

assert(d.canRecruiterBeChatted('u_recruiter') === true, '默认应允许求职者主动沟通');
privacy.toggle({ currentTarget: { dataset: { key: 'recruiterAllowChat' } } });
assert(d.canRecruiterBeChatted('u_recruiter') === false, '关闭允许主动沟通未落库');
assert(privacy.data.onCountText === '2 / 3 项已开启', '招聘者开关计数未更新');

privacy.toggle({ currentTarget: { dataset: { key: 'recruiterContactVisible' } } });
assert(d.isRecruiterContactVisible('u_recruiter') === false, '联系方式可见开关未落库');
privacy.resetAll();
assert(d.canRecruiterBeChatted('u_recruiter') === true
    && d.isRecruiterContactVisible('u_recruiter') === true
    && d.isRecruiterCompanyVisible('u_recruiter') === true, '招聘者恢复默认失败');
console.log('RECRUITER PRIVACY OK: 3项可调 / 落库 / 计数 / 恢复默认');

// ---- 3) 招聘者我的页已移除候选人入口，工作台仍保留 ----
const profileJs = read('pages/profile/profile.js');
const profileMenu = profileJs.slice(profileJs.indexOf('recruiter:'), profileJs.indexOf('Page({'));
assert(profileMenu.indexOf('favorite-candidates') < 0, '招聘者我的页仍有收藏候选人入口');
assert(read('pages/skills/skills.js').indexOf('goFavoriteCandidates') >= 0, '工作台收藏候选人入口丢失');
console.log('PROFILE OK: 候选人入口已收拢到工作台');

// ---- 4) WXML 兼容：隐私页无三元/函数调用 ----
const pw = read('pages/privacy-settings/privacy-settings.wxml');
assert(!/\{\{[^}]*\?[^}]*:/.test(pw), '隐私页出现三元表达式');
assert(!/\{\{[^}]*\(/.test(pw), '隐私页出现函数调用');
console.log('WXML OK: 隐私页无三元/函数调用');

console.log('\nALL AI-FLEX & RECRUITER-PRIVACY CHECKS PASSED');
