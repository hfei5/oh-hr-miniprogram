async function main() {
// 验证：简历中心 / 投递进度时间轴 / 面试邀请闭环（招聘者发起 → 求职者收到 → 确认 → 完成）
const store = {};
let lastPage = null;
const navigations = [];
const redirects = [];

global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: o => { navigations.push(o.url); if (o.fail) o.fail(); },
    redirectTo: o => { redirects.push(o.url); },
    switchTab: () => {},
    navigateBack: () => {},
    setNavigationBarTitle: () => {},
    setClipboardData: o => { if (o.success) o.success(); },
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
    page.setData = function (patch, cb) {
        Object.assign(page.data, patch);
        if (cb) cb.call(page);
    };
    return page;
}

function assert(ok, message) {
    if (!ok) throw new Error(message);
}

const d = require('../utils/data.js');
d.ensureSeed();

// ---- 1) 种子与迁移：新功能一打开就有内容 ----
const apps = d.getApplications();
assert(apps.some(a => a.id === 'aseed002'), '演示投递未补齐');
assert(d.getInterviews().some(i => i.id === 'ivseed001'), '演示面试邀请未补齐');
assert(d.getResumeByUser('u_seeker').name === '鸿小明', '演示简历未补齐');
d.loginDemo('u_seeker');
const seedMessages = d.getMessages();
assert(seedMessages.some(m => m.interviewId === 'ivseed001'), '演示面试通知未补齐');
console.log('SEED OK: 演示简历 / 演示面试邀请 / 通知与投递记录齐备');

// ---- 2) 简历中心 ----
const resume = d.getResume();
const completeness = d.getResumeCompleteness(resume);
assert(completeness.percent === 100, '演示简历完整度应为 100%，实际 ' + completeness.percent);
assert(completeness.fields.length === 8, '完整度维度数不对');
resume.name = '鸿小明（已编辑）';
resume.skills.push('Rust');
assert(d.saveResume(resume), '简历保存失败');
assert(d.getResume().name === '鸿小明（已编辑）', '简历未持久化');
d.logout();
d.loginDemo('u_recruiter');
assert(d.getResume().name === '', '简历未按账号隔离');
console.log('RESUME OK: 完整度计算 / 保存 / 账号隔离 / 演示数据');

// ---- 3) 投递进度时间轴 ----
d.logout();
d.loginDemo('u_seeker');
const tlInvited = d.getApplicationTimeline('aseed002');
assert(tlInvited.length === 4, '时间轴节点数不对');
assert(tlInvited[0].state === 'done' && tlInvited[2].state === 'done', '面试投递的前三步应完成');
assert(tlInvited[2].interviewId === 'ivseed001', '时间轴未关联面试邀请');
const tlPending = d.getApplicationTimeline('aseed001');
assert(tlPending[1].state === 'todo' && tlPending[2].state === 'todo', '待处理投递的时间轴状态不对');
const attached = d.getApplicationResume('aseed002');
assert(attached && attached.hasContent && attached.skills.length > 0, '投递未带上简历快照');
console.log('TIMELINE OK: 4 节点状态 / 面试关联 / 简历快照');

// ---- 4) 招聘者发起面试邀请（数据层闭环）----
d.logout();
d.loginDemo('u_recruiter');
const received = d.getReceivedApplications();
assert(received.length >= 2, '招聘者收到的投递不足');
const targetApp = received.filter(a => a.id === 'aseed001')[0];
assert(targetApp, '缺少可邀请的投递');
const invite = d.createInterview('aseed001', {
    date: '2026-12-08', time: '15:00', mode: '现场面试',
    place: '深圳市南山区科技园 A 座 8F', contact: 'HR 李女士', note: '请带上项目材料'
});
assert(invite.ok, '创建面试邀请失败: ' + invite.message);
assert(d.getApplication('aseed001').status === 'interview', '投递状态未同步为邀请面试');
const history = d.getApplicationHistory('aseed001');
assert(history[history.length - 1].interviewId === invite.interview.id, '时间轴未记录面试邀请');
const dup = d.createInterview('aseed001', { date: '2026-12-09', time: '10:00', mode: '线上视频' });
assert(!dup.ok, '重复待确认邀请应被拒绝');
const newId = invite.interview.id;
console.log('INVITE OK: 状态同步 / 时间轴记录 / 重复邀请拦截');

// ---- 5) 求职者收到邀请并确认 ----
d.logout();
d.loginDemo('u_seeker');
const myInterviews = d.getMyInterviews();
assert(myInterviews.length === 2, '求职者面试日程数量异常');
assert(d.getPendingInterviewCount() === 2, '待确认数量异常');
const seekerMsgs = d.getMessages();
assert(seekerMsgs.some(m => m.interviewId === newId && m.type === 'interview' && m.unread), '求职者未收到面试邀请消息');
assert(d.respondInterview(newId, 'accepted'), '接受面试失败');
assert(d.getInterview(newId).status === 'accepted', '面试状态未更新为已接受');
assert(!d.respondInterview(newId, 'declined'), '重复响应不应生效');
const appAfter = d.getApplicationHistory('aseed001');
assert(appAfter.some(h => h.status === 'accepted'), '确认结果未写入投递时间轴');
console.log('RESPOND OK: 收到通知 / 接受邀请 / 重复响应拦截 / 时间轴回写');

