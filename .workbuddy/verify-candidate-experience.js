// 验证本轮交互完善：注销入口 / 收藏候选人页 / 候选人管理点击与匹配度 /
// 简历索取 / 投递后继续沟通 / tabbar 适中尺寸
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
let pass = 0;
function ok(name) { pass += 1; console.log('OK ' + name); }

// ---- 1) 注销入口迁移到隐私设置的账号管理 ----
const privacyWxml = read('pages/privacy-settings/privacy-settings.wxml');
const privacyJs = read('pages/privacy-settings/privacy-settings.js');
const profileWxml = read('pages/profile/profile.wxml');
const profileJs = read('pages/profile/profile.js');
assert(privacyWxml.indexOf('账号管理') >= 0, '隐私设置页缺少账号管理分区');
assert(privacyWxml.indexOf('bindtap="requestDeleteAccount"') >= 0, '账号管理缺少注销入口');
assert(privacyWxml.indexOf('showDeleteConfirm') >= 0, '账号管理缺少注销二次确认');
assert(privacyJs.indexOf('confirmDeleteAccount') >= 0 && privacyJs.indexOf('data.deleteAccount()') >= 0, '隐私设置页未实现注销');
assert(privacyJs.indexOf('logout()') >= 0, '账号管理缺少退出登录');
assert(profileWxml.indexOf('delete-account-btn') < 0, '我的页仍保留注销入口');
assert(profileJs.indexOf('confirmDeleteAccount') < 0, '我的页仍保留注销逻辑');
assert(profileJs.indexOf('隐私设置 / 账号管理') >= 0, '求职者和招聘者都应能看到账号管理入口');
ok('注销/退出登录集中在隐私设置账号管理');

// ---- 2) 收藏候选人独立页与入口 ----
const appJson = JSON.parse(read('app.json'));
const registered = (appJson.pages || []).concat(
    (appJson.subPackages || []).reduce((acc, sub) => acc.concat((sub.pages || []).map(p => sub.root + '/' + p)), [])
);
assert(registered.indexOf('pages/favorite-candidates/favorite-candidates') >= 0, '收藏候选人页未注册');
const favJs = read('pages/favorite-candidates/favorite-candidates.js');
assert(favJs.indexOf('getFavoriteCandidateIds') >= 0 && favJs.indexOf('matchResumeToJob') >= 0, '收藏候选人页未读取收藏与人岗匹配度');
assert(favJs.indexOf('candidate-resume') >= 0 && favJs.indexOf('findOrCreateChat') >= 0, '收藏候选人页缺少查看简历/打招呼');
assert(read('pages/favorite-candidates/favorite-candidates.wxml').indexOf('wx:for="{{items}}"') >= 0, '收藏候选人页缺少列表');
assert(profileJs.indexOf('/pages/favorite-candidates/favorite-candidates') < 0, '招聘者我的页应移除收藏候选人入口（已收拢到工作台）');
assert(read('pages/skills/skills.js').indexOf('goFavoriteCandidates') >= 0, '候选人管理缺少收藏候选人入口');
ok('收藏候选人独立页与工作台入口');

// ---- 3) 候选人管理：整卡可点、返回按钮、列表直接显示匹配度 ----
const skillsJs = read('pages/skills/skills.js');
const skillsWxml = read('pages/skills/skills.wxml');
assert(/class="card app-card"[^>]*bindtap="openCandidate"/.test(skillsWxml), '候选人卡片未绑定点击打开简历');
assert(skillsWxml.indexOf('data-id="{{item.id}}"') >= 0, '候选人卡片未带投递 ID');
assert(skillsWxml.indexOf('back-bar') < 0 && skillsWxml.indexOf('back-arrow') < 0, '候选人管理仍在页面内自绘返回按钮，应使用系统导航栏返回箭头');
assert(skillsJs.indexOf("'/pages/candidate-resume/candidate-resume?id='") >= 0, '候选人卡片未跳完整简历');
assert(skillsJs.indexOf('matchResumeToJob') >= 0, '候选人管理未计算人岗匹配度');
assert(skillsJs.indexOf('matchScoreText: match') >= 0, '候选人管理未把匹配度写入列表');
assert(skillsWxml.indexOf('人岗匹配度') >= 0, '候选人管理列表未展示匹配度');
ok('候选人管理卡片点击/返回/匹配度');

// ---- 4) 简历索取：尊重隐私，由招聘者主动索要，求职者一键发 ----
const dataJs = read('utils/data.js');
const chatJs = read('pages/chat/chat.js');
const chatWxml = read('pages/chat/chat.wxml');
assert(dataJs.indexOf('if (message.resumeRequest === true) item.resumeRequest = true;') >= 0, '消息层未保存简历索要标记');
assert(chatJs.indexOf('requestResume()') >= 0 && chatJs.indexOf('resumeRequest: true') >= 0, '招聘者缺少索要简历实现');
assert(chatJs.indexOf('sendResumeFromRequest()') >= 0, '求职者缺少一键发简历实现');
assert(chatJs.indexOf('showResumeRequestButton') >= 0, '聊天消息未预计算索要按钮');
assert(chatWxml.indexOf('bindtap="requestResume"') >= 0, '招聘者工具条缺少索要简历按钮');
assert(chatWxml.indexOf('bindtap="sendResumeFromRequest"') >= 0, '求职者消息卡片缺少一键发简历');
assert(chatWxml.indexOf('showResumeRequestHint') >= 0, '招聘者侧缺少等待提示');
ok('招聘者索要简历 + 求职者一键发送');

// ---- 5) 投递后继续沟通 ----
const detailJs = read('pages/job-detail/job-detail.js');
const detailWxml = read('pages/job-detail/job-detail.wxml');
assert(detailJs.indexOf('continueChat()') >= 0 && detailWxml.indexOf('bindtap="continueChat"') >= 0, '投递后缺少继续沟通按钮');
assert(detailJs.indexOf('showContinueChat: applied') >= 0, '已投递职位未显示继续沟通');
assert(detailJs.indexOf('showApplySuccess: true') >= 0 && detailWxml.indexOf('apply-success-mask') >= 0, '投递成功反馈卡缺失');
assert(detailJs.indexOf('viewApplicationProgress()') >= 0, '投递成功卡缺少查看进度');
ok('投递后继续沟通与成功反馈');

// ---- 6) tabbar 尺寸适中 ----
const appWxss = read('app.wxss');
function rpx(block, prop) {
    const m = block.match(new RegExp(prop + ':\\s*(\\d+)rpx'));
    return m ? Number(m[1]) : 0;
}
const icon = appWxss.match(/\.cust-tabbar-icon\s*\{[^}]*\}/);
const bar = appWxss.match(/\.cust-tabbar\s*\{[^}]*\}/);
const page = appWxss.match(/\.tab-page\s*\{[^}]*\}/);
assert(icon && rpx(icon[0], 'width') >= 36 && rpx(icon[0], 'width') <= 80, 'tabbar 图标尺寸不适中');
assert(bar && rpx(bar[0], 'height') >= 120 && rpx(bar[0], 'height') <= 156, 'tabbar 栏高不适中');
assert(page && rpx(page[0], 'padding-bottom') >= 180, 'tab 页底部留白不足');
ok('tabbar 图标/栏高/留白适中');

console.log('CANDIDATE EXPERIENCE OK (' + pass + ' checks)');
