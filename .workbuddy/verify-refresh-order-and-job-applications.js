// 验证：① 刷新职位不再改变岗位顺序；② 职位管理「查看投递」按该岗位过滤投递人
const fs = require('fs');
const assert = require('assert');
const store = {};
const nav = [];
let titles = [];

global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: o => { nav.push(o.url); },
    redirectTo: o => { nav.push(o.url); },
    reLaunch: o => { nav.push(o.url); },
    navigateBack: () => {},
    setNavigationBarTitle: o => { titles.push(o.title); },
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
    page.setData = function (patch, cb) { Object.assign(page.data, patch); if (typeof cb === 'function') cb.call(page); };
    return page;
}

const d = require('../utils/data.js');
d.ensureSeed();
assert(d.loginDemo('u_recruiter'), '招聘者演示账号登录失败');

// ---- 1) 刷新职位保持原有顺序 ----
const before = d.getMyJobs().map(j => j.id);
assert(before.length >= 2, '演示招聘者账号至少需要两个职位来验证顺序');
const targetId = before[1]; // 取第二个，刷新后不应跳到第一个
const targetBefore = d.getJob(targetId);
const exposureBefore = targetBefore.exposure || targetBefore.views || 0;
const result = d.refreshJob(targetId);
assert(result.ok === true, '刷新职位失败');
const after = d.getMyJobs().map(j => j.id);
assert(JSON.stringify(after) === JSON.stringify(before), '刷新职位后岗位顺序发生变化');
const targetAfter = d.getJob(targetId);
assert(targetAfter.exposure === exposureBefore + 20, '刷新职位后曝光未更新');
assert(!!targetAfter.refreshedAt, '刷新职位未记录刷新时间');
console.log('REFRESH ORDER OK: 刷新只更新曝光/时间，岗位顺序不变');

// ---- 2) 职位管理「查看投递」带 jobId 跳转 ----
nav.length = 0;
const jobsPage = loadPage('../pages/jobs/jobs.js');
jobsPage.handleJobAction({ currentTarget: { dataset: { id: targetId, action: 'applications' } } });
assert(nav.some(u => u === '/pages/pending-applications/pending-applications?jobId=' + targetId), '查看投递未带当前岗位 jobId 跳转');
console.log('JOB LINK OK: 查看投递带当前岗位 jobId 进入投递页');

// ---- 3) 投递页按岗位锁定，只展示该岗位投递人 ----
const allReceived = d.getReceivedApplications();
assert(allReceived.length >= 2, '演示数据至少需要两份投递');
const appOfTarget = allReceived.filter(a => a.jobId === targetId);
const otherApps = allReceived.filter(a => a.jobId !== targetId);
assert(appOfTarget.length >= 1 && otherApps.length >= 1, '需要目标岗位和其他岗位各有投递才能验证过滤');

const pend = loadPage('../pages/pending-applications/pending-applications.js');
pend.onLoad({ jobId: targetId });
pend.onShow();
assert(pend.data.lockedJobId === targetId, '投递页未锁定目标岗位');
assert(pend.data.pageTitle === '岗位投递', '投递页标题未切换为岗位投递');
assert(pend.data.jobFilter === targetId, '投递页筛选未定位到目标岗位');
assert(pend.data.applications.length === appOfTarget.length, '投递页未按目标岗位过滤，实际 ' + pend.data.applications.length);
assert(pend.data.applications.every(a => a.jobTitle === appOfTarget[0].jobTitle), '投递页出现其他岗位的投递人');
assert(titles.some(t => t === '岗位投递'), '导航栏标题未更新为岗位投递');
console.log('JOB FILTER OK: 只看目标岗位的投递人，其他岗位投递已过滤');

// 锁定状态下切换职位筛选无效
pend.setJobFilter({ currentTarget: { dataset: { id: otherApps[0].jobId } } });
assert(pend.data.jobFilter === targetId, '锁定状态下职位筛选被改写了');
assert(pend.data.applications.length === appOfTarget.length, '锁定状态下出现其他岗位投递');

// 主动切回全部投递
const beforeClear = pend.data.applications.length;
pend.clearJobLock();
assert(pend.data.lockedJobId === '' && pend.data.pageTitle === '待处理投递', '查看全部投递未解除岗位锁定');
assert(pend.data.applications.length > beforeClear, '解除锁定后未展示全部投递');
console.log('CLEAR LOCK OK: 可主动切回全部投递');

// ---- 4) WXML 绑定与样式 ----
const wxml = fs.readFileSync('pages/pending-applications/pending-applications.wxml', 'utf8');
assert(wxml.indexOf('{{pageTitle}}') >= 0 && wxml.indexOf('{{emptyText}}') >= 0, '投递页标题/空态未使用预计算字段');
assert(wxml.indexOf('wx:if="{{lockedJobId}}"') >= 0 && wxml.indexOf('bindtap="clearJobLock"') >= 0, '岗位锁定提示/查看全部入口缺失');
assert(wxml.indexOf('wx:else') >= 0, '锁定时未隐藏职位筛选条');
const wxss = fs.readFileSync('pages/pending-applications/pending-applications.wxss', 'utf8');
assert(/\.job-lock-bar\s*\{/.test(wxss), '岗位锁定提示缺样式');
console.log('PAGE UI OK: 岗位锁定提示与标题/空态绑定齐全');

console.log('\nALL REFRESH ORDER & JOB APPLICATIONS CHECKS PASSED');
