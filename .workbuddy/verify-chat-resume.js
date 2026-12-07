// 验证：聊天页「发简历」→ 简历卡片消息 → 点击查看完整简历 → 隐私与身份边界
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
    openDocument: () => {},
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
d.ensureSeed();

// ---- 1) 数据层：身份与空简历拦截 ----
d.loginDemo('u_recruiter');
const recruiterChat = d.findOrCreateChat('u_seeker', '鸿小明', '鸿');
const recruiterShare = d.shareResumeInChat(recruiterChat.id);
assert(!recruiterShare.ok && recruiterShare.reason === 'role', '招聘者不应发送个人简历');

d.loginDemo('u_seeker');
d.saveResume({});
const seekerRes = d.getResume();
assert(d.getResumeCompleteness(seekerRes).filled === 0, '演示求职者初始简历应为空');
const emptyChat = d.findOrCreateChat('c001', '深开鸿', '深', { jobTitle: '鸿蒙开发', salary: '20-30K' });
const emptyShare = d.shareResumeInChat(emptyChat.id);
assert(!emptyShare.ok && emptyShare.reason === 'empty', '空简历未拦截');
console.log('RESUME SHARE GUARD OK: 招聘者不可发 + 空简历不可发');

// ---- 2) 数据层：发送简历消息与回读 ----
d.saveResume({
    name: '鸿小明',
    intent: '应用开发',
    city: '深圳',
    phone: '13800138000',
    email: 'seeker@example.com',
    intro: '熟悉 ArkTS 与声明式 UI',
    skills: ['ArkTS', 'ArkUI', 'OpenHarmony']
});
const shared = d.shareResumeInChat(emptyChat.id);
assert(shared.ok && shared.messageId, '简历发送失败');
assert(shared.content.indexOf('【我的简历】') >= 0 && shared.content.indexOf('鸿小明') >= 0, '简历消息摘要异常');
const chatAfter = d.getChat(emptyChat.id);
const resumeMsg = chatAfter.messages.filter(m => m.id === shared.messageId)[0];
assert(resumeMsg && resumeMsg.resumeCard === true && resumeMsg.resumeSnapshot, '简历卡片字段未写入消息');
assert(resumeMsg.resumeSnapshot.skills.indexOf('ArkTS') >= 0, '简历快照未带上技能');
assert(chatAfter.messages.length >= 2, '会话未追加简历消息');
const view = d.getChatResumeView(emptyChat.id, shared.messageId);
assert(view && view.name === '鸿小明' && view.intent === '应用开发', '聊天简历视图回读失败');
assert(view.skills.length === 3 && view.hasContent === true, '聊天简历内容不完整');
assert(view.contactText.indexOf('13800138000') >= 0, '求职者本人查看不应隐藏联系方式');
assert(d.getChatResumeView(emptyChat.id, 'not-exist') === null, '无效简历消息未拦截');
console.log('RESUME MESSAGE OK: 卡片消息 + 快照 + 回读 + 无效消息拦截');

// ---- 3) 聊天页：求职者工具栏与卡片点击 ----
const chatPage = loadPage('../pages/chat/chat.js');
chatPage.onLoad({ id: emptyChat.id });
assert(chatPage.data.showResumeTool === true && chatPage.data.isRecruiter === false, '求职者未显示发简历入口');
chatPage.sendResume();
const messages = d.getChat(emptyChat.id).messages;
const secondResume = messages.filter(m => m.resumeCard === true);
assert(secondResume.length === 2, '重复发送简历失败');
const decorated = chatPage.data.messages.filter(m => m.showResumeCard && m.resumeMsgId === secondResume[1].id);
assert(decorated.length === 1 && decorated[0].bubbleClass === 'bubble resume-bubble', '简历卡片气泡未预计算');
chatPage.viewChatResume({ currentTarget: { dataset: { id: secondResume[1].id } } });
const expectedUrl = '/pages/candidate-resume/candidate-resume?chatId=' + emptyChat.id + '&msgId=' + secondResume[1].id;
assert(navigations.some(u => u === expectedUrl), '简历卡片未跳候选人简历页：' + navigations.join(' | '));

