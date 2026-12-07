// 验证本轮五项产品完善：内容安全 / 账号注销 / 分包 / 举报处置后台 / 搜索历史与筛选保存
const fs = require('fs');
const path = require('path');
const store = {};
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
const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const exists = rel => fs.existsSync(path.join(root, rel));
const d = require('../utils/data.js');
d.ensureSeed();

async function main() {
    // ---- 1) 内容安全：本地词库拦截 + 云函数兜底 + 四个 UGC 入口接线 ----
    const security = require('../utils/content-security.js');
    assert(typeof security.check === 'function' && typeof security.checkAll === 'function', '内容安全模块缺少导出');
    const bad = await security.check('兼职刷单，日结佣金');
    assert(bad.pass === false && bad.source === 'local', '违规词未被本地拦截');
    const good = await security.check('招聘 OpenHarmony 系统工程师');
    assert(good.pass === true, '正常内容被误拦截');
    assert(exists('cloudfunctions/msgSecCheck/index.js') && exists('cloudfunctions/msgSecCheck/package.json'), 'msgSecCheck 云函数文件缺失');
    const projectCfg = JSON.parse(read('project.config.json'));
    assert(projectCfg.cloudfunctionRoot === 'cloudfunctions/', '未配置云函数根目录');
    ['pages/feedback/feedback.js', 'pages/post-job/post-job.js', 'pages/chat/chat.js', 'pages/resume/resume.js'].forEach(function (rel) {
        assert(read(rel).indexOf('content-security.js') >= 0, rel + ' 未接入内容安全');
    });
    console.log('SECURITY OK: 本地词库拦截 / 云函数兜底 / 四个 UGC 入口已接线');

    // ---- 2) 举报处置后台：跨账号索引 / 状态更新 / 职位下架 / 账号封禁 ----
    ['getAllFeedbacks', 'updateFeedback', 'adminSetJobStatus', 'setAccountBanned', 'isAccountBanned'].forEach(function (fn) {
        assert(typeof d[fn] === 'function', '数据层缺少 ' + fn);
    });
    const reporter = d.loginByPhone('13800008888', 'seeker');
    assert(reporter, '举报测试账号创建失败');
    const fb = d.submitFeedback({
        type: 'report', category: 'report_other', content: '测试举报内容，职位信息涉嫌违规',
        targetType: 'job', targetId: 'j001', targetName: '测试职位'
    });
    assert(fb && fb.userId === reporter.id, '举报提交失败或未记录提交人');
    const allFb = d.getAllFeedbacks();
    assert(allFb.some(function (x) { return x.id === fb.id; }), '平台侧无法读取举报');
    assert(d.updateFeedback(fb.id, { status: 'resolved', reply: '已核实处理' }), '举报状态更新失败');
    const myFb = d.getFeedbacks();
    assert(myFb.some(function (x) { return x.id === fb.id && x.status === 'resolved' && x.reply === '已核实处理'; }), '处理结果未同步给提交人');
    assert(d.adminSetJobStatus('j001', 'offline'), '平台侧下架职位失败');
    const bannedId = reporter.id;
    assert(d.setAccountBanned(bannedId, true) && d.isAccountBanned(bannedId), '账号封禁状态未生效');
    assert(d.loginByPhone('13800008888', 'seeker') === null, '封禁账号仍可登录');
    assert(exists('pages/report-admin/report-admin.js') && exists('pages/report-admin/report-admin.wxml') &&
        exists('pages/report-admin/report-admin.wxss') && exists('pages/report-admin/report-admin.json'), '举报后台页面文件缺失');
    assert(read('pages/feedback/feedback.js').indexOf('goAdmin') >= 0, '反馈页缺少管理端入口方法');
    assert(read('pages/feedback/feedback.wxml').indexOf('admin-entry') >= 0, '反馈页缺少管理端入口按钮');
    console.log('ADMIN OK: 跨账号举报读取 / 处置同步 / 职位下架 / 账号封禁');

    // ---- 3) 账号注销：数据清除 + 账号删除 + 退出登录 ----
    assert(typeof d.deleteAccount === 'function', '数据层缺少 deleteAccount');
    const victim = d.loginByPhone('13700009999', 'seeker');
    assert(victim, '注销测试账号创建失败');
    d.addSearchHistory('注销前历史');
    d.saveJobFilter({ type: 'social', skill: 'all', keyword: '注销前条件' });
    assert(d.getSearchHistory().length > 0, '注销前搜索历史为空');
    assert(d.deleteAccount() === true, '注销失败');
    assert(!d.isLoggedIn(), '注销后仍处于登录态');
    assert(d.getAccounts().some(function (a) { return a.id === victim.id; }) === false, '注销后账号仍存在');
    assert(d.getSearchHistory().length === 0, '注销后搜索历史未清除');
    const privacyJs = read('pages/privacy-settings/privacy-settings.js');
    const privacyWxml = read('pages/privacy-settings/privacy-settings.wxml');
    assert(privacyJs.indexOf('confirmDeleteAccount') >= 0, '隐私设置页缺少注销方法');
    assert(privacyWxml.indexOf('showDeleteConfirm') >= 0, '隐私设置页缺少注销确认弹层');
    assert(privacyWxml.indexOf('账号管理') >= 0, '隐私设置页缺少账号管理分区');
    assert(read('pages/profile/profile.wxml').indexOf('delete-account-btn') < 0, '我的页仍保留独立注销入口');
    console.log('ACCOUNT OK: 注销清除个人数据 / 删除账号 / 退出登录');

    // ---- 4) 页面注册：AI 与工具页面都已从分包移回主包，避免分包下载失败导致入口打不开 ----
    const appJson = JSON.parse(read('app.json'));
    const subs = appJson.subPackages || [];
    assert(subs.filter(function (s) { return s.root === 'pkg-ai'; }).length === 0, 'pkg-ai 分包应已移除');
    assert(subs.filter(function (s) { return s.root === 'pkg-tools'; }).length === 0, 'pkg-tools 分包应已移除');
    const mainPages = [
        'pages/ai-assistant/ai-assistant', 'pages/ai-resume/ai-resume', 'pages/job-match/job-match',
        'pages/city-picker/city-picker', 'pages/welfare-picker/welfare-picker', 'pages/salary-picker/salary-picker',
        'pages/date-picker/date-picker', 'pages/skill-picker/skill-picker', 'pages/agreement/agreement',
        'pages/about/about', 'pages/privacy-settings/privacy-settings',
        'pages/notification-settings/notification-settings', 'pages/greeting/greeting'
    ];
    mainPages.forEach(function (rel) {
        assert(appJson.pages.indexOf(rel) >= 0, '页面未注册到主包：' + rel);
        ['js', 'wxml', 'wxss', 'json'].forEach(function (ext) {
            assert(exists(rel + '.' + ext), rel + '.' + ext + ' 缺失');
        });
    });
    assert(appJson.pages.indexOf('pages/report-admin/report-admin') >= 0, '举报后台未注册');
    console.log('PAGES OK: 主包 ' + appJson.pages.length + ' 页 / 分包 0 个（全部页面在主包）');

    // ---- 5) 搜索历史、热词与筛选条件保存 ----
    ['getHotKeywords', 'getSearchHistory', 'addSearchHistory', 'clearSearchHistory', 'getJobFilter', 'saveJobFilter'].forEach(function (fn) {
        assert(typeof d[fn] === 'function', '数据层缺少 ' + fn);
    });
    assert(d.getHotKeywords().length >= 5, '热词数量不足');
    const searchUser = d.loginByPhone('13600007777', 'seeker');
    assert(searchUser, '搜索测试账号创建失败');
    d.clearSearchHistory();
    d.addSearchHistory('鸿蒙');
    d.addSearchHistory('ArkTS');
    d.addSearchHistory('鸿蒙');
    assert(d.getSearchHistory().length === 2 && d.getSearchHistory()[0] === '鸿蒙', '搜索历史去重或排序异常');
    for (let i = 0; i < 12; i += 1) d.addSearchHistory('关键词' + i);
    assert(d.getSearchHistory().length <= 10, '搜索历史未限制条数');
    d.saveJobFilter({ type: 'campus', skill: 'all', keyword: '校招' });
    assert(d.getJobFilter().type === 'campus' && d.getJobFilter().keyword === '校招', '筛选条件未保存');
    const searchJs = read('pages/search/search.js');
    const searchWxml = read('pages/search/search.wxml');
    assert(searchJs.indexOf('clearHistory') >= 0 && searchWxml.indexOf('searchHistory') >= 0, '搜索页未接线历史');
    assert(read('pages/jobs/jobs.js').indexOf('saveFilter') >= 0, '找职位页未保存筛选条件');
    const jobsPage = loadPage('../pages/jobs/jobs.js');
    jobsPage.onLoad({});
    assert(jobsPage.data.type === 'campus', '找职位页未恢复已保存的筛选条件');
    console.log('SEARCH OK: 热词 / 历史去重与上限 / 筛选条件恢复');

    console.log('PRODUCT COMPLETION ALL PASS');
}

main().catch(function (error) {
    console.error('FAIL:', error.message);
    process.exit(1);
});
