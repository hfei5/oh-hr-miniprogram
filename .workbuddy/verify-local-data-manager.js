// 验证：求职者我的页去重编辑入口 / 忘记账号与本机岗位清理能力
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
let pass = 0;
function ok(name) { pass += 1; console.log('OK ' + name); }

// ---- 1) 求职者我的页去掉重复的「编辑个人资料」 ----
const profileJs = read('pages/profile/profile.js');
const seekerBlock = profileJs.slice(profileJs.indexOf('seeker: ['), profileJs.indexOf('recruiter: ['));
assert(seekerBlock.indexOf('编辑个人资料') < 0, '求职者我的页仍保留重复的编辑个人资料入口');
assert(read('pages/profile/profile.wxml').indexOf('bindtap="goEdit"') >= 0, '顶部头像/编辑入口被误删');
ok('求职者编辑入口只保留顶部入口');

// ---- 2) 本机账号与岗位管理页注册与入口 ----
const appJson = JSON.parse(read('app.json'));
assert(appJson.pages.indexOf('pages/local-data-manager/local-data-manager') >= 0, '本机数据管理页未注册');
for (const ext of ['js', 'wxml', 'wxss', 'json']) {
    assert(fs.existsSync(path.join(root, 'pages/local-data-manager/local-data-manager.' + ext)), '缺少页面文件: ' + ext);
}
const loginWxml = read('pages/login/login.wxml');
const loginJs = read('pages/login/login.js');
assert(loginWxml.indexOf('goLocalManager') >= 0 && loginJs.indexOf('goLocalManager') >= 0, '登录页缺少忘记账号入口');
const privacyWxml = read('pages/privacy-settings/privacy-settings.wxml');
assert(privacyWxml.indexOf('忘记账号 / 清理本机岗位') >= 0, '账号管理缺少本机岗位清理入口');
const managerWxml = read('pages/local-data-manager/local-data-manager.wxml');
assert(managerWxml.indexOf('用此账号登录') >= 0 || managerWxml.indexOf('actionText') >= 0, '缺少切换账号入口');
assert(!/\{\{[^}]*\?[^}]*:/.test(managerWxml), '管理页 WXML 出现三元表达式');
ok('忘记账号入口 / 页面注册 / 四件套齐全');

// ---- 3) 开发体验版可强制删除岗位，正式版拒绝 ----
const store = {};
let env = 'develop';
global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: () => {},
    reLaunch: () => {},
    setNavigationBarTitle: () => {},
    getAccountInfoSync: () => ({ miniProgram: { appId: 'wx8e384c273c1469c6', envVersion: env } })
};
global.getApp = () => ({});
const d = require('../utils/data.js');
d.ensureSeed();
const jobsBefore = d.getJobs();
assert(jobsBefore.length > 0, '演示职位为空，无法验证删除');
const target = jobsBefore[0];
const relatedApps = d.getApplications().filter(a => a.jobId === target.id).length;
const result = d.adminDeleteJob(target.id);
assert(result.ok === true, '开发版删除岗位失败: ' + result.reason);
assert(d.getJobs().some(j => j.id === target.id) === false, '岗位删除后仍存在');
assert(d.getApplications().some(a => a.jobId === target.id) === false, '关联投递未清除');
env = 'release';
const blocked = d.adminDeleteJob(jobsBefore[1] ? jobsBefore[1].id : 'x');
assert(blocked.ok === false && blocked.reason === 'not_allowed', '正式版未拒绝越权删除');
ok('开发版可清理岗位与关联投递（' + relatedApps + ' 条）/ 正式版拒绝');

console.log('LOCAL DATA MANAGER OK (' + pass + ' checks)');
