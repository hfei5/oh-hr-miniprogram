// 验证：简历附件「对企业可见」开关是真实脱敏，不是摆设按钮。
// 覆盖：投递视图 / 聊天简历卡片视图 / 发卡片后才关闭也即时生效 / AI 链路不含附件 / 本人预览不受影响。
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

const d = require('../utils/data.js');
d.ensureSeed();

const ATT = [{ id: 'att1', name: '我的简历.pdf', path: 'wxfile://resume.pdf', ext: 'pdf', size: 2048 }];

// ---- 求职者：写入带附件的简历 + 默认隐私开启 ----
d.loginDemo('u_seeker');
const resume = d.getResume();
resume.name = '隐私测试者';
resume.phone = '13900000002';
resume.email = 'privacy@test.com';
resume.intent = '鸿蒙开发';
resume.attachments = JSON.parse(JSON.stringify(ATT));
assert(d.saveResume(resume) === true, '保存测试简历失败');

d.addApplication({ jobId: 'j001', jobTitle: '系统工程师', company: '深开鸿', ownerId: 'u_recruiter', salary: '20K', appliedAt: '2026-12-07' });
const appId = d.getMyApplications().filter(x => x.jobId === 'j001')[0].id;
assert(appId, '投递失败');

// 求职者本人预览自己的简历：附件应始终可见
const myView = d.getResumeByUser('u_seeker');
assert(myView && Array.isArray(myView.attachments) && myView.attachments.length === 1, '本人预览附件应可见');

// 在聊天里发一张简历卡片（此时隐私仍是开启的）
const chat = d.findOrCreateChat('u_recruiter', '测试企业', '企', { jobTitle: '系统工程师', salary: '20K' });
assert(chat, '创建会话失败');
const card = d.shareResumeInChat(chat.id);
assert(card && card.ok, '发送简历卡片失败');

// ---- 默认开启：招聘者能看到附件 ----
d.logout();
d.loginDemo('u_recruiter');
let view = d.getApplicationResume(appId);
assert(view.attachments.length === 1, '默认隐私下招聘者应能看到附件');
// 演示环境用会话镜像：招聘者侧会话 id 与求职者侧不同，需在招聘者自己的会话里找卡片
const recruiterChat = d.getChats().filter(c => c.peerId === 'u_seeker')[0];
const recruiterCard = recruiterChat && recruiterChat.messages.filter(m => m.resumeCard === true)[0];
assert(recruiterCard, '招聘者镜像会话里缺少简历卡片');
let chatView = d.getChatResumeView(recruiterChat.id, recruiterCard.id);
assert(chatView && chatView.attachments.length === 1, '默认隐私下聊天卡片附件应可见');
console.log('ATTACH PRIVACY 1/3 OK: 默认开启时，投递与聊天卡片均可见附件');

// ---- 关闭附件可见：即时生效（含之前已发出的卡片）----
d.logout();
d.loginDemo('u_seeker');
const settings = d.getPrivacySettings();
settings.attachmentVisible = false;
assert(d.savePrivacySettings(settings) === true, '关闭附件可见失败');
assert(d.getPrivacySettings().attachmentVisible === false, '附件可见开关未落库');

d.logout();
d.loginDemo('u_recruiter');
view = d.getApplicationResume(appId);
assert(view.attachments.length === 0, '关闭后投递视图仍能看到附件');
chatView = d.getChatResumeView(recruiterChat.id, recruiterCard.id);
assert(chatView && chatView.attachments.length === 0, '关闭后聊天卡片仍能看到附件');
// 其它字段不应被错杀
assert(view.phone === '13900000002', '关闭附件可见不应影响电话');
assert(view.intro !== undefined, '关闭附件可见不应影响简介');
console.log('ATTACH PRIVACY 2/3 OK: 关闭后投递/聊天附件均消失，且之前发出的卡片也即时脱敏，其它字段不受影响');

// ---- AI 链路：resumeBrief 不含附件/联系方式 ----
const aiCloudSrc = require('fs').readFileSync(require.resolve('../utils/ai-cloud.js'), 'utf8');
const briefStart = aiCloudSrc.indexOf('function resumeBrief');
const briefEnd = aiCloudSrc.indexOf('\nfunction ', briefStart + 10);
const briefBody = aiCloudSrc.slice(briefStart, briefEnd > 0 ? briefEnd : briefStart + 1200);
assert(briefBody.indexOf('attachments') === -1, 'AI 简历摘要含附件字段');
assert(briefBody.indexOf('phone') === -1 && briefBody.indexOf('email') === -1, 'AI 简历摘要含联系方式');
console.log('ATTACH PRIVACY 3/3 OK: AI 链路简历摘要不含附件与联系方式');

console.log('\nALL ATTACHMENT PRIVACY CHECKS PASSED');
