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
// 验证：发布/编辑职位快捷选项、保存按钮文字居中、招聘者「看简历」进入独立候选人简历页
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
    pageScrollTo: () => {},
    createSelectorQuery: () => ({
        select: () => ({ boundingClientRect: function () { return this; } }),
        selectViewport: () => ({ scrollOffset: function () { return this; } }),
        exec: cb => cb([{ top: 0 }, { scrollTop: 0 }])
    }),
    setNavigationBarTitle: () => {},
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
const appJson = JSON.parse(read('app.json'));
const d = require('../utils/data.js');
d.ensureSeed();

// ---- 1) 编辑职位保存按钮文字垂直居中 ----
const editCss = read('pages/edit-job/edit-job.wxss');
const btnBlock = editCss.slice(editCss.indexOf('.submit-btn {'), editCss.indexOf('.submit-btn {') + 320);
assert(/display:\s*flex/.test(btnBlock) && /align-items:\s*center/.test(btnBlock)
    && /justify-content:\s*center/.test(btnBlock), '编辑页保存按钮未用 flex 居中');
assert(/padding:\s*0/.test(btnBlock) && /line-height:\s*88rpx/.test(btnBlock), '编辑页按钮未清除默认 padding 或未固定行高');
console.log('BUTTON OK: 保存修改按钮文字居中');

// ---- 2) 点表单字段弹出列表选择 ----
d.loginDemo('u_recruiter');
const postWxml = read('pages/post-job/post-job.wxml');
const editWxml = read('pages/edit-job/edit-job.wxml');
assert(postWxml.indexOf('quick-panel') < 0 && editWxml.indexOf('quick-panel') < 0, '旧的顶部快捷面板未移除');
assert(postWxml.indexOf('bindtap="openOptionSheet"') >= 0, '发布页缺少字段点击弹层');
assert(postWxml.indexOf('bindtap="chooseOption"') >= 0, '发布页缺少列表选项点击');
assert(postWxml.indexOf('class="option-mask"') >= 0 && postWxml.indexOf('class="option-sheet"') >= 0, '发布页缺少底部弹层结构');
assert(postWxml.indexOf('class="option-sheet-hint"') >= 0, '发布页缺少滚动提示');
assert(/\.option-sheet-list\s*\{[^}]*flex-shrink:\s*0/.test(read('pages/post-job/post-job.wxss')), '发布页 scroll-view 未防压缩');
assert(postWxml.indexOf('data-field="education"') >= 0, '发布页学历字段不可点');
assert(postWxml.indexOf('data-field="experience"') >= 0, '发布页经验字段不可点');
assert(postWxml.indexOf('data-field="salary"') >= 0 && postWxml.indexOf('bindtap="goSalaryPicker"') >= 0, '发布页薪资字段未跳自定义页');
assert(postWxml.indexOf('bindtap="goDatePicker"') >= 0, '发布页截止日期未跳日历页');
assert(postWxml.indexOf('bindtap="goSkillPicker"') >= 0, '发布页技术方向未跳独立选择页');
assert(editWxml.indexOf('bindtap="goSalaryPicker"') >= 0, '编辑页薪资字段未跳自定义页');
assert(editWxml.indexOf('bindtap="goDatePicker"') >= 0, '编辑页截止日期未跳日历页');
assert(editWxml.indexOf('bindtap="goSkillPicker"') >= 0, '编辑页技术方向未跳独立选择页');
assert(editWxml.indexOf('bindtap="goCityPicker"') >= 0, '编辑页城市字段未跳独立选择页');

