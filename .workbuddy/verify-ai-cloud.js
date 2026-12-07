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
// 验证：WorkBuddy 免密钥大模型接入 —— 云配置、SDK 初始化、脱敏、模型调用、页面接线、降级
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
function read(rel) { return fs.readFileSync(path.join(root, rel), 'utf8'); }
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function contains(src, text, msg) { assert(src.indexOf(text) >= 0, msg); }

// ---- 1) 云配置与客户端 ----
const cfg = require('../utils/cloud-config.js');
assert(cfg.endpoint && cfg.endpoint.indexOf('http') === 0, 'cloud-config 缺少 endpoint');
assert(cfg.publishableKey && cfg.publishableKey.indexOf('wbpk_') === 0, 'cloud-config 缺少 publishableKey');
assert(!/sk-|api[_-]?key\s*[:=]\s*['"][^'"]+/.test(read('utils/cloud-config.js')), '前端配置里出现了长期密钥');

const llmCloud = require('../utils/llm-cloud.js');
assert(typeof llmCloud.getClient === 'function' && typeof llmCloud.isAvailable === 'function', 'llm-cloud 导出不完整');
// node 环境无 wx，应返回不可用而不是抛异常
assert(llmCloud.isAvailable() === false, 'node 环境不应报告 AI 可用');
assert(!!llmCloud.getInitError(), '初始化失败应留下明确原因');
const llmSrc = read('utils/llm-cloud.js');
contains(llmSrc, 'createMiniProgramWorkBuddyCloud', '未使用官方小程序 SDK 工厂');
contains(llmSrc, 'createDiagnosticWx', '未接入云请求诊断');
contains(llmSrc, 'config.endpoint', 'endpoint 未来自 publicConfig');
contains(llmSrc, 'config.publishableKey', 'publishableKey 未来自 publicConfig');
console.log('CLOUD OK: publicConfig 初始化 + 失败降级');

// ---- 2) AI 服务层纯函数 ----
const aiCloud = require('../utils/ai-cloud.js');
const masked = aiCloud.sanitize('联系 13800138000 或 a.b@test.com，文件 wxfile://tmp/x.pdf');
assert(masked.indexOf('13800138000') < 0, '手机号未脱敏');
assert(masked.indexOf('a.b@test.com') < 0, '邮箱未脱敏');
assert(masked.indexOf('wxfile://tmp/x.pdf') < 0, '附件路径未脱敏');
assert(masked.indexOf('[手机号已隐藏]') >= 0 && masked.indexOf('[邮箱已隐藏]') >= 0, '脱敏占位符缺失');

assert(aiCloud.parseJsonObject('```\n{"score":88}\n```').score === 88, 'JSON 解析失败');
assert(aiCloud.parseJsonObject('no json') === null, '非 JSON 应返回 null');
const quotaErr = aiCloud.errorInfo({ code: 'quota_exhausted', message: 'q' });
assert(quotaErr.friendly.indexOf('额度') >= 0, '额度错误未转中文提示');
const authErr = aiCloud.errorInfo({ code: 'auth_denied' });
assert(authErr.friendly.indexOf('域名') >= 0, '授权错误未提示域名配置');

const brief = aiCloud.resumeBrief({
    name: '张三', phone: '13800138000', email: 'a@b.com', intent: '鸿蒙开发', city: '深圳',
    skills: ['ArkTS'], attachments: [{ path: 'wxfile://tmp/a.pdf' }],
    works: [{ company: '某公司', role: '工程师', desc: '做适配' }]
});
assert(brief.phone === undefined && brief.email === undefined, '简历精简视图泄漏联系方式');
assert(brief.attachments === undefined, '简历精简视图泄漏附件');
assert(brief.intent === '鸿蒙开发' && brief.skills[0] === 'ArkTS', '简历精简视图丢失能力信息');
const jobBrief = aiCloud.jobBrief({ title: 'HarmonyOS 工程师', city: '深圳', tags: ['ArkTS'] });
assert(jobBrief.title === 'HarmonyOS 工程师' && jobBrief.tags.length === 1, '岗位精简视图异常');
console.log('AI SRV OK: 脱敏 / JSON 解析 / 错误映射 / 精简视图');

// ---- 3) 调用契约：每条 create 都必须有 system、stream:true、模型来自列表 ----
const src = read('utils/ai-cloud.js');
const createCount = (src.match(/chat\.completions\.create\(/g) || []).length;
assert(createCount === 1, 'chat.completions.create 调用点数量异常：' + createCount);
assert(src.indexOf("{ role: 'system', content: sanitize(opts.system") >= 0, 'messages[0] 不是 system 消息');
assert(src.indexOf('stream: true') >= 0, '未强制 stream:true');
assert(src.indexOf('response_format') >= 0, '缺少结构化输出支持');
assert(src.indexOf('models.list()') >= 0, '未从模型目录选取模型');
assert(!/model:\s*['"][a-z0-9-]+['"]/.test(src), '硬编码了模型 ID');
assert(src.indexOf('for await (const chunk of stream)') >= 0, '未收集流式响应');
assert(src.indexOf("code.indexOf('quota_')") >= 0, '未处理额度错误');
console.log('CONTRACT OK: system 首位 + 流式收集 + 模型目录 + 错误分支');

// ---- 4) 真实模型调用（node 直连 SDK，验证端到端）----
const { createWorkBuddyCloud } = require('@tencent-ai/workbuddy-cloud-sdk');
const cloud = createWorkBuddyCloud({ endpoint: cfg.endpoint, publishableKey: cfg.publishableKey });

async function liveTest() {
    const models = await cloud.llm.models.list();
    assert(models.length > 0, '模型列表为空');
    const usable = models.filter(m => m.disabled !== true && m.enabled !== false && m.id);
    assert(usable.length > 0, '没有可用模型');
    let out = '';
    const stream = cloud.llm.chat.completions.create({
        model: usable[0].id,
        messages: [
            { role: 'system', content: '你是招聘助手，只输出 JSON。' },
            { role: 'user', content: '返回 {"ok":true}' }
        ],
        stream: true,
        response_format: { type: 'json_object' }
    });
    for await (const chunk of stream) {
        const delta = chunk && chunk.choices && chunk.choices[0] && chunk.choices[0].delta;
        if (delta && delta.content) out += delta.content;
    }
    const parsed = aiCloud.parseJsonObject(out);
    assert(parsed && parsed.ok === true, '模型未返回预期 JSON：' + out.slice(0, 120));
    console.log('LIVE OK: 模型 ' + usable[0].id + ' 返回 ' + out.slice(0, 60));
}

// ---- 5) 页面接线 ----
function pageRoot(p) {
    // AI 页面已从 pkg-ai 分包移回主包，统一放在 pages 下。
    return 'pages';
}
function pageJs(p) { return read(pageRoot(p) + '/' + p + '/' + p + '.js'); }
function pageWxml(p) { return read(pageRoot(p) + '/' + p + '/' + p + '.wxml'); }

const aiResumeJs = pageJs('ai-resume');
const aiResumeWxml = pageWxml('ai-resume');
contains(aiResumeJs, "require('../../utils/ai-cloud.js')", '简历页未引入 AI 云服务');
contains(aiResumeJs, 'async deepAnalyze', '简历页缺少 AI 深度诊断方法');
contains(aiResumeJs, 'applyAiIntro', '简历页缺少采纳 AI 自评方法');
contains(aiResumeWxml, 'bindtap="deepAnalyze"', '简历页缺少 AI 诊断按钮');
contains(aiResumeWxml, 'aiSourceText', '简历页未标注 AI 来源');
assert(aiResumeWxml.indexOf('{{item.aiOpen ?') < 0, '简历页出现复杂三元表达式');

const jobMatchJs = pageJs('job-match');
const jobMatchWxml = pageWxml('job-match');
contains(jobMatchJs, "require('../../utils/ai-cloud.js')", '匹配页未引入 AI 云服务');
contains(jobMatchJs, 'async toggleAi', '匹配页缺少 AI 解读方法');
contains(jobMatchJs, 'aiToggleText', '匹配页未预计算按钮文案');
contains(jobMatchWxml, 'catchtap="toggleAi"', '匹配页缺少 AI 解读入口');
assert(jobMatchWxml.indexOf('{{item.aiOpen ?') < 0, '匹配页出现复杂三元表达式');

const assistantJs = pageJs('ai-assistant');
const assistantWxml = pageWxml('ai-assistant');
contains(assistantJs, 'aiCloud.chat', 'AI 助手未接入大模型');
contains(assistantJs, 'aiLocal.localAnswer', 'AI 助手失败时未回退本地规则');
contains(src, 'history.slice(-6)', '服务层未限制对话历史长度');
const localAnswer = require('../utils/ai.js').localAnswer;
assert(typeof localAnswer === 'function', '本地问答兜底函数未导出');
assert(localAnswer('怎么写一段吸引人的自我评价', { skills: ['ArkTS'] }).length > 20, '自问自答兜底为空');
assert(localAnswer('鸿蒙开发者面试常问哪些问题', {}).indexOf('ArkTS') >= 0, '面试问题兜底内容异常');
assert(localAnswer('随便问一个没见过的奇怪问题', {}).length > 20, '兜底默认回复为空');
contains(assistantWxml, 'bindconfirm="send"', 'AI 助手输入框未接发送');
contains(assistantWxml, 'class="global-toast-mask"', 'AI 助手缺少全局轻提示结构');

const candidateJs = pageJs('candidate-resume');
const candidateWxml = pageWxml('candidate-resume');
contains(candidateJs, 'aiCloud.interviewPrep', '候选人页未接入 AI 面试建议');
contains(candidateJs, 'this.aiContext', '候选人页未暂存 AI 上下文');
contains(candidateWxml, 'bindtap="aiPrep"', '候选人页缺少 AI 面试建议按钮');

const appJson = JSON.parse(read('app.json'));
assert(__registeredPages(appJson).indexOf('pages/ai-assistant/ai-assistant') >= 0, 'AI 助手页未注册');
const profileJs = pageJs('profile');
contains(profileJs, "/pages/ai-assistant/ai-assistant", '我的页缺少 AI 助手入口');
contains(profileJs, "/pages/ai-resume/ai-resume", '我的页缺少 AI 简历优化入口');
console.log('PAGES OK: 简历 / 匹配 / 助手 / 招聘端接线完整');

// ---- 6) 隐私清单覆盖新增能力 ----
const manifestPath = path.join(root, '.wbapp_ygLpD4v5SRSgXMay54G9ZR.privacy.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const keys = manifest.map(item => Object.keys(item)[0]);
['ChooseLocation', 'Clipboard', 'MessageFile', 'EXUserPublishContent'].forEach(key => {
    assert(keys.indexOf(key) >= 0, '隐私清单缺少 ' + key);
});
console.log('PRIVACY OK: ' + keys.join(' / '));

liveTest().then(() => {
    console.log('AI CLOUD VERIFY PASS');
}).catch(error => {
    console.error('AI CLOUD VERIFY FAIL:', error.message);
    process.exit(1);
});
