// 验证：技能方向推荐模块已从首页迁到找职位页
const fs = require('fs');
const path = require('path');
const store = {};

global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: opt => { navigations.push(typeof opt === 'string' ? opt : opt.url); },
    reLaunch: () => {},
    setNavigationBarTitle: () => {},
    getAccountInfoSync: () => ({ miniProgram: { appId: 'wx8e384c273c1469c6', envVersion: 'develop' } })
};
global.getApp = () => ({});
const navigations = [];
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
function read(rel) { return fs.readFileSync(path.join(__dirname, rel), 'utf8'); }
function assert(cond, msg) { if (!cond) throw new Error('ASSERT FAILED: ' + msg); }

const d = require('../utils/data.js');
d.ensureSeed();

// ---- 1) 首页彻底移除推荐模块 ----
const indexJs = read('../pages/index/index.js');
const indexWxml = read('../pages/index/index.wxml');
const indexWxss = read('../pages/index/index.wxss');
['showSkillRecommend', 'recommendItems', 'skillText', 'goRecommendJob', 'goMySkills'].forEach(token => {
    assert(indexJs.indexOf(token) < 0, '首页 JS 仍残留 ' + token);
    assert(indexWxml.indexOf(token) < 0, '首页 WXML 仍残留 ' + token);
});
assert(indexWxml.indexOf('skill-recommend') < 0 && indexWxss.indexOf('.sr-row') < 0, '首页仍残留推荐卡片样式');
console.log('INDEX CLEAN OK: 首页推荐模块 JS/WXML/WXSS 全部移除');

// ---- 2) 找职位页接入推荐模块 ----
const jobsJs = read('../pages/jobs/jobs.js');
const jobsWxml = read('../pages/jobs/jobs.wxml');
const jobsWxss = read('../pages/jobs/jobs.wxss');
assert(jobsWxml.indexOf('按你的技能方向推荐') >= 0 && jobsWxml.indexOf('skill-recommend') >= 0, '找职位页缺少推荐卡片');
assert(jobsWxml.indexOf('goRecommendJob') >= 0 && jobsWxml.indexOf('goMySkills') >= 0, '推荐卡片缺少跳转绑定');
assert(jobsWxss.indexOf('.skill-recommend') >= 0 && jobsWxss.indexOf('.sr-salary') >= 0, '找职位页缺少推荐样式');
assert(!/\{\{[^}]*\?[^}]*:/.test(jobsWxml), '找职位页 WXML 出现三元表达式');
console.log('JOBS WXML OK: 推荐卡片/入口/样式齐全，无三元');

// ---- 3) 求职者推荐真实展示，受开关控制 ----
d.logout();
d.loginDemo('u_seeker');
const jobs = loadPage('../pages/jobs/jobs.js');
jobs.onLoad({});
jobs.onShow();
assert(jobs.data.showSkillRecommend === true, '求职者找职位页未显示技能推荐');
assert(jobs.data.recommendItems.length > 0, '推荐职位列表为空');
assert(jobs.data.skillText.indexOf('·') >= 0 || jobs.data.skillText !== '未选择技能方向', '技能方向文案未生成');
assert(jobs.data.recommendItems[0].matchText.indexOf('匹配') >= 0, '推荐匹配文案缺失');

d.saveNotificationSettings({ recommend: false });
jobs.refresh();
assert(jobs.data.showSkillRecommend === false, '关闭职位推荐开关后仍显示');
d.saveNotificationSettings({ recommend: true });
jobs.refresh();
assert(jobs.data.showSkillRecommend === true, '开启职位推荐开关后未恢复');

// 跳转入口
navigations.length = 0;
jobs.goRecommendJob({ currentTarget: { dataset: { id: jobs.data.recommendItems[0].id } } });
assert(navigations.some(u => u.indexOf('/pages/job-detail/job-detail?id=') >= 0), '推荐职位未跳详情页');
navigations.length = 0;
jobs.goMySkills();
assert(navigations.some(u => u === '/pages/my-skills/my-skills'), '管理方向未跳技能设置页');
console.log('SEEKER OK: 推荐展示 / 开关联动 / 职位详情与技能管理跳转');

// ---- 4) 招聘者不显示推荐 ----
d.logout();
d.loginDemo('u_recruiter');
const recruiter = loadPage('../pages/jobs/jobs.js');
recruiter.onLoad({});
recruiter.onShow();
assert(recruiter.data.isRecruiter === true && recruiter.data.showSkillRecommend === false, '招聘者职位页显示了求职者推荐');
console.log('RECRUITER OK: 职位管理页无推荐模块');

// ---- 5) 通知设置文案同步 ----
const notifyJs = read('../pages/notification-settings/notification-settings.js');
assert(notifyJs.indexOf('在找职位页展示按我的技能方向推荐的职位') >= 0, '通知设置文案仍写首页');
console.log('NOTIFY TEXT OK: 推荐开关说明指向找职位页');

console.log('\nALL RECOMMEND MIGRATION CHECKS PASSED');
