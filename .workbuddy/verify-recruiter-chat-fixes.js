// 验证本轮真机反馈：查看简历跳转 / 快捷回复布局 / 职位删除 / AI 回复清洗 /
// 标记已查看权限 / 发布草稿 / 编辑资料输入框高度
const fs = require('fs');
const path = require('path');
const store = {};
const navigated = [];
let lastPage = null;

global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: o => { navigated.push(o.url); },
    redirectTo: o => { navigated.push(o.url); },
    reLaunch: () => {},
    navigateBack: () => {},
    setNavigationBarTitle: () => {},
    getAccountInfoSync: () => ({ miniProgram: { appId: 'wx8e384c273c1469c6', envVersion: 'develop' } })
};
global.getApp = () => ({});
global.Page = cfg => { lastPage = cfg; };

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
function tap(page, method, dataset) {
    page[method]({ currentTarget: { dataset: dataset || {} }, detail: {} });
}
const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const d = require('../utils/data.js');
d.ensureSeed();

// ---- 1) 招聘者聊天页「查看简历」进入完整简历页 ----
d.loginByPhone('13900000021', 'recruiter');
const received = d.getReceivedApplications();
assert(received.length > 0, '没有可用于测试的投递');
const targetApp = received[0];
const chat = d.findOrCreateChat(targetApp.applicantId, targetApp.applicantName, targetApp.applicantName.charAt(0), { jobTitle: targetApp.jobTitle });
d.addChatMessage(chat.id, { from: 'peer', content: '你好，我对岗位很感兴趣' });
const chatPage = loadPage('../pages/chat/chat.js');
chatPage.onLoad({ id: chat.id });
assert(chatPage.data.lastApplicationId === targetApp.id, '聊天页未定位到当前候选人的投递');
assert(chatPage.data.isRecruiter === true, '招聘者身份识别错误');
chatPage.viewResume();
assert(navigated.length === 1 && navigated[0].indexOf('/pages/candidate-resume/candidate-resume?id=' + targetApp.id) === 0,
    '查看简历仍跳到错误页面：' + navigated[0]);
assert(chatPage.data.peerStatus === '候选人沟通', '招聘者聊天顶部仍显示企业沟通');
console.log('CHAT OK: 查看简历进完整简历 / 会话对象定位正确');

// ---- 2) 快捷回复不再叠字 ----
const chatWxml = read('pages/chat/chat.wxml');
assert(chatWxml.indexOf('quick-reply-row" scroll-x>') > 0, '快捷回复 scroll-view 仍开启 enable-flex');
const chatWxss = read('pages/chat/chat.wxss');
const chipBlock = chatWxss.match(/\.quick-reply-chip\s*\{[^}]*\}/);
assert(chipBlock && /line-height:\s*56rpx/.test(chipBlock[0]) && /white-space:\s*nowrap/.test(chipBlock[0]),
    '快捷回复气泡缺少固定行高或不换行');
const barBlock = chatWxss.match(/\.quick-reply-bar\s*\{[^}]*\}/);
assert(barBlock && /height:\s*84rpx/.test(barBlock[0]), '快捷回复区域没有固定高度');
console.log('QUICK REPLY OK: 横向滚动 + 固定高度 + 不换行');

// ---- 3) 职位删除与已有投递保护 ----
const freshJobId = 'j_delete_test';
assert(d.addJob({ id: freshJobId, title: '删除测试职位', company: '测试企业', salary: '10-20K', city: '深圳', desc: '测试', skill: '应用开发', isMine: true }), '新增测试职位失败');
assert(d.deleteJob(freshJobId).ok === true, '无投递职位删除失败');
assert(d.getJob(freshJobId) === null, '职位未真正删除');
const blocked = d.deleteJob(received[0].jobId);
assert(blocked.ok === false && blocked.reason === 'has_applications', '有投递的职位应禁止直接删除');
const jobsWxml = read('pages/jobs/jobs.wxml');
assert(/data-action="delete"/.test(jobsWxml) && /showDeleteConfirm/.test(jobsWxml), '职位卡片缺少删除入口或确认弹层');
const jobsPage = loadPage('../pages/jobs/jobs.js');
jobsPage.onShow();
jobsPage.handleJobAction({ currentTarget: { dataset: { id: received[0].jobId, action: 'delete' } } });
assert(jobsPage.data.showDeleteConfirm === true, '删除未弹确认');
jobsPage.confirmDelete();
assert(jobsPage.data.showDeleteConfirm === false && d.getJob(received[0].jobId) !== null, '确认删除时未拦截有投递职位');
console.log('DELETE JOB OK: 二次确认 / 无投递可删 / 有投递拦截');

