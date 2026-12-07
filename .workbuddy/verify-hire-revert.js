// 验证：简历附件置顶可点开；录用二次确认 + 撤销录用回退
const fs = require('fs');
const path = require('path');
const store = {};
const opened = [];
let lastPage = null;

global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: () => {},
    redirectTo: () => {},
    reLaunch: () => {},
    navigateBack: () => {},
    setNavigationBarTitle: () => {},
    openDocument: o => { opened.push(o); },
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
function tap(page, method, dataset) {
    page[method]({ currentTarget: { dataset: dataset || {} }, detail: {} });
}
const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const d = require('../utils/data.js');
d.ensureSeed();

// ---- 1) 简历附件置顶 + 整行可点开 ----
const crWxml = read('pages/candidate-resume/candidate-resume.wxml');
const heroPos = crWxml.indexOf('class="card hero"');
const attachPos = crWxml.indexOf('attach-section');
const contactPos = crWxml.indexOf('wx:if="{{showContact}}"');
assert(attachPos > heroPos && attachPos < contactPos, '简历附件未放在 hero 之后、联系方式之前');
assert(/class="attach-row"[\s\S]*data-id="\{\{item.id\}\}"[\s\S]*bindtap="previewAttachment"/.test(crWxml), '附件整行未绑定直接打开');
assert(crWxml.indexOf('点击查看完整简历') >= 0, '附件区缺少查看提示');
const crWxss = read('pages/candidate-resume/candidate-resume.wxss');
assert(crWxss.indexOf('.attach-section') >= 0 && crWxss.indexOf('.attach-icon') >= 0, '附件置顶样式缺失');

// 找一个带附件的投递（写入测试附件）
d.loginDemo('u_seeker');
const resume = d.getResumeByUser(d.getCurrentUserId ? d.getCurrentUserId() : 'u_seeker');
d.loginDemo('u_recruiter');
const received = d.getReceivedApplications();
assert(received.length >= 1, '没有可用于测试的投递');
const testApp = received[0];
const crPage = loadPage('../pages/candidate-resume/candidate-resume.js');
crPage.onLoad({ id: testApp.id });
assert(crPage.data.errorText === '', '候选人简历页加载失败：' + crPage.data.errorText);
console.log('RESUME OK: 附件卡片置顶 / 整行可点 / 查看提示与样式');

// ---- 2) 录用二次确认（pending-applications 与 skills 两页） ----
const pending = loadPage('../pages/pending-applications/pending-applications.js');
pending.onShow();
assert(pending.data.isRecruiter === true, '待处理投递页招聘者身份异常');
const pApp = pending.data.applications[0];
assert(pApp && pApp.showHire === true, '待处理投递缺少录用按钮');
const pId = pApp.id;
tap(pending, 'handleAppAction', { id: pId, action: 'hire' });
assert(pending.data.showConfirm === true && pending.data.confirmAction === 'hire', '录用未弹确认');
assert(d.getApplication(pId).status !== 'hired', '确认前不应改为已录用');
assert(pending.data.confirmBtnText === '确认录用', '确认按钮文案异常');
tap(pending, 'closeConfirm', {});
assert(pending.data.showConfirm === false, '取消未关闭确认弹层');
tap(pending, 'handleAppAction', { id: pId, action: 'hire' });
tap(pending, 'confirmAction', {});
assert(d.getApplication(pId).status === 'hired', '确认后录用未生效');
pending.loadApplications();
const pHired = pending.data.applications.filter(a => a.id === pId)[0];
assert(pHired.showRevert === true && pHired.showHire === false, '已录用应显示撤销、隐藏录用');

// ---- 3) 撤销录用回退 ----
tap(pending, 'handleAppAction', { id: pId, action: 'revertHire' });
assert(pending.data.showConfirm === true && pending.data.confirmAction === 'revertHire', '撤销未弹确认');
assert(d.getApplication(pId).status === 'hired', '撤销确认前状态不应改变');
tap(pending, 'confirmAction', {});
const after = d.getApplication(pId).status;
assert(after === 'viewed' || after === 'interview', '撤销录用未回退，实际：' + after);
const history = d.getApplicationHistory(pId);
assert(history[history.length - 1].note.indexOf('撤销') >= 0, '撤销未写入时间轴');

// ---- 4) 候选人管理页同样具备确认与撤销入口 ----
const skills = loadPage('../pages/skills/skills.js');
skills.onLoad();
skills.onShow();
const sApp = skills.data.applications[0];
assert(sApp && sApp.showHire === true, '候选人管理缺少录用按钮');
tap(skills, 'handleAppAction', { id: sApp.id, action: 'hire' });
assert(skills.data.showConfirm === true, '候选人管理录用未弹确认');
tap(skills, 'closeConfirm', {});

const pWxml = read('pages/pending-applications/pending-applications.wxml');
const sWxml = read('pages/skills/skills.wxml');
[pWxml, sWxml].forEach((wxml, idx) => {
    const name = idx === 0 ? '待处理投递' : '候选人管理';
    assert(wxml.indexOf('confirm-mask') >= 0 && wxml.indexOf('confirmAction') >= 0, name + '缺少确认弹层');
    assert(wxml.indexOf('data-action="revertHire"') >= 0, name + '缺少撤销录用按钮');
});
assert(typeof d.revertApplicationHire === 'function', 'data 层缺少撤销录用方法');
console.log('HIRE OK: 录用二次确认 / 取消 / 生效 / 撤销回退 / 时间轴 / 两页入口');
