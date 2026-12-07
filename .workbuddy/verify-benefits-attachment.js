async function main() {
// 验证：删除「套餐/权益」入口与权益额度体系；简历附件上传/保存/预览/移除全链路
const fs = require('fs');
const path = require('path');
const store = {};

global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: () => {},
    reLaunch: () => {},
    setNavigationBarTitle: () => {},
    chooseMessageFile: () => {},
    openDocument: () => {},
    showModal: () => {},
    getFileSystemManager: () => ({ saveFile: () => {} }),
    getAccountInfoSync: () => ({ miniProgram: { appId: 'wx8e384c273c1469c6', envVersion: 'develop' } })
};
global.getApp = () => ({});
let lastPage = null;
global.Page = cfg => { lastPage = cfg; };

function loadPage(rel) {
    delete require.cache[require.resolve(rel)];
    require(rel);
    const cfg = lastPage;
    const page = Object.assign({}, cfg);
    page.data = JSON.parse(JSON.stringify(cfg.data));
    page.setData = function (patch, cb) { Object.assign(page.data, patch); if (typeof cb === 'function') cb.call(page); };
    return page;
}
function assert(cond, msg) { if (!cond) throw new Error('ASSERT FAILED: ' + msg); }
function read(rel) { return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8'); }

const d = require('../utils/data.js');
d.ensureSeed();

// ---- 1) 套餐/权益入口与额度体系已删除 ----
d.logout();
d.loginDemo('u_recruiter');
const profile = loadPage('../pages/profile/profile.js');
profile.onShow();
const menuTexts = profile.data.menuGroups.reduce((all, g) => all.concat(g.items), []).map(i => i.text).join(',');
assert(menuTexts.indexOf('套餐 / 权益') < 0, '招聘者我的页仍有套餐权益入口');
assert(menuTexts.indexOf('客服 / 反馈 / 举报') >= 0 && menuTexts.indexOf('企业 / 招聘者认证') >= 0, '招聘者我的页核心入口被误删');
assert(d.getBenefits === undefined, '数据层仍导出 getBenefits');
const dataSrc = read('utils/data.js');
assert(dataSrc.indexOf('KEY_BENEFITS') < 0 && dataSrc.indexOf('DEFAULT_BENEFITS') < 0, '数据层仍残留权益存储');
assert(dataSrc.indexOf('refreshQuota') < 0 && dataSrc.indexOf('免费版') < 0, '数据层仍残留额度/免费版概念');
const refreshResult = d.refreshJob(d.getMyJobs()[0].id);
assert(refreshResult.ok === true, '刷新职位不应再受额度限制');
const notifySrc = read('pages/notification-settings/notification-settings.js');
assert(notifySrc.indexOf('权益与账号') < 0, '通知设置仍提及权益');
console.log('BENEFITS REMOVED OK: 菜单/数据层/文案均无套餐权益，刷新职位无额度门槛');

// ---- 2) 附件数据模型：规范化 / 上限 / 大小限制 ----
d.logout();
d.loginDemo('u_seeker');
assert(d.RESUME_ATTACH_LIMIT === 5 && d.RESUME_ATTACH_MAX_SIZE === 20 * 1024 * 1024, '附件配置常量错误');
d.saveResume({
    name: '张三',
    attachments: [
        { id: 'f1', name: 'resume.pdf', path: 'wxfile://usr/a.pdf', size: 2048, ext: 'pdf', uploadedAt: '2026-12-03' },
        { id: 'f2', name: '作品集.docx', path: 'wxfile://usr/b.docx', size: 4096 },
        { name: '', path: '' }
    ]
});
const sample = d.getResume();
assert(sample.attachments.length === 2, '附件规范化数量不对');
assert(sample.attachments[0].ext === 'pdf' && sample.attachments[1].ext === 'docx', '附件扩展名推导失败');
const overflow = [];
for (let i = 0; i < 8; i += 1) overflow.push({ name: 'a' + i + '.pdf', path: 'wxfile://usr/a' + i, size: 1024 });
d.saveResume({ attachments: overflow });
assert(d.getResume().attachments.length === 5, '附件数量上限未生效');
console.log('ATTACH MODEL OK: 规范化 / 扩展名推导 / 5 个上限 / 丢弃空路径');

// ---- 3) 简历页：上传后写入简历并可展示 ----
const resume = d.getResume();
resume.name = '测试求职者';
resume.attachments = [
    { id: 'f1', name: 'resume.pdf', path: 'wxfile://usr/a.pdf', size: 2048, ext: 'pdf', uploadedAt: '2026-12-03 09:00' }
];
assert(d.saveResume(resume) === true, '保存带附件的简历失败');
const page = loadPage('../pages/resume/resume.js');
page.onShow();
assert(page.data.hasAttachments === true, '简历页附件标识未开启');
assert(page.data.attachCountText === '1 / 5', '附件计数文案错误');
assert(page.data.attachViews.length === 1 && page.data.attachViews[0].extText === 'PDF', '附件展示项未构建');
assert(page.data.attachViews[0].sizeText.indexOf('KB') >= 0, '附件大小格式化错误');
assert(page.data.attachViews[0].previewable === true, 'PDF 应可预览');

// 模拟删除
page.removeAttachment({ currentTarget: { dataset: { id: 'f1' } } });
assert(page.data.showAttachRemove === true && page.data.attachRemoveId === 'f1', '删除确认条未打开');
page.confirmRemoveAttachment();
assert(page.data.hasAttachments === false && page.data.attachViews.length === 0, '确认删除后附件未从展示层移除');
await page.save();
assert(d.getResume().attachments.length === 0, '保存后附件未从数据层移除');
console.log('RESUME PAGE OK: 附件展示 / 计数 / 大小格式 / 页内删除确认 + 保存落库生效');

// ---- 4) 投递快照带附件，招聘者进度页可预览 ----
resume.attachments = [{ id: 'f2', name: '作品集.docx', path: 'wxfile://usr/b.docx', size: 4096, ext: 'docx', uploadedAt: '2026-12-03 09:10' }];
d.saveResume(resume);
const apps = d.getMyApplications();
assert(apps.length > 0, '没有可测试的投递记录');
const detail = d.getApplicationResume(apps[0].id);
assert(Array.isArray(detail.attachments), '投递简历详情未带附件');
const progress = loadPage('../pages/progress/progress.js');
progress.onLoad({ id: apps[0].id });
progress.onShow();
assert(progress.data.showResumeAttachments === true, '进度页未展示附件');
assert(progress.data.resumeAttachments.length > 0 && progress.data.resumeAttachments[0].extText === 'DOCX', '进度页附件数据错误');

// ---- 5) WXML 兼容性：无函数调用 / 三元 / 复杂表达式 ----
const resumeWxml = read('pages/resume/resume.wxml');
const progressWxml = read('pages/progress/progress.wxml');
[['简历页', resumeWxml], ['进度页', progressWxml]].forEach(function (pair) {
    assert(pair[1].indexOf('{{') >= 0, pair[0] + 'WXML 无数据绑定');
    assert(!/\{\{[^}]*\?[^}]*:/.test(pair[1]), pair[0] + 'WXML 出现三元表达式');
    assert(!/\{\{[^}]*\(/.test(pair[1]), pair[0] + 'WXML 出现函数调用');
});
assert(resumeWxml.indexOf('chooseAttachment') >= 0 && resumeWxml.indexOf('confirmRemoveAttachment') >= 0, '简历页缺少附件操作绑定');
assert(progressWxml.indexOf('previewResumeAttachment') >= 0, '进度页缺少附件预览绑定');
console.log('SNAPSHOT & WXML OK: 投递附件可见 / 招聘者可预览 / WXML 兼容');

console.log('\nALL PASS: 套餐权益删除 + 简历附件上传闭环');

}

main().catch(function (e) {
  console.error("FAIL:", e.message);
  process.exit(1);
});