// ---- 4) AI 回复去掉 json 围栏、answer 外壳和 \\n 转义 ----
const aiCloud = require('../utils/ai-cloud.js');
const messy = '```json {"answer":"由于您还没有提供简历信息。\\n1. 技术背景：有 Java\\n2. 行业趋势：应用开发"} ```';
const cleaned = aiCloud.normalizeAssistantText(messy);
assert(cleaned.indexOf('json') < 0 && cleaned.indexOf('{') < 0 && cleaned.indexOf('\\n') < 0, 'AI 回复仍带 JSON 外壳：' + cleaned);
assert(cleaned.indexOf('\n1. 技术背景') > 0, 'AI 回复的换行未还原');
assert(cleaned.indexOf('由于您还没有提供简历信息') === 0, 'AI 回答正文提取失败');
const aiSrc = read('utils/ai-cloud.js');
assert(aiSrc.indexOf('CHAT_SYSTEM') > 0 && aiSrc.indexOf('plainText: normalizeAssistantText') > 0, 'AI 问答未使用纯文本提示与清洗');
console.log('AI TEXT OK: 代码围栏 / answer 字段 / 转义换行全部处理');

// ---- 5) 新招聘账号也能标记已查看（与列表看到的数据一致） ----
const newAccount = d.loginByPhone('13900000022', 'recruiter');
assert(newAccount && newAccount.role === 'recruiter', '新招聘账号注册失败');
const apps = d.getReceivedApplications();
assert(apps.length > 0, '新招聘账号看不到演示投递');
const before = d.getApplication(apps[0].id).status;
const saved = d.updateApplicationStatus(apps[0].id, 'viewed');
assert(saved === true, '标记已查看仍报操作失败');
assert(d.getApplication(apps[0].id).status === 'viewed' && before !== undefined, '状态未写入');
d.loginDemo('u_seeker');
assert(d.updateApplicationStatus(apps[0].id, 'rejected') === false, '求职者不应越权修改投递状态');
console.log('STATUS OK: 演示职位可操作 / 求职者越权被拒');

// ---- 6) 发布草稿按账号隔离、自动回填、发布后清空 ----
d.loginByPhone('13900000023', 'recruiter');
assert(d.getJobDraft() === null, '新账号不应有草稿');
assert(d.saveJobDraft({ title: '草稿职位', city: '深圳' }) === true, '草稿保存失败');
const draft = d.getJobDraft();
assert(draft && draft.form.title === '草稿职位', '草稿读取失败');
const postPage = loadPage('../pages/post-job/post-job.js');
postPage.onLoad();
assert(postPage.data.form.title === '草稿职位' && postPage.data.draftText !== '', '发布页未回填草稿');
postPage.form = undefined;
postPage.data.form.salary = '20-30K';
tap(postPage, 'saveDraft');
assert(d.getJobDraft().form.salary === '20-30K', '页面保存草稿未生效');
assert(d.clearJobDraft() === true && d.getJobDraft() === null, '草稿清除失败');
console.log('DRAFT OK: 保存 / 回填 / 按账号隔离 / 清除');

// ---- 7) 编辑资料昵称输入框固定高度 ----
const profileCss = read('pages/edit-profile/edit-profile.wxss');
const inputBlock = profileCss.match(/\.input\s*\{[^}]*\}/);
assert(inputBlock && /height:\s*88rpx/.test(inputBlock[0]) && /line-height:\s*52rpx/.test(inputBlock[0]),
    '昵称输入框仍会被压扁');
console.log('INPUT OK: 昵称输入框高度与行高已固定');

console.log('RECRUITER CHAT FIXES OK (7 groups)');