const recruiterChatPage = loadPage('../pages/chat/chat.js');
recruiterChatPage.onLoad({ id: recruiterChat.id });
assert(recruiterChatPage.data.showResumeTool === false, '招聘者不应显示发简历入口');

// 面试邀请：必须带真实投递 ID 跳邀请页建档，不再只发一句文本
const chatJsContent = fs.readFileSync(path.join(root, 'pages/chat/chat.js'), 'utf8');
assert(chatJsContent.indexOf("'/pages/interview-invite/interview-invite?appId='") >= 0, '面试邀请未跳到带投递ID的邀请页');
assert(chatJsContent.indexOf("【面试邀请】想邀请你来面谈") < 0, '面试邀请仍只发无效文本');
const invitesBefore = d.getInterviews().length;
recruiterChatPage.data.lastApplicationId = 'not-exist';
recruiterChatPage.sendInterviewInvite();
assert(d.getInterviews().length === invitesBefore, '无有效投递时不应创建面试');
console.log('CHAT PAGE OK: 发简历入口 + 卡片渲染 + 点击跳转 + 身份隔离 + 面试邀请建档');

// ---- 4) 候选人简历页：聊天来源与投递来源双模式（投递来源仅招聘者可看）----
d.loginDemo('u_seeker');
const resumePage = loadPage('../pages/candidate-resume/candidate-resume.js');
resumePage.onLoad({ chatId: emptyChat.id, msgId: secondResume[1].id });
assert(resumePage.data.errorText === '', '聊天简历加载失败：' + resumePage.data.errorText);
assert(resumePage.data.name === '鸿小明' && resumePage.data.showActions === false, '聊天来源不应显示投递操作');
assert(resumePage.data.skillText.indexOf('ArkTS') >= 0 && resumePage.data.hasResume === true, '聊天简历未渲染技能');
assert(resumePage.data.appMeta.indexOf('来自聊天') >= 0 && resumePage.data.emptyHintText.indexOf('返回聊天') >= 0, '聊天来源文案不对');
resumePage.onLoad({ chatId: emptyChat.id, msgId: 'not-exist' });
assert(resumePage.data.errorText !== '' && resumePage.data.showActions === false, '无效聊天简历未显示错误态');

d.loginDemo('u_recruiter');
const received = d.getReceivedApplications();
assert(received.length > 0, '没有投递记录可回归');
const applicationPage = loadPage('../pages/candidate-resume/candidate-resume.js');
applicationPage.onLoad({ id: received[0].id });
assert(applicationPage.data.showActions === true, '投递来源操作按钮被误隐藏');
assert(applicationPage.data.appId === received[0].id, '投递来源 appId 丢失');
// 求职者不可查看候选人简历（角色隔离）
d.loginDemo('u_seeker');
const blockedPage = loadPage('../pages/candidate-resume/candidate-resume.js');
blockedPage.onLoad({ id: received[0].id });
assert(blockedPage.data.errorText.indexOf('只有招聘者') >= 0, '求职者不应能查看候选人简历');
console.log('RESUME PAGE OK: 聊天来源 + 投递来源双模式 + 角色隔离');

// ---- 5) 页面结构与 WXML 兼容 ----
assert(appPages().indexOf('pages/candidate-resume/candidate-resume') >= 0, '候选人简历页未注册');
function appPages() { return JSON.parse(read('app.json')).pages; }
const chatWxml = read('pages/chat/chat.wxml');
['bindtap="sendResume"', 'bindtap="viewChatResume"', 'class="resume-card-link"', '{{item.bubbleClass}}', 'wx:if="{{showResumeTool}}"'].forEach(token => {
    assert(chatWxml.indexOf(token) >= 0, '聊天页缺少结构：' + token);
});
assert(chatWxml.indexOf('?') < 0, '聊天页 WXML 不应含三元表达式');
const resumeWxml = read('pages/candidate-resume/candidate-resume.wxml');
['wx:if="{{showActions}}"', '{{emptyHintText}}', 'bindtap="goBack"'].forEach(token => {
    assert(resumeWxml.indexOf(token) >= 0, '简历页缺少结构：' + token);
});
console.log('WXML OK: 发简历与双模式简历页结构完整、无三元表达式');

console.log('ALL PASS: 聊天发简历、简历卡片、双模式查看与身份边界完成');
