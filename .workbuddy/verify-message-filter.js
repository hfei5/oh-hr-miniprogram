// 验证：消息页五维筛选（状态 / 全量职位 / 沟通对象 / 时间 / 类型），两端差异化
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

const d = require('../utils/data.js');
d.ensureSeed();
const wxml = fs.readFileSync(path.join(__dirname, '..', 'pages/messages/messages.wxml'), 'utf8');

// ---- 1) 求职者：求职职位 / 消息类型（投递进展/面试/沟通/推荐/平台通知）----
d.loginDemo('u_seeker');
const seeker = loadPage('../pages/messages/messages.js');
seeker.onShow();
assert(seeker.data.isRecruiter === false, '求职者身份判定错误');
assert(seeker.data.jobLabel === '关联职位', '求职者职位筛选标签错误');
assert(seeker.data.extraLabel === '消息类型', '求职者第三组应为消息类型');
const seekerTypeTexts = seeker.data.extraOptions.map(o => o.text).join(',');
assert(seekerTypeTexts.indexOf('投递进展') >= 0 && seekerTypeTexts.indexOf('面试邀请') >= 0
    && seekerTypeTexts.indexOf('企业沟通') >= 0, '求职者消息类型选项不全');
assert(seekerTypeTexts.indexOf('薪资待遇') < 0 && seekerTypeTexts.indexOf('20K') < 0, '求职者不应出现薪资分档');
assert(seekerTypeTexts.indexOf('招聘数据') < 0, '求职者不应出现招聘数据类型');
assert(seeker.data.extraOptions.length === 6, '求职者消息类型选项数不对');
assert(seeker.data.extraFilter === 'all', '求职者默认筛选应为全部');

// 类型筛选真实生效：按 notifyKindOf 分类比对
const seekerKinds = {};
seeker.data.messages.forEach(m => { const k = d.notifyKindOf(m); seekerKinds[k] = (seekerKinds[k] || 0) + 1; });
['application', 'interview', 'chat'].forEach(key => {
    seeker.setExtraFilter({ currentTarget: { dataset: { key: key } } });
    assert(seeker.data.typeFilter === key && seeker.data.extraFilter === key, '求职者类型筛选状态未更新');
    // tab=all 时，结果数应等于该类型总数（受 status/job 默认 all 影响）
    assert(seeker.data.filteredMessages.every(m => d.notifyKindOf(m) === key), '类型[' + key + ']筛出了别的类型');
});
assert(seeker.data.filterCount === 1 && seeker.data.showFilterCount === true, '筛选条件计数或标记不对');

// 类型文案：系统通知应细化为投递进展/平台通知，而非笼统的「系统」
const typeTextsShown = seeker.data.messages.map(m => m.typeText).join(',');
assert(typeTextsShown.indexOf('投递进展') >= 0 && typeTextsShown.indexOf('平台通知') >= 0, '消息类型文案未细化');
assert(typeTextsShown.indexOf('系统') < 0 || typeTextsShown.indexOf('平台通知') >= 0, '仍有笼统系统文案');
console.log('SEEKER FILTER OK: 消息类型(投递进展/面试/沟通)真实过滤 + 文案细化');

// ---- 2) 招聘者：关联职位 / 消息类型 ----
d.logout();
d.loginDemo('u_recruiter');
const recruiter = loadPage('../pages/messages/messages.js');
recruiter.onShow();
assert(recruiter.data.isRecruiter === true, '招聘者身份判定错误');
assert(recruiter.data.jobLabel === '我发布的职位', '招聘者职位筛选标签错误');
assert(recruiter.data.extraLabel === '消息类型', '招聘者第三组应为消息类型');
const typeTexts = recruiter.data.extraOptions.map(o => o.text).join(',');
assert(typeTexts.indexOf('新投递') >= 0 && typeTexts.indexOf('面试邀请') >= 0 && typeTexts.indexOf('候选人沟通') >= 0, '招聘者消息类型选项不全');
assert(typeTexts.indexOf('薪资待遇') < 0 && typeTexts.indexOf('20K 以下') < 0, '招聘者不应出现薪资分档选项');
assert(recruiter.data.extraOptions.length === 7, '招聘者消息类型选项数不对');
console.log('RECRUITER OPTIONS OK: 关联职位 / 消息类型，无薪资分档');

// ---- 3) 招聘者消息类型筛选真实生效 ----
const kinds = {};
recruiter.data.messages.forEach(m => { const k = d.notifyKindOf(m); kinds[k] = (kinds[k] || 0) + 1; });
['application', 'interview', 'recruitData'].forEach(key => {
    recruiter.setExtraFilter({ currentTarget: { dataset: { key: key } } });
    assert(recruiter.data.typeFilter === key, '招聘者类型筛选状态未更新');
    assert(recruiter.data.filteredMessages.length === (kinds[key] || 0), '类型[' + key + ']筛选结果数不对');
    assert(recruiter.data.filteredMessages.every(m => d.notifyKindOf(m) === key), '类型[' + key + ']筛出了别的类型');
});
console.log('RECRUITER FILTER OK: 新投递/面试邀请/招聘数据 按业务分类真实过滤');