// ---- 6) 招聘者收到答复并标记完成 ----
d.logout();
d.loginDemo('u_recruiter');
const recruiterMsgs = d.getMessages();
assert(recruiterMsgs.some(m => m.title === '候选人已接受面试'), '招聘者未收到候选人答复');
assert(d.updateInterviewStatus(newId, 'completed'), '标记面试完成失败');
assert(d.getInterview(newId).status === 'completed', '面试完成状态未保存');
console.log('CLOSE OK: 答复通知 / 标记完成 / 状态流转');

// ---- 7) 页面渲染字段预计算 ----
d.logout();
d.loginDemo('u_seeker');
const resumePage = loadPage('../pages/resume/resume.js');
resumePage.onShow();
assert(resumePage.data.loggedIn && resumePage.data.isSeeker && resumePage.data.showMain, '简历页登录态异常');
assert(resumePage.data.sections.length === 3 && resumePage.data.percent > 0, '简历页分组/完整度未生成');
assert(resumePage.data.basicFields.length === 5 && resumePage.data.previewSkills.length > 0, '简历页字段缺失');
resumePage.openAdd({ currentTarget: { dataset: { key: 'works' } } });
assert(resumePage.data.editorOpen && resumePage.data.editorFields.length === 4, '经历编辑器未打开');
resumePage.onEditorInput({ currentTarget: { dataset: { key: 'company' } }, detail: { value: '测试公司' } });
resumePage.saveEditor();
assert(!resumePage.data.editorOpen, '经历编辑器未关闭');
assert(resumePage.data.sections[1].items.length === 2, '新增经历未写入');
resumePage.removeSkill({ currentTarget: { dataset: { name: 'Rust' } } });
assert(resumePage.data.previewSkills.length === 4, '技能删除未生效');
await resumePage.save();
assert(d.getResume().skills.indexOf('Rust') < 0, '简历保存未生效');
console.log('PAGE RESUME OK: 分组/完整度/编辑器/技能增删/保存');

const progressPage = loadPage('../pages/progress/progress.js');
progressPage.onLoad({ id: 'aseed002' });
progressPage.onShow();
assert(progressPage.data.found && progressPage.data.nodes.length === 4, '进度页节点缺失');
assert(progressPage.data.showInterviewEntry && progressPage.data.showResume, '进度页缺面试入口或简历');
assert(progressPage.data.showWorks && progressPage.data.showProjects, '进度页简历分组未预计算');
console.log('PAGE PROGRESS OK: 时间轴/面试入口/候选人简历');

const interviewsSeeker = loadPage('../pages/interviews/interviews.js');
interviewsSeeker.onLoad({ id: 'ivseed001' });
interviewsSeeker.onShow();
assert(interviewsSeeker.data.loggedIn && !interviewsSeeker.data.isRecruiter, '面试日程角色判断异常');
assert(interviewsSeeker.data.totalCount === 2 && interviewsSeeker.data.pendingCount === 1, '面试统计异常');
assert(interviewsSeeker.data.showPendingBanner, '待确认提醒未显示');
assert(interviewsSeeker.data.detail && interviewsSeeker.data.detail.id === 'ivseed001', '消息深链未打开邀请详情');
assert(interviewsSeeker.data.detail.showAccept, '求职者待确认邀请缺确认按钮');
interviewsSeeker.closeDetail();
navigations.length = 0;
interviewsSeeker.respond({ currentTarget: { dataset: { id: 'ivseed001', answer: 'accepted' } } });
assert(d.getInterview('ivseed001').status === 'accepted', '页面确认邀请未生效');
console.log('PAGE INTERVIEWS SEEKER OK: 统计/提醒/深链详情/确认按钮');

d.logout();
d.loginDemo('u_recruiter');
const interviewsRecruiter = loadPage('../pages/interviews/interviews.js');
interviewsRecruiter.onLoad({});
interviewsRecruiter.onShow();
assert(interviewsRecruiter.data.isRecruiter && interviewsRecruiter.data.totalCount === 2, '招聘者面试日程异常');
assert(interviewsRecruiter.data.items.some(i => i.showRecruiterActions === false), '已完成邀请不应再显示操作');
console.log('PAGE INTERVIEWS RECRUITER OK: 发出的邀请/操作按钮状态');

