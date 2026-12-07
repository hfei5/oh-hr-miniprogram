async function main() {
function __registeredPages(appJson) {
  var list = (appJson.pages || []).slice();
  var subs = appJson.subPackages || appJson.subpackages || [];
  for (var i = 0; i < subs.length; i += 1) {
    var root = subs[i].root || "";
    var pages = subs[i].pages || [];
    for (var j = 0; j < pages.length; j += 1) list.push(root + "/" + pages[j]);
  }
  return list;
}
// 验证：客服反馈 / 违规举报数据层 + 页面 + 求职者与招聘者全站入口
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

// ---- 1) 数据层：分类按类型隔离，提交校验 ----
const fbCats = d.getFeedbackCategories('feedback');
const rpCats = d.getFeedbackCategories('report');
assert(fbCats.length === 6 && rpCats.length === 6, '反馈/举报分类数量不对');
assert(fbCats.every(c => c.type === 'feedback') && rpCats.every(c => c.type === 'report'), '分类未按类型隔离');
assert(d.getFeedbackStatusText('pending') === '待处理', '状态文案错误');
assert(d.getFeedbackCategoryText('fake_job') === '虚假 / 违规职位', '分类文案错误');

d.logout();
d.loginDemo('u_seeker');
assert(d.submitFeedback({ type: 'feedback', category: 'account', content: '短' }) === null, '过短内容未被拦截');
assert(d.submitFeedback({ type: 'feedback', category: 'fake_job', content: '这是一个足够长的问题描述' }) === null, '跨类型分类未被拦截');
const fb = d.submitFeedback({
    type: 'feedback', category: 'message', content: '收不到企业的面试通知消息，麻烦帮我看一下',
    images: ['wxfile://a.png', 'wxfile://b.png', 'wxfile://c.png', 'wxfile://d.png']
});
assert(fb && fb.status === 'pending' && fb.role === 'seeker', '反馈提交失败或字段错误');
assert(fb.images.length === 3, '凭证图片上限未生效');
assert(d.getFeedbacks().length === 1 && d.getFeedbacks()[0].id === fb.id, '反馈记录未写入');
console.log('DATA OK: 分类隔离 / 内容校验 / 类型匹配 / 图片上限 / 按账号写入');

// ---- 2) 账号隔离 ----
d.logout();
d.loginDemo('u_recruiter');
assert(d.getFeedbacks().length === 0, '反馈记录未按账号隔离');
const rp = d.submitFeedback({
    type: 'report', category: 'harass', content: '候选人持续发送与求职无关的信息，请求平台处理',
    targetType: 'candidate', targetId: 'u_seeker', targetName: '某求职者'
});
assert(rp && rp.type === 'report' && rp.targetName === '某求职者' && rp.role === 'recruiter', '举报记录字段错误');
console.log('ISOLATION OK: 求职者与招聘者反馈各自独立');

// ---- 3) 反馈页面：分类联动 / 预填对象 / 提交切记录 / 详情 ----
d.logout();
d.loginDemo('u_seeker');
const page = loadPage('../pages/feedback/feedback.js');
page.onLoad({ type: 'report', targetType: 'recruiter', targetId: 'u_recruiter', targetName: 'HR 小李' });
assert(page.data.currentType === 'report' && page.data.currentView === 'form', '举报预填未进入举报表单');
assert(page.data.showTarget === true && page.data.targetName === 'HR 小李', '举报对象未预填');
assert(page.data.categoryOptions.length === 6 && page.data.categoryOptions[0].key === 'fake_job', '举报分类未联动');
assert(page.data.typeViews.length === 2 && page.data.typeViews[1].className === 'type-item active', '类型切换态未预计算');
assert(page.data.submitText === '提交举报' && page.data.categoryTitle === '举报类型', '举报文案未预计算');
page.switchType({ currentTarget: { dataset: { key: 'feedback' } } });
assert(page.data.categoryOptions[0].key === 'account' && page.data.submitText === '提交反馈', '切换反馈后分类未更新');
page.onContentInput({ detail: { value: '我想反馈一个职位信息不准确的问题，请核实' } });
await page.submit();
assert(page.data.currentView === 'records' && page.data.records.length > 0, '提交后未切到记录列表');
assert(page.data.recordCountText.indexOf('条') > 0, '记录计数文案错误');
page.viewRecord({ currentTarget: { dataset: { id: page.data.records[0].id } } });
assert(page.data.showRecordDetail === true && page.data.detail.statusText === '待处理', '详情弹层或状态错误');
page.closeRecord();
assert(page.data.showRecordDetail === false, '详情未关闭');
console.log('PAGE OK: 预填 / 分类联动 / 提交切页 / 记录详情 / 弹层关闭');

// ---- 4) WXML 兼容性：无三元/比较/函数调用 ----
const files = [
    'pages/feedback/feedback.wxml',
    'pages/profile/profile.wxml',
    'pages/chat/chat.wxml',
    'pages/job-detail/job-detail.wxml',
    'pages/company/company.wxml'
];
files.forEach(rel => {
    const src = read(rel);
    assert(!/\{\{[^}]*\?[^}]*:/.test(src), rel + ' 出现三元表达式');
    assert(!/\{\{[^}]*\(/.test(src), rel + ' 出现函数调用');
});
assert(read('pages/feedback/feedback.wxml').indexOf('chooseImages') >= 0, '反馈页缺少图片上传绑定');
console.log('WXML OK: 无三元/函数调用，图片上传绑定齐全');

// ---- 5) 入口：双身份我的页 + 聊天 + 职位 + 企业 ----
[['u_seeker', '求职者'], ['u_recruiter', '招聘者']].forEach(pair => {
    d.logout();
    d.loginDemo(pair[0]);
    const p = loadPage('../pages/profile/profile.js');
    p.onShow();
    const texts = p.data.menuGroups.reduce((all, g) => all.concat(g.items), []).map(i => i.text + '|' + (i.path || i.route || '')).join(',');
    assert(texts.indexOf('客服 / 反馈 / 举报') >= 0 && texts.indexOf('/pages/feedback/feedback') >= 0, pair[1] + '我的页缺少反馈入口');
    assert(texts.indexOf('route: undefined') < 0, pair[1] + '反馈入口仍是占位 route');
});
const appJson = JSON.parse(read('app.json'));
assert(__registeredPages(appJson).indexOf('pages/feedback/feedback') >= 0, 'feedback 页未注册');
const profileSrc = read('pages/profile/profile.js');
assert(profileSrc.indexOf('请通过公众平台留言') < 0, '我的页仍有反馈占位提示');
const chatSrc = read('pages/chat/chat.js');
assert(chatSrc.indexOf('已收到反馈，平台会尽快处理') < 0, '聊天页仍有举报占位提示');
assert(chatSrc.indexOf('/pages/feedback/feedback?type=report') >= 0, '聊天举报未跳转举报页');
assert(read('pages/chat/chat.wxml').indexOf('peer-report') >= 0, '求职者聊天页缺少举报入口');
assert(read('pages/job-detail/job-detail.js').indexOf('reportJob') >= 0, '职位详情缺少举报方法');
assert(read('pages/company/company.js').indexOf('reportCompany') >= 0, '企业页缺少举报方法');
console.log('ENTRIES OK: 双身份我的页 / 聊天 / 职位 / 企业 举报入口齐全');

console.log('\nALL PASS: 客服反馈与违规举报完整闭环');

}

main().catch(function (e) {
  console.error("FAIL:", e.message);
  process.exit(1);
});