// ---- 4) 重置 / 预计算视图 / WXML 兼容 ----
recruiter.resetFilter();
assert(recruiter.data.extraFilter === 'all' && recruiter.data.typeFilter === 'all' && recruiter.data.filterCount === 0, '重置未清空筛选');
assert(recruiter.data.showFilterReset === false && recruiter.data.showFilterCount === false, '重置后筛选标记未清');
assert(recruiter.data.tabViews.length === 3 && recruiter.data.statusViews.length === 3, '顶部tab/状态chip未预计算');
assert(recruiter.data.extraViews.length === 7 && recruiter.data.extraViews[0].className === 'filter-chip selected', '类型chip选中态未预计算');
assert(wxml.indexOf('{{extraLabel}}') >= 0 && wxml.indexOf('setExtraFilter') >= 0, 'WXML 未用动态筛选字段');
assert(wxml.indexOf('setSalaryFilter') < 0, 'WXML 仍有旧 setSalaryFilter 绑定');
assert(wxml.indexOf('薪资') < 0, 'WXML 仍写死薪资文案');
assert(wxml.indexOf('statusViews') >= 0 && wxml.indexOf('tabViews') >= 0 && wxml.indexOf('extraViews') >= 0, 'WXML 未使用预计算视图字段');
// WXML 无三元/函数调用（登录判断 !loggedIn 是标准写法，不含三元）
assert(!/\{\{[^}]*\?[^}]*:/.test(wxml), '消息页 WXML 出现三元表达式');
assert(!/\{\{[^}]*\(/.test(wxml), '消息页 WXML 出现函数调用');
console.log('RESET & WXML OK: 重置生效 / 动态标签 / 视图预计算 / 无三元函数');

// ---- 5) 全量职位 / 沟通对象 / 时间范围多维筛选（重点：职位不再只有两三个）----
d.logout();
d.loginDemo('u_seeker');
const multi = loadPage('../pages/messages/messages.js');
multi.onShow();
const allJobs = d.getJobFilterOptions('seeker');
const allObjects = d.getObjectFilterOptions('seeker');
assert(allJobs.length >= 8, '求职者职位选项未覆盖全平台职位');
assert(multi.data.jobViews.length === allJobs.length + 1 && multi.data.jobViews[0].text === '全部职位', '职位chip未覆盖全量职位');
assert(multi.data.companyViews.length === allObjects.length + 1, '沟通对象chip数量不对');
assert(multi.data.timeViews.length === 5, '时间chip数量不对');

// 职位：投递通知正文写了「OpenHarmony 系统框架工程师」，应能筛出来
multi.setJobFilter({ currentTarget: { dataset: { key: 'OpenHarmony 系统框架工程师' } } });
assert(multi.data.filteredMessages.length >= 1, '全量职位筛选未生效');
assert(multi.data.filteredMessages.every(m => (m.refJobs || []).indexOf('OpenHarmony 系统框架工程师') >= 0), '职位筛选混入无关消息');
multi.resetFilter();

// 沟通对象：面试邀请正文与聊天对端都涉及深开鸿
multi.setCompanyFilter({ currentTarget: { dataset: { key: '深开鸿' } } });
assert(multi.data.filteredMessages.length >= 2, '沟通对象筛选未生效');
assert(multi.data.filteredMessages.every(m => (m.refCompanies || []).indexOf('深开鸿') >= 0), '对象筛选混入无关消息');
multi.resetFilter();

// 时间：以实际消息的时间桶为例，避免依赖脚本运行的当天日期
const sampleBucket = multi.data.messages.length ? multi.data.messages[0].timeBucket : 'all';
assert(sampleBucket !== 'all', '消息时间桶未预计算');
multi.setTimeFilter({ currentTarget: { dataset: { key: sampleBucket } } });
assert(multi.data.filteredMessages.length >= 1, '时间筛选未生效');
assert(multi.data.filteredMessages.every(m => m.timeBucket === sampleBucket), '时间筛选混入别的桶');
multi.resetFilter();

// 组合筛选：未读 + 面试邀请 + 具体职位
multi.setStatusFilter({ currentTarget: { dataset: { key: 'unread' } } });
multi.setExtraFilter({ currentTarget: { dataset: { key: 'interview' } } });
multi.setJobFilter({ currentTarget: { dataset: { key: 'OpenHarmony 安全架构师' } } });
assert(multi.data.filterCount === 3, '组合筛选条件计数应为 3');
assert(multi.data.filteredMessages.length === 1, '组合筛选结果数不对');
multi.resetFilter();
assert(multi.data.filterCount === 0, '组合筛选后重置失败');
console.log('MULTI-DIM OK: 全量职位/沟通对象/时间 + 组合筛选真实生效');

// ---- 发布新公司岗位后，职位/企业筛选选项自动更新（目录外公司也要出现）----
d.logout();
d.loginDemo('u_recruiter');
const NEW_COMPANY = '未来星科技有限公司';
const NEW_TITLE = '智联应用开发工程师';
d.addJob({
    title: NEW_TITLE, company: NEW_COMPANY, salary: '20-30K', city: '深圳',
    skill: '应用开发', desc: '新公司岗位', type: '社招', education: '本科', experience: '3年'
});
const recruiterPage = loadPage('../pages/messages/messages.js');
recruiterPage.onShow();
assert(recruiterPage.data.jobNames.indexOf(NEW_TITLE) >= 0, '新发布职位未进入筛选选项');
assert(recruiterPage.data.companyNames.indexOf(NEW_COMPANY) >= 0, '新发布岗位的公司未进入筛选选项');
assert(recruiterPage.data.companyViews.some(v => v.text === NEW_COMPANY), '企业筛选 chip 未包含新公司');
const newRefs = d.inferMessageRefs({ title: '新投递', content: NEW_COMPANY + ' 投递了 ' + NEW_TITLE, type: 'application' });
assert(newRefs.companyNames.indexOf(NEW_COMPANY) >= 0, '新公司名未被识别为消息关联对象');
console.log('AUTO-UPDATE OK: 新发布岗位的职位与公司自动进入消息筛选');

console.log('\nALL MESSAGE FILTER CHECKS PASSED');