const post = loadPage('../pages/post-job/post-job.js');
post.onLoad();
tap(post, 'openOptionSheet', { field: 'education' });
assert(post.data.showOptionSheet === true && post.data.sheetTitle === '选择学历要求', '学历弹层未打开');
const eduLabels = post.data.sheetOptions.map(o => o.label);
['不限', '大专', '本科', '硕士', '博士'].forEach(label => {
    assert(eduLabels.indexOf(label) >= 0, '学历列表缺少：' + label);
});
tap(post, 'chooseOption', { value: '本科' });
assert(post.data.form.education === '本科' && post.data.showOptionSheet === false, '选择学历未填入或弹层未关闭');
tap(post, 'openOptionSheet', { field: 'settlement' });
assert(post.data.sheetOptions.length >= 4, '结算方式选项过少');
tap(post, 'closeOptionSheet', {});
post.goSalaryPicker();
assert(navigations.some(u => u.indexOf('/pages/salary-picker/salary-picker') >= 0), '薪资未跳自定义页');
post.applySalaryPick('7.5-12K');
assert(post.data.form.salary === '7.5-12K', '自定义薪资未填入表单');
post.goDatePicker();
assert(navigations.some(u => u.indexOf('/pages/date-picker/date-picker') >= 0), '截止日期未跳日历页');
post.applyDatePick('2027-05-20');
assert(post.data.form.deadline === '2027-05-20', '日历日期未填入表单');
// 城市改走独立选择页
post.goCityPicker();
assert(navigations.some(u => u.indexOf('/pages/city-picker/city-picker') >= 0), '城市未跳独立选择页');
post.applyCityPick('深圳');
assert(post.data.form.city === '深圳', '城市回填未生效');
// 招聘人数改回手动输入，不再是选择列表
assert(postWxml.indexOf('data-field="headcount"') >= 0 && postWxml.indexOf('type="number"') >= 0, '招聘人数未改为手动输入');
post.handleInput({ currentTarget: { dataset: { field: 'headcount' } }, detail: { value: '3' } });
assert(post.data.form.headcount === '3', '招聘人数手动输入未生效');
post.goSkillPicker();
assert(navigations.some(u => u.indexOf('/pages/skill-picker/skill-picker') >= 0), '技术方向未跳独立选择页');
post.applySkillPick('AI 与算法');
assert(post.data.form.skill === 'AI 与算法', '技术方向回填未生效');
tap(post, 'openOptionSheet', { field: 'education' });
tap(post, 'closeOptionSheet', {});
assert(post.data.showOptionSheet === false, '关闭弹层失败');

// 福利多选走独立页
assert(postWxml.indexOf('bindtap="goWelfarePicker"') >= 0, '发布页福利字段未跳独立选择页');
post.goWelfarePicker();
assert(navigations.some(u => u.indexOf('/pages/welfare-picker/welfare-picker') >= 0), '福利未跳独立选择页');
post.applyWelfarePick('五险一金、带薪年假');
assert(post.data.form.welfare === '五险一金、带薪年假', '福利回填未生效');

const edit = loadPage('../pages/edit-job/edit-job.js');
// 用真实职位初始化编辑页，验证已有值会被标记为选中
const mine = d.getMyJobs()[0];
edit.onLoad({ id: mine.id });
edit.goSalaryPicker();
edit.applySalaryPick('面议');
assert(edit.data.form.salary === '面议', '编辑页自定义薪资未填入');
edit.applyDatePick('长期有效');
assert(edit.data.form.deadline === '长期有效', '编辑页日历回填未生效');
edit.applySkillPick('安全与隐私');
assert(edit.data.form.skill === '安全与隐私', '编辑页技术方向回填未生效');
edit.applyCityPick('广州');
assert(edit.data.form.city === '广州', '编辑页城市回填未生效');
console.log('PICKER OK: 字段单选弹层 + 城市/福利独立页 + 自定义薪资/日历/技术方向回填');

