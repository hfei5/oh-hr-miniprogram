// 验证：职位分享 / 自定义打招呼语 / 首页预计算字段
const store = {};
let lastPage = null;
let lastRedirect = '';

global.wx = {
    redirectTo: o => { lastRedirect = o.url; },
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: () => {},
    switchTab: () => {},
    setNavigationBarTitle: () => {},
    setClipboardData: o => { if (o.success) o.success(); },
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
    page.setData = function (patch, cb) {
        Object.assign(page.data, patch);
        if (cb) cb.call(page);
    };
    return page;
}

const d = require('../utils/data.js');
d.ensureSeed();

// ---- 1) 职位分享 ----
const detail = loadPage('../pages/job-detail/job-detail.js');
detail.onLoad({ id: 'j001' });
if (!detail.data.shareTitle || detail.data.shareTitle.indexOf('j001') >= 0) throw new Error('分享标题异常');
if (detail.data.sharePath.indexOf('/pages/job-detail/job-detail?id=j001&t=') !== 0) throw new Error('分享路径异常');
if (detail.data.shareText.indexOf('深开鸿') < 0) throw new Error('分享文案缺公司信息');
const share = detail.onShareAppMessage();
if (share.path !== detail.data.sharePath || !share.title) throw new Error('onShareAppMessage 返回值异常');
const timeline = detail.onShareTimeline();
if (timeline.query.indexOf('id=j001&t=') !== 0) throw new Error('朋友圈分享 query 异常');
// 好友本机没有该职位时，自动落到搜索页而不是白屏
lastRedirect = '';
const stranger = loadPage('../pages/job-detail/job-detail.js');
stranger.onLoad({ id: 'job_not_exist', t: encodeURIComponent('鸿蒙工程师') });
if (lastRedirect.indexOf('/pages/search/search?keyword=') !== 0) throw new Error('分享落地兜底未触发');
detail.openShare();
if (!detail.data.shareOpen) throw new Error('分享弹层未打开');
detail.copyShare();
detail.closeShare();
if (detail.data.shareOpen) throw new Error('分享弹层未关闭');
console.log('SHARE OK: 标题/路径/文案、微信转发、朋友圈、弹层与复制均可用');

// ---- 2) 自定义打招呼语 ----
d.loginByPhone('13800000001', 'seeker');
const custom = '您好{公司}，我是{我}，想应聘「{职位}」（{薪资}），期待进一步沟通。';
if (!d.saveGreeting(custom)) throw new Error('保存打招呼语失败');
const rendered = d.renderGreeting(d.getGreeting(), { title: '系统工程师', company: '深开鸿', salary: '25-45K' });
if (rendered.indexOf('{') >= 0) throw new Error('变量未完全替换: ' + rendered);
if (rendered.indexOf('系统工程师') < 0 || rendered.indexOf('深开鸿') < 0 || rendered.indexOf('25-45K') < 0) throw new Error('变量替换结果异常');
// 账号隔离：换账号后回到默认模板
d.logout();
d.loginByPhone('13900000001', 'recruiter');
if (d.getGreeting() === custom) throw new Error('打招呼语未按账号隔离');
// 空内容不能保存
if (d.saveGreeting('   ') !== false) throw new Error('空文案应拒绝保存');
// 投递时使用自定义文案
d.logout();
d.loginByPhone('13800000001', 'seeker');
const job = d.getJob('j002');
const chat = d.findOrCreateChat(job.companyId, job.company, job.company.charAt(0), { jobTitle: job.title, salary: job.salary });
d.addChatMessage(chat.id, { from: 'me', content: d.renderGreeting(d.getGreeting(), job) });
const savedChat = d.getChat(chat.id);
const first = savedChat.messages[savedChat.messages.length - 1];
if (first.content.indexOf(job.title) < 0) throw new Error('投递时未使用自定义打招呼语');
console.log('GREETING OK: 保存/变量替换/账号隔离/空值校验/投递链路');

// ---- 3) 首页预计算 ----
const home = loadPage('../pages/index/index.js');
home.refresh();
if (!Array.isArray(home.data.jobItems) || home.data.jobItems.length === 0) throw new Error('首页职位列表为空');
if (home.data.jobItems.length > 4) throw new Error('首页职位条数超限');
if (!home.data.heroStatText || home.data.heroStatText.indexOf('在招') < 0) throw new Error('统计文案未生成');
if (!home.data.loggedIn || home.data.greetingText.indexOf('你好') < 0) throw new Error('登录态欢迎语未生成');
if (home.data.actionText !== '我的投递') throw new Error('求职者入口文案不对');
let hasBadge = false;
for (let i = 0; i < home.data.jobItems.length; i += 1) {
    const item = home.data.jobItems[i];
    if (!item.metaText || !item.id) throw new Error('职位卡片字段缺失');
    if (item.showBadge && !item.badgeText) throw new Error('徽标文案缺失');
    if (item.showBadge) hasBadge = true;
}
if (!hasBadge) throw new Error('职位状态徽标未生成');
// 未登录时的欢迎区
d.logout();
home.refresh();
if (home.data.loggedIn || home.data.greetingText.indexOf('登录') < 0) throw new Error('未登录欢迎语不对');
console.log('HOME OK: 职位卡片/统计/欢迎语/状态徽标/消息角标字段均由 JS 预计算');
