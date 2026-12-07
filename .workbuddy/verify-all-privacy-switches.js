// 验证：全部 7 个隐私开关都是真实生效（非摆设按钮）。
// 求职者 4 个：contactVisible / attachmentVisible / showJobIntent / allowChat
// 招聘者 3 个：recruiterAllowChat / recruiterContactVisible / recruiterCompanyVisible
const assert = require('assert');

const store = {};
global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    getAccountInfoSync: () => ({ miniProgram: { envVersion: 'develop' } })
};
global.getApp = () => ({});
global.getCurrentPages = () => [];
global.Page = () => {};
function loadPage(p) {
    let page;
    global.Page = (o) => {
        o.data = o.data || {};
        o.setData = function (patch) { Object.assign(o.data, patch); };
        page = o;
    };
    delete require.cache[require.resolve(p)];
    require(p);
    return page;
}

const d = require('../utils/data.js');
d.ensureSeed();

const ALL_KEYS = ['contactVisible', 'attachmentVisible', 'showJobIntent', 'allowChat',
    'recruiterAllowChat', 'recruiterContactVisible', 'recruiterCompanyVisible'];

// ===== 求职者 4 个开关 =====
d.loginDemo('u_seeker');
let s = d.getPrivacySettings();
ALL_KEYS.forEach(k => assert(s[k] === true, '默认开关应为开启: ' + k));

const resume = d.getResume();
resume.name = '开关测试者';
resume.phone = '13700000009';
resume.email = 'switch@test.com';
resume.intent = '鸿蒙开发';
resume.attachments = [{ id: 'f1', name: 'resume.pdf', path: 'wxfile://r', ext: 'pdf', size: 100 }];
d.saveResume(resume);
d.addApplication({ jobId: 'j001', jobTitle: '系统工程师', company: '深开鸿', ownerId: 'u_recruiter', salary: '20K', appliedAt: '2026-12-07' });
const appId = d.getMyApplications().filter(x => x.jobId === 'j001')[0].id;

// 默认开启：招聘者能看到完整字段
d.logout(); d.loginDemo('u_recruiter');
let view = d.getApplicationResume(appId);
assert(view.phone === '13700000009' && view.attachments.length === 1 && view.intent === '鸿蒙开发', '默认开启时企业看到的简历不完整');

// 关闭求职者 4 个开关
d.logout(); d.loginDemo('u_seeker');
s = d.getPrivacySettings();
s.contactVisible = false; s.attachmentVisible = false; s.showJobIntent = false; s.allowChat = false;
assert(d.savePrivacySettings(s) === true, '保存求职者隐私设置失败');
assert(d.canChatWith('u_seeker') === false, 'allowChat 关闭后 canChatWith 应false');

d.logout(); d.loginDemo('u_recruiter');
view = d.getApplicationResume(appId);
assert(view.phone === '' && view.email === '', 'contactVisible 未生效：企业仍看到联系方式');
assert(view.attachments.length === 0, 'attachmentVisible 未生效：企业仍看到附件');
assert(view.intent === '未填写求职意向', 'showJobIntent 未生效：企业仍看到求职意向');
console.log('SEEKER OK: 联系方式/附件/求职意向/允许沟通 四个开关均真实生效');

// ===== 招聘者 3 个开关 =====
// 招聘者账号 u_recruiter 关闭 3 个开关
d.logout(); d.loginDemo('u_recruiter');
let r = d.getPrivacySettings();
r.recruiterAllowChat = false; r.recruiterContactVisible = false; r.recruiterCompanyVisible = false;
assert(d.savePrivacySettings(r) === true, '保存招聘者隐私设置失败');

// 求职者视角验证
d.logout(); d.loginDemo('u_seeker');
// 1) recruiterAllowChat：从企业页联系（peerId=company id）应被拦截
const chatBlocked = d.findOrCreateChat('c001', '深开鸿', '深');
assert(chatBlocked === null, 'recruiterAllowChat 关闭后，求职者仍可通过企业页发起沟通');
// 2) recruiterContactVisible：企业页 canContactCompany 应false
assert(d.canContactCompany('c001') === false, 'recruiterContactVisible 关闭后仍可联系该企业');
// 3) recruiterCompanyVisible：企业页 isCompanyProfileVisible 应false
assert(d.isCompanyProfileVisible('c001') === false, 'recruiterCompanyVisible 关闭后企业资料仍对外展示');

// 企业页实际渲染字段
const companyPage = loadPage('../pages/company/company.js');
companyPage.onLoad({ id: 'c001' });
assert(companyPage.data.canContact === false, '企业页未隐藏联系入口（招聘者关闭了联系方式可见）');
assert(companyPage.data.showProfile === false, '企业页未隐藏公司资料（招聘者关闭了公司资料展示）');
console.log('RECRUITER OK: 允许沟通/联系方式可见/公司资料展示 三个开关均真实生效');

// ===== 开启后恢复 =====
d.logout(); d.loginDemo('u_recruiter');
r = d.getPrivacySettings();
r.recruiterAllowChat = true; r.recruiterContactVisible = true; r.recruiterCompanyVisible = true;
d.savePrivacySettings(r);
d.logout(); d.loginDemo('u_seeker');
assert(d.canContactCompany('c001') === true, '重新开启后应可联系');
assert(d.isCompanyProfileVisible('c001') === true, '重新开启后企业资料应展示');
assert(d.findOrCreateChat('c001', '深开鸿', '深') !== null, '重新开启后应可发起沟通');
console.log('RESTORE OK: 开关重新开启后功能恢复');

console.log('\nALL 7 PRIVACY SWITCHES VERIFIED AS REAL');