// ---- 2b) 城市独立选择页：热门 + 字母分组 + 搜索 + 回填 ----
['js', 'wxml', 'wxss', 'json'].forEach(ext => {
    assert(fs.existsSync(path.join(root, 'pages/city-picker/city-picker.' + ext)), '城市选择页文件缺失：' + ext);
});
assert(__registeredPages(appJson).indexOf('pages/city-picker/city-picker') >= 0, '城市选择页未注册');
// 用模拟的前一页（带 applyCityPick）验证回填
const prevPage = { data: { form: { city: '' } }, applyCityPick: function (c) { this.data.form.city = c; } };
global.getCurrentPages = () => [prevPage, {}];
const cityPage = loadPage('../pages/city-picker/city-picker.js');
cityPage.onLoad({});
assert(cityPage.data.hotCities.length >= 10, '热门城市过少');
const hotNames = cityPage.data.hotCities.map(function (c) { return typeof c === 'string' ? c : c.name; });
['北京', '上海', '广州', '深圳'].forEach(c => assert(hotNames.indexOf(c) >= 0, '热门城市缺少：' + c));
assert(cityPage.data.groups.length >= 20, '字母分组过少');
const groupLetters = cityPage.data.groups.map(g => g.letter).join('');
['A', 'B', 'C', 'S', 'X', 'Z'].forEach(l => assert(groupLetters.indexOf(l) >= 0, '字母分组缺少：' + l));
assert(cityPage.data.letters.indexOf('A') >= 0, '右侧字母索引缺失');
cityPage.selectCity({ currentTarget: { dataset: { city: '杭州' } } });
assert(prevPage.data.form.city === '杭州' && navigations.some(u => u.indexOf('navigateBack') >= 0 || u === 'BACK'), '城市页回填/返回失败');
const cityWxml = read('pages/city-picker/city-picker.wxml');
['section-hot', 'letter-{{group.letter}}', 'bindtap="scrollToLetter"', 'bindinput="handleSearchInput"', 'bindtap="selectCity"'].forEach(token => {
    assert(cityWxml.indexOf(token) >= 0, '城市选择页结构缺少：' + token);
});
console.log('CITY PAGE OK: 热门 + 字母分组 + 搜索 + 索引 + 回填');

// ---- 2c) 福利多选独立页 ----
['js', 'wxml', 'wxss', 'json'].forEach(ext => {
    assert(fs.existsSync(path.join(root, 'pages/welfare-picker/welfare-picker.' + ext)), '福利选择页文件缺失：' + ext);
});
assert(__registeredPages(appJson).indexOf('pages/welfare-picker/welfare-picker') >= 0, '福利选择页未注册');
const welfarePrev = { data: { form: { welfare: '五险一金、餐补' } }, applyWelfarePick: function (v) { this.data.form.welfare = v; } };
global.getCurrentPages = () => [welfarePrev, {}];
const welfarePage = loadPage('../pages/welfare-picker/welfare-picker.js');
welfarePage.onLoad({});
assert(welfarePage.data.options.length >= 20, '福利选项过少');
assert(welfarePage.data.selectedCount === 2, '福利回显选中数不对');
assert(welfarePage.data.options.filter(o => o.selected).map(o => o.value).join('、') === '五险一金、餐补', '福利回显值不对');
welfarePage.toggleWelfare({ currentTarget: { dataset: { value: '弹性工作' } } });
assert(welfarePage.data.selectedCount === 3 && welfarePage.data.confirmText === '确定（3）', '福利多选切换异常');
welfarePage.toggleWelfare({ currentTarget: { dataset: { value: '五险一金' } } });
assert(welfarePage.data.selectedCount === 2, '福利取消选中异常');
welfarePage.confirmWelfare();
assert(welfarePrev.data.form.welfare === '餐补、弹性工作', '福利确定写回不对：' + welfarePrev.data.form.welfare);
const welfareWxml = read('pages/welfare-picker/welfare-picker.wxml');
['bindtap="toggleWelfare"', 'bindtap="confirmWelfare"', '{{confirmText}}'].forEach(token => {
    assert(welfareWxml.indexOf(token) >= 0, '福利选择页结构缺少：' + token);
});
assert(welfareWxml.indexOf('>') >= 0 && welfareWxml.indexOf('?') < 0, '福利页 WXML 不应含三元表达式');
console.log('WELFARE PAGE OK: 多选切换 + 回显 + 确定写回');

