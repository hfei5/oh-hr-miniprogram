// 验证：真机调试反馈修复——招聘者职位卡片可点进详情 + 简历输入框不被压扁
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
function assert(ok, msg) { if (!ok) throw new Error(msg); }

// ---- 1) 招聘者职位管理卡片整行可点 ----
const jobsWxml = read('pages/jobs/jobs.wxml');
const manageLine = jobsWxml.split('\n').filter(l => l.indexOf('manage-card') >= 0)[0] || '';
assert(manageLine.indexOf('bindtap="goDetail"') >= 0, '招聘者职位卡片未绑定 goDetail：' + manageLine);
assert(manageLine.indexOf('data-id="{{item.id}}"') >= 0, '招聘者职位卡片未传 data-id');
const jobsJs = read('pages/jobs/jobs.js');
assert(/goDetail\(event\)\s*\{[\s\S]{0,200}job-detail\?id=/.test(jobsJs), 'goDetail 未跳职位详情');
// 卡片内操作按钮仍用 catchtap，避免点按钮时误触卡片进详情
const actions = jobsWxml.slice(jobsWxml.indexOf('manage-actions'), jobsWxml.indexOf('manage-actions') + 1200);
assert(actions.indexOf('catchtap="handleJobAction"') >= 0, '职位操作按钮未阻止冒泡');
console.log('JOB CARD OK: 招聘者点整张卡片可进详情，操作按钮不误触');

// ---- 2) 发布结果页「查看职位」用 navigateTo，真机返回更稳 ----
const resultJs = read('pages/submit-result/submit-result.js');
assert(/wx\.navigateTo\(\{[\s\S]{0,120}job-detail\?id=/.test(resultJs), '查看职位未用 navigateTo');
console.log('RESULT NAV OK: 查看职位跳转稳定');

// ---- 3) 简历输入框真机布局：明确高度 + flex 不压缩 ----
const appCss = read('app.wxss');
assert(/input,\s*textarea\s*\{[^}]*min-width:\s*0/.test(appCss), '全局未给 input/textarea 设 min-width:0');
const resumeCss = read('pages/resume/resume.wxss');
assert(/\.field-input\s*\{[^}]*height:\s*88rpx/.test(resumeCss), '单行输入框缺少固定高度');
assert(/\.skill-input\s*\{[^}]*min-width:\s*0/.test(resumeCss), '技能输入框未防压缩');
console.log('INPUT OK: 输入框固定高度，flex 容器不压缩');

console.log('ALL PASS: 真机调试的两处修复已完成');
