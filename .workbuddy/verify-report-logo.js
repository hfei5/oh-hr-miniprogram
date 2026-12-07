// 验证：举报记录筛选 + 公司 Logo 上传/同步/多页面展示回退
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
    redirectTo: () => {},
    setNavigationBarTitle: () => {},
    chooseMedia: () => {},
    previewImage: () => {},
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

// ---- 1) 举报记录筛选：反馈与举报各一条，按类型筛出 ----
d.logout();
d.loginDemo('u_seeker');
assert(d.submitFeedback({ type: 'feedback', category: 'message', content: '收不到企业面试通知消息，请帮我核实一下' }) !== null, '反馈提交失败');
assert(d.submitFeedback({ type: 'report', category: 'fake_job', content: '该企业发布虚假职位信息，请求平台核实处理', targetType: 'job', targetId: 'j001', targetName: '测试职位' }) !== null, '举报提交失败');
assert(d.getFeedbacks().length === 2, '记录未写入两条');
console.log('DATA OK: 反馈与举报各写入一条');

const page = loadPage('../pages/feedback/feedback.js');
page.onLoad({ type: 'feedback' });
page.switchView({ currentTarget: { dataset: { key: 'records' } } });
assert(page.data.allRecords.length === 2, '记录视图未加载全部记录');
assert(page.data.records.length === 2, '默认全部筛选数量不对');
assert(page.data.recordFilterViews.length === 3 && page.data.recordFilterViews[2].text === '违规举报', '记录筛选选项不对');
page.switchRecordFilter({ currentTarget: { dataset: { key: 'report' } } });
assert(page.data.records.length === 1 && page.data.records[0].type === 'report', '举报记录未单独筛出');
page.switchRecordFilter({ currentTarget: { dataset: { key: 'feedback' } } });
assert(page.data.records.length === 1 && page.data.records[0].type === 'feedback', '反馈记录未单独筛出');
page.viewRecord({ currentTarget: { dataset: { id: page.data.records[0].id } } });
assert(page.data.showRecordDetail === true, '记录详情未打开');
page.closeRecord();
console.log('RECORD OK: 全部/反馈/举报 三档筛选 + 详情');

// ---- 2) 公司 Logo：数据层同步与回退 ----
d.logout();
d.loginDemo('u_recruiter');
const before = d.getCompanyLogoView(d.getCompany('c001'));
assert(before.hasLogo === false && before.logoText === '深', '默认 Logo 回退文案不对');
d.saveCompanyProfile({ logo: 'wxfile://usr/company-logo.png' });
assert(d.getCompanyProfile().logo === 'wxfile://usr/company-logo.png', '招聘者 Logo 未保存');
d.logout();
d.loginDemo('u_seeker');
assert(d.getCompany('c001').logo === 'wxfile://usr/company-logo.png', 'Logo 未同步到求职者端企业目录');
const logoView = d.getCompanyLogoView(d.getCompany('c001'));
assert(logoView.hasLogo === true && logoView.logoUrl === 'wxfile://usr/company-logo.png', 'Logo 展示数据不对');
const others = d.decorateCompanies(d.getCompanies());
assert(others[0].hasLogo === true, '企业列表首项未带 Logo');
assert(others[1].hasLogo === false && others[1].logoText === '润', '未上传企业未回退文字');
console.log('LOGO DATA OK: 保存 / 跨账号同步 / 列表装饰 / 文字回退');

// ---- 3) 公司主页管理页：上传与表单联动 ----
d.logout();
d.loginDemo('u_recruiter');
const manage = loadPage('../pages/company-manage/company-manage.js');
manage.onShow();
assert(manage.data.hasLogo === true && manage.data.logoActionText === '更换 Logo', '管理页 Logo 状态不对');
manage.removeLogo();
assert(manage.data.hasLogo === false && manage.data.logoActionText === '上传 Logo', '移除 Logo 后状态未更新');
manage.applyLogo('wxfile://usr/new-logo.png');
assert(manage.data.hasLogo === true && manage.data.logoUrl === 'wxfile://usr/new-logo.png', '上传 Logo 后状态未更新');
const saved = manage.data;
assert(saved.logoActionText === '更换 Logo', '上传后按钮文案未更新');
console.log('MANAGE OK: 上传 / 移除 / 按钮文案预计算');

// ---- 4) 各展示页接入 Logo & WXML 兼容 ----
const jobDetail = loadPage('../pages/job-detail/job-detail.js');
jobDetail.onLoad({ id: 'j001' });
assert(jobDetail.data.companyHasLogo === true, '职位详情未读到已上传的 Logo');
const companyPage = loadPage('../pages/company/company.js');
companyPage.onLoad({ id: 'c001' });
assert(companyPage.data.companyHasLogo === true, '企业页未读到 Logo');
const searchPage = loadPage('../pages/search/search.js');
searchPage.onLoad({ keyword: '' });
const companiesPage = loadPage('../pages/companies/companies.js');
companiesPage.onShow();
assert(companiesPage.data.companies[0].hasLogo === true, '企业列表页未读到 Logo');
console.log('PAGES OK: 职位详情 / 企业页 / 列表页 Logo 数据接入');

const wxmlFiles = [
    'pages/company-manage/company-manage.wxml',
    'pages/feedback/feedback.wxml',
    'pages/job-detail/job-detail.wxml',
    'pages/company/company.wxml',
    'pages/companies/companies.wxml',
    'pages/index/index.wxml',
    'pages/search/search.wxml'
];
wxmlFiles.forEach(rel => {
    const src = read(rel);
    assert(!/\{\{[^}]*\?[^}]*:/.test(src), rel + ' 出现三元表达式');
    assert(!/\{\{[^}]*\(/.test(src), rel + ' 出现函数调用');
});
assert(read('pages/company-manage/company-manage.wxml').indexOf('chooseLogo') >= 0, '公司管理页缺少 Logo 上传绑定');
assert(read('pages/job-detail/job-detail.wxml').indexOf('companyHasLogo') >= 0, '职位详情未接入 Logo 展示');
console.log('WXML OK: 无三元/函数调用，Logo 绑定齐全');

console.log('\nALL PASS: 举报记录筛选 + 公司 Logo 完整闭环');