// ---- 2d) 自定义薪资独立页：两个空白区间 + 单位 + 面议 + 回写 ----
['js', 'wxml', 'wxss', 'json'].forEach(ext => {
    assert(fs.existsSync(path.join(root, 'pages/salary-picker/salary-picker.' + ext)), '薪资选择页文件缺失：' + ext);
});
assert(__registeredPages(appJson).indexOf('pages/salary-picker/salary-picker') >= 0, '薪资选择页未注册');
const salaryPrev = { data: { form: { salary: '8-15K' } }, applySalaryPick: function (v) { this.data.form.salary = v; } };
global.getCurrentPages = () => [salaryPrev, {}];
const salaryPage = loadPage('../pages/salary-picker/salary-picker.js');
salaryPage.onLoad();
assert(salaryPage.data.minValue === '8' && salaryPage.data.maxValue === '15' && salaryPage.data.resultText === '8-15K', '已有薪资回显失败');
salaryPage.handleMinInput({ detail: { value: '9' } });
salaryPage.handleMaxInput({ detail: { value: '16' } });
assert(salaryPage.data.resultText === '9-16K', '自定义薪资区间生成失败');
salaryPage.chooseUnit({ currentTarget: { dataset: { value: '万' } } });
assert(salaryPage.data.resultText === '9-16万', '薪资单位切换失败');
salaryPage.confirmSalary();
assert(salaryPrev.data.form.salary === '9-16万', '自定义薪资写回不对：' + salaryPrev.data.form.salary);
salaryPage.handleMinInput({ detail: { value: '20' } });
salaryPage.handleMaxInput({ detail: { value: '10' } });
salaryPage.confirmSalary();
assert(salaryPrev.data.form.salary === '9-16万', '最低高于最高时未拦截');
salaryPage.chooseNegotiable();
assert(salaryPrev.data.form.salary === '面议', '薪资面议快捷项写回失败');
const salaryWxml = read('pages/salary-picker/salary-picker.wxml');
['bindinput="handleMinInput"', 'bindinput="handleMaxInput"', 'bindtap="chooseUnit"', 'bindtap="chooseNegotiable"', 'bindtap="confirmSalary"'].forEach(token => {
    assert(salaryWxml.indexOf(token) >= 0, '薪资选择页结构缺少：' + token);
});
assert(salaryWxml.indexOf('?') < 0, '薪资页 WXML 不应含三元表达式');
console.log('SALARY PAGE OK: 两个自定义区间 + 单位 + 面议 + 校验回写');

// ---- 2e) 日历卡截止日期：月份切换 + 选日 + 长期有效 + 回写 ----
['js', 'wxml', 'wxss', 'json'].forEach(ext => {
    assert(fs.existsSync(path.join(root, 'pages/date-picker/date-picker.' + ext)), '日历选择页文件缺失：' + ext);
});
assert(__registeredPages(appJson).indexOf('pages/date-picker/date-picker') >= 0, '日历选择页未注册');
const datePrev = { data: { form: { deadline: '长期有效' } }, applyDatePick: function (v) { this.data.form.deadline = v; } };
global.getCurrentPages = () => [datePrev, {}];
const datePage = loadPage('../pages/date-picker/date-picker.js');
datePage.onLoad();
assert(datePage.data.selected === '长期有效' && datePage.data.weeks.length >= 4, '日历回显异常');
assert(datePage.data.weekdays.length === 7, '日历缺少星期表头');
datePage.selectToday();
assert(/^\d{4}-\d{2}-\d{2}$/.test(datePage.data.selected), '选择今天失败');
const beforeMonth = datePage.data.monthText;
datePage.nextMonth();
assert(datePage.data.monthText !== beforeMonth, '日历月份切换失败');
datePage.selectDay({ currentTarget: { dataset: { value: '2027-06-15' } } });
assert(datePage.data.selected === '2027-06-15', '日历选日期失败');
datePage.confirmDate();
assert(datePrev.data.form.deadline === '2027-06-15', '日历日期写回不对：' + datePrev.data.form.deadline);
datePage.selectDay({ currentTarget: { dataset: { value: '2020-01-01' } } });
assert(datePage.data.selected === '2027-06-15', '过去日期未被拦截');
datePage.selectLongTerm();
assert(datePrev.data.form.deadline === '长期有效', '日历长期有效写回失败');
const dateWxml = read('pages/date-picker/date-picker.wxml');
['bindtap="prevMonth"', 'bindtap="nextMonth"', 'bindtap="selectDay"', 'bindtap="selectLongTerm"', 'bindtap="confirmDate"'].forEach(token => {
    assert(dateWxml.indexOf(token) >= 0, '日历页结构缺少：' + token);
});
console.log('DATE PAGE OK: 日历卡选日 + 月份切换 + 长期有效 + 回写');