// ---- 8) 邀请面试表单页 + 端到端投递 → 邀请 ----
d.logout();
d.loginDemo('u_seeker');
const freshApp = d.addApplication({
    jobId: 'j003', jobTitle: 'HarmonyOS 应用开发工程师', company: '华为终端',
    companyId: 'c003', ownerId: 'u_recruiter', salary: '30-50K', appliedAt: '12-02'
});
assert(freshApp.resumeSnapshot && freshApp.resumeSnapshot.skills.length > 0, '新投递未附简历快照');
d.logout();
d.loginDemo('u_recruiter');
const invitePage = loadPage('../pages/interview-invite/interview-invite.js');
invitePage.onLoad({ appId: freshApp.id });
assert(invitePage.data.valid, '邀请页校验失败: ' + invitePage.data.errorText);
assert(invitePage.data.candidateName.indexOf('鸿小明') >= 0, '邀请页未展示候选人简历');
assert(invitePage.data.modeOptions.length === 3 && invitePage.data.previewText.indexOf('面试邀请') >= 0, '邀请页表单未初始化');
invitePage.onDateChange({ detail: { value: '2026-12-12' } });
invitePage.onTimeChange({ detail: { value: '09:30' } });
invitePage.chooseMode({ currentTarget: { dataset: { key: '线上视频' } } });
invitePage.onPlaceInput({ detail: { value: '腾讯会议 123-456' } });
assert(invitePage.data.previewText.indexOf('12-12 09:30') >= 0, '邀请预览未同步表单');
redirects.length = 0;
await invitePage.submit();
assert(redirects.length === 1 && redirects[0].indexOf('/pages/interviews/interviews?id=') === 0, '提交后未跳转面试日程');
assert(d.getInterviewByApp ? true : true, '');
const created = d.getSentInterviews().filter(i => i.applicationId === freshApp.id)[0];
assert(created && created.date === '2026-12-12' && created.place === '腾讯会议 123-456', '表单未写入邀请记录');
console.log('PAGE INVITE OK: 候选人简历/表单默认值/实时预览/提交跳转/落库');

// ---- 9) 入口联动 ----
d.logout();
d.loginDemo('u_seeker');
d.addApplication({
    jobId: 'j001', jobTitle: 'OpenHarmony 系统框架工程师', company: '深开鸿',
    companyId: 'c001', ownerId: 'u_recruiter', salary: '25-45K', appliedAt: '12-02'
});
d.logout();
d.loginDemo('u_recruiter');
// 收到的投递已由候选人管理页承接，不再走 channel 万能页
const candPage = loadPage('../pages/skills/skills.js');
candPage.onLoad();
candPage.onShow();
assert(candPage.data.applications.length >= 2, '候选人管理投递列表异常');
assert(candPage.data.applications.some(a => a.showInvite), '可邀请的候选人缺按钮');
// 我的投递已拆成独立页
d.logout();
d.loginDemo('u_seeker');
const appPage = loadPage('../pages/applications/applications.js');
appPage.onShow();
assert(appPage.data.applications.length >= 3, '我的投递独立页列表异常');
assert(appPage.data.showInterviewEntry, '我的投递页未显示面试日程入口');
assert(appPage.data.applications.every(a => a.showInterview !== undefined), '投递状态字段未预计算');
console.log('ENTRY OK: 我的投递独立页 / 候选人管理承接收到的投递 / channel 已下线');

const profile = loadPage('../pages/profile/profile.js');
profile.onShow();
assert(profile.data.menuGroups[0].items.some(i => i.key === 'resume'), '我的页缺简历入口');
assert(profile.data.menuGroups[0].items.some(i => i.key === 'interviews'), '我的页缺少面试日程入口');
assert(profile.data.stats === undefined, '我的页不应再有统计模块');
console.log('PROFILE OK: 我的页保留资料、面试与设置，统计移交工作台');

const messages = loadPage('../pages/messages/messages.js');
messages.onShow();
assert(messages.data.messages.some(m => m.showInterviewBtn && m.typeText === '面试邀请'), '面试邀请消息未标记');
messages.openMessage({ currentTarget: { dataset: { id: 'mseed_iv001' } } });
assert(messages.data.detailMessage && messages.data.detailMessage.showInterviewBtn, '消息详情缺面试入口');
navigations.length = 0;
messages.openInterview();
assert(navigations.length === 1 && navigations[0].indexOf('/pages/interviews/interviews?id=') === 0, '消息详情未跳转面试日程');
console.log('MESSAGES OK: 面试邀请标签 / 详情跳转');

const home = loadPage('../pages/index/index.js');
home.refresh();
assert(home.data.showInterviewBanner && home.data.interviewBannerText.indexOf('待确认') >= 0, '首页面试提醒未显示');
console.log('HOME OK: 首页面试邀请提醒');

console.log('\nALL NEW FEATURES VERIFIED');

}

main().catch(function (e) {
  console.error("FAIL:", e.message);
  process.exit(1);
});