// ---- 2f) 技术方向独立页：16 个方向 + 搜索 + 单选回写 ----
['js', 'wxml', 'wxss', 'json'].forEach(ext => {
    assert(fs.existsSync(path.join(root, 'pages/skill-picker/skill-picker.' + ext)), '技术方向选择页文件缺失：' + ext);
});
assert(__registeredPages(appJson).indexOf('pages/skill-picker/skill-picker') >= 0, '技术方向选择页未注册');
assert(d.getSkills().length >= 16, '技术方向过少：' + d.getSkills().length);
const skillPrev = { data: { form: { skill: '应用开发' } }, applySkillPick: function (v) { this.data.form.skill = v; } };
global.getCurrentPages = () => [skillPrev, {}];
const skillPage = loadPage('../pages/skill-picker/skill-picker.js');
skillPage.onLoad();
assert(skillPage.data.totalCount >= 16, '技术方向页目录过少');
['ArkUI 与前端', 'AI 与算法', '车机与智能座舱', '安全与隐私'].forEach(name => {
    assert(skillPage.data.items.some(item => item.name === name), '技术方向缺少：' + name);
});
const checked = skillPage.data.items.filter(item => item.showCheck);
assert(checked.length === 1 && checked[0].name === '应用开发', '技术方向回显选中失败');
skillPage.handleSearchInput({ detail: { value: '算法' } });
assert(skillPage.data.items.some(item => item.name === 'AI 与算法'), '技术方向搜索失败');
skillPage.clearSearch();
skillPage.selectSkill({ currentTarget: { dataset: { value: 'AI 与算法' } } });
assert(skillPrev.data.form.skill === 'AI 与算法', '技术方向写回不对：' + skillPrev.data.form.skill);
console.log('SKILL PAGE OK: 16 个技术方向 + 搜索 + 单选回写');

// ---- 3) 招聘者「看简历」进入独立候选人简历页 ----
assert(__registeredPages(appJson).indexOf('pages/candidate-resume/candidate-resume') >= 0, '候选人简历页未注册');
['js', 'wxml', 'wxss', 'json'].forEach(ext => {
    assert(fs.existsSync(path.join(root, 'pages/candidate-resume/candidate-resume.' + ext)), '候选人简历页文件缺失：' + ext);
});
['pages/index/index.js', 'pages/pending-applications/pending-applications.js', 'pages/skills/skills.js'].forEach(rel => {
    assert(read(rel).indexOf('/pages/candidate-resume/candidate-resume?id=') >= 0, rel + ' 看简历未跳候选人简历页');
});
const received = d.getReceivedApplications();
assert(received.length > 0, '没有可查看的投递');
const target = received[0];
const page = loadPage('../pages/candidate-resume/candidate-resume.js');
page.onLoad({ id: target.id });
assert(page.data.name === (target.applicantName || '求职者'), '简历页候选人姓名不对');
assert(page.data.appId === target.id && page.data.appMeta.indexOf(target.jobTitle) >= 0, '简历页未显示投递岗位');
assert(page.data.intent && page.data.intent !== '', '简历页未展示求职意向');
assert(typeof page.data.showEducation === 'boolean' && typeof page.data.showWorks === 'boolean', '简历页经历字段未预计算');
const resumeWxml = read('pages/candidate-resume/candidate-resume.wxml');
['教育经历', '工作经历', '项目经历', '简历附件'].forEach(label => {
    assert(resumeWxml.indexOf(label) >= 0, '简历页缺少区块：' + label);
});
assert(resumeWxml.indexOf('global-toast-mask') >= 0, '简历页缺少全局轻提示结构');
console.log('RESUME OK: 看简历直达完整候选人简历（求职意向/经历/附件）');

console.log('ALL PASS: 快捷选项、按钮居中、候选人简历页完成');
