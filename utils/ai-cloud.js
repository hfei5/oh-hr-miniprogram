/**
 * WorkBuddy 免密钥大模型服务层。
 * - 只走云 SDK 的 cloud.llm，不在前端存放任何 API key。
 * - 系统提示词固定放在 messages[0]，所有请求 stream:true 并收集完整文本。
 * - 发给模型前做脱敏：手机号、邮箱、本地文件路径不进入模型上下文。
 * - 失败时返回结构化结果，由页面回退到本地规则引擎（utils/ai.js）。
 */
const llmCloud = require('./llm-cloud.js');
const localAi = require('./ai.js');

const DEFAULT_SYSTEM = '你是「鸿云人才」招聘小程序里的求职助手，服务于开源鸿蒙（OpenHarmony/HarmonyOS）生态。回答用简体中文，简洁、具体、可执行；不编造经历或事实；严格按用户要求的 JSON 结构输出，不要输出多余文字。';

// 问答场景单独用普通文本系统提示，避免模型把对话回答也包成 JSON
const CHAT_SYSTEM = '你是「鸿云人才」招聘小程序里的 AI 求职助手，服务于开源鸿蒙生态。用简体中文自然语言回答，简洁、具体、可执行。' +
    '直接输出回答正文：不要输出 JSON、不要输出 ``` 代码围栏、不要输出 \\n 这类转义字符，分段请直接换行。' +
    '不编造经历或事实，不涉及手机号、邮箱等隐私信息。';

let cachedModel = '';
let lastCallAt = 0;
const MIN_INTERVAL = 800;

function safeText(value) {
    return typeof value === 'string' ? value : '';
}

// 脱敏：手机号、邮箱、身份证、本地临时路径不发送给模型
function sanitize(value) {
    let text = safeText(value);
    text = text.replace(/1[3-9]\d{9}/g, '[手机号已隐藏]');
    text = text.replace(/[\w.\-]+@[\w.\-]+\.[A-Za-z]{2,}/g, '[邮箱已隐藏]');
    text = text.replace(/\b\d{15,18}[0-9Xx]\b/g, '[证件号已隐藏]');
    text = text.replace(/(wxfile:\/\/|http:\/\/tmp\/|file:\/\/)[^\s,，、]+/g, '[附件路径已隐藏]');
    if (text.length > 8000) text = text.slice(0, 8000) + '\n（内容过长已截断）';
    return text;
}

function compactEntry(item, fields) {
    const source = item || {};
    const parts = [];
    for (let i = 0; i < fields.length; i += 1) {
        const value = safeText(source[fields[i]]);
        if (value !== '') parts.push(value);
    }
    return parts.join(' ');
}

// 简历精简视图：只发能力相关内容，主动去掉联系方式与附件路径
function resumeBrief(resume) {
    const r = resume || {};
    const works = [];
    const projects = [];
    const education = [];
    const sourceWorks = Array.isArray(r.works) ? r.works : [];
    const sourceProjects = Array.isArray(r.projects) ? r.projects : [];
    const sourceEducation = Array.isArray(r.education) ? r.education : [];
    for (let i = 0; i < sourceWorks.length && i < 6; i += 1) {
        works.push(compactEntry(sourceWorks[i], ['company', 'role', 'period', 'desc']));
    }
    for (let i = 0; i < sourceProjects.length && i < 6; i += 1) {
        projects.push(compactEntry(sourceProjects[i], ['name', 'role', 'desc']));
    }
    for (let i = 0; i < sourceEducation.length && i < 4; i += 1) {
        education.push(compactEntry(sourceEducation[i], ['school', 'major', 'degree']));
    }
    return {
        intent: safeText(r.intent),
        city: safeText(r.city),
        intro: safeText(r.intro),
        skills: Array.isArray(r.skills) ? r.skills.slice(0, 20) : [],
        education: education,
        works: works,
        projects: projects
    };
}

// 岗位精简视图
function jobBrief(job) {
    const j = job || {};
    return {
        title: safeText(j.title),
        company: safeText(j.company),
        city: safeText(j.city),
        salary: safeText(j.salary),
        skill: safeText(j.skill),
        experience: safeText(j.experience),
        education: safeText(j.education),
        desc: safeText(j.desc),
        tags: Array.isArray(j.tags) ? j.tags.slice(0, 10) : []
    };
}

function errorInfo(error) {
    const err = error || {};
    const code = safeText(err.code || (err.error && err.error.code));
    const message = safeText(err.message || (err.error && err.error.message));
    let friendly = 'AI 服务暂时不可用，请稍后重试';
    if (code.indexOf('quota_') === 0) friendly = 'AI 调用额度暂时用尽，请稍后再试';
    else if (code.indexOf('auth_') === 0) friendly = 'AI 服务授权失败，请检查小程序域名配置';
    else if (code.indexOf('gateway_') === 0 || code.indexOf('model_') === 0) friendly = 'AI 服务繁忙，请稍后重试';
    else if (code.indexOf('request_') === 0) friendly = 'AI 请求参数有误，请重试';
    else if (code === 'NO_MODEL') friendly = '当前应用没有可用模型，请在云服务控制台检查';
    else if (code === 'CLOUD_UNAVAILABLE') friendly = '大模型客户端未就绪，请确认云服务已开启';
    return { code: code || 'AI_ERROR', message: message, friendly: friendly, requestId: safeText(err.requestId) };
}

// 模型偶尔会把 \n 当字面字符返回，这里统一还原成真实换行
function decodeEscapes(text) {
    return safeText(text)
        .replace(/\\r\\n/g, '\n')
        .replace(/\\n/g, '\n')
        .replace(/\\t/g, '    ')
        .replace(/\\"/g, '"');
}

// 去掉模型爱加的 ```json ... ``` 围栏
function stripCodeFence(text) {
    let out = safeText(text).trim();
    out = out.replace(/^```[A-Za-z]*\s*/, '');
    out = out.replace(/\s*```$/, '');
    return out.trim();
}

function parseJsonObject(text) {
    const raw = stripCodeFence(text);
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start >= 0 && end > start) {
        try {
            const value = JSON.parse(raw.slice(start, end + 1));
            if (value && typeof value === 'object' && !Array.isArray(value)) return value;
        } catch (error) {
            // 继续走下面的宽松解析
        }
    }
    // 模型输出的 JSON 里换行没转义时，JSON.parse 会失败；单独把字面字段捞出来
    const fields = ['answer', 'text', 'content', 'summary', 'focus', 'advice'];
    for (let i = 0; i < fields.length; i += 1) {
        const re = new RegExp('"' + fields[i] + '"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"');
        const matched = raw.match(re);
        if (matched) {
            const result = {};
            result[fields[i]] = decodeEscapes(matched[1]);
            return result;
        }
    }
    return null;
}

// 问答正文：优先取 JSON 里的 answer/text 字段，否则去掉围栏与转义后直接返回
function normalizeAssistantText(text) {
    const raw = stripCodeFence(text);
    const json = parseJsonObject(raw);
    if (json) {
        const keys = ['answer', 'text', 'content', 'reply', 'response'];
        for (let i = 0; i < keys.length; i += 1) {
            if (typeof json[keys[i]] === 'string' && json[keys[i]].trim() !== '') {
                return decodeEscapes(json[keys[i]]).trim();
            }
        }
    }
    return decodeEscapes(raw.replace(/```[A-Za-z]*/g, '')).trim();
}

// 选用第一个可用模型；目录为空时不硬编码模型 ID
async function pickModel() {
    if (cachedModel) return cachedModel;
    const client = llmCloud.getClient();
    if (!client || !client.llm || !client.llm.models) {
        const error = new Error(llmCloud.getInitError() || '大模型客户端未就绪');
        error.code = 'CLOUD_UNAVAILABLE';
        throw error;
    }
    const models = await client.llm.models.list();
    const usable = [];
    for (let i = 0; i < models.length; i += 1) {
        const model = models[i] || {};
        if (model.disabled === true || model.enabled === false) continue;
        if (!model.id) continue;
        usable.push(model);
    }
    if (usable.length === 0) {
        const error = new Error('没有可用模型');
        error.code = 'NO_MODEL';
        throw error;
    }
    let selected = usable[0];
    for (let i = 0; i < usable.length; i += 1) {
        if (usable[i].isDefault === true) { selected = usable[i]; break; }
    }
    cachedModel = selected.id;
    return cachedModel;
}

/**
 * 统一调用入口：返回 { ok, text, json, model, error }
 */
async function complete(options) {
    const opts = options || {};
    try {
        const client = llmCloud.getClient();
        if (!client || !client.llm) {
            const error = new Error(llmCloud.getInitError() || '大模型客户端未就绪');
            error.code = 'CLOUD_UNAVAILABLE';
            throw error;
        }
        // 简单节流，避免用户连点耗尽配额
        const wait = MIN_INTERVAL - (Date.now() - lastCallAt);
        if (wait > 0 && lastCallAt > 0) await new Promise(function (resolve) { setTimeout(resolve, wait); });
        lastCallAt = Date.now();

        const model = await pickModel();
        const prompt = sanitize(opts.prompt || '');
        const messages = [
            { role: 'system', content: sanitize(opts.system || DEFAULT_SYSTEM) },
            { role: 'user', content: prompt }
        ];
        const params = {
            model: model,
            messages: messages,
            stream: true,
            temperature: typeof opts.temperature === 'number' ? opts.temperature : 0.4
        };
        if (opts.json === true) params.response_format = { type: 'json_object' };

        let text = '';
        const stream = client.llm.chat.completions.create(params);
        for await (const chunk of stream) {
            const choice = chunk && chunk.choices && chunk.choices[0];
            const delta = choice && choice.delta;
            if (delta && delta.content) text += delta.content;
        }
        if (text.trim() === '') {
            const error = new Error('模型没有返回内容');
            error.code = 'EMPTY_RESPONSE';
            throw error;
        }
        const result = {
            ok: true,
            text: text.trim(),
            plainText: normalizeAssistantText(text),
            json: null,
            model: model,
            error: null
        };
        if (opts.json === true) result.json = parseJsonObject(text);
        return result;
    } catch (error) {
        return { ok: false, text: '', json: null, model: '', error: errorInfo(error) };
    }
}

/**
 * 简历深度诊断：返回模型给出的结构化建议。
 * JSON 契约：{ intro, highlights[], skills[], actions[], summary }
 */
async function enhanceResume(resume) {
    const brief = resumeBrief(resume);
    const local = localAi.analyzeResume(resume, []);
    const prompt = '请基于以下简历信息做求职诊断，并输出严格 JSON：' +
        '{"summary":"60字内总体评价","highlights":["3条核心亮点"],"skills":["最多6个建议补充的具体技能"],' +
        '"actions":["3条最优先的改进动作"],"intro":"可直接使用的自我评价草稿，120字以内"}。' +
        '不要编造履历；建议要贴合开源鸿蒙生态。简历信息：' + JSON.stringify(brief);
    const result = await complete({ prompt: prompt, json: true, temperature: 0.3 });
    if (!result.ok || !result.json) {
        return {
            ok: false,
            error: result.error,
            fallback: {
                summary: '当前使用本地规则诊断',
                highlights: [],
                skills: local.suggestedSkills || [],
                actions: (local.issues || []).map(function (item) { return item.suggestion; }).slice(0, 3),
                intro: localAi.buildIntro(resume)
            }
        };
    }
    const json = result.json;
    const toList = function (value, limit) {
        const list = Array.isArray(value) ? value : [];
        const out = [];
        for (let i = 0; i < list.length && out.length < limit; i += 1) {
            const text = safeText(list[i]).trim();
            if (text !== '' && out.indexOf(text) < 0) out.push(text);
        }
        return out;
    };
    return {
        ok: true,
        model: result.model,
        data: {
            summary: safeText(json.summary),
            highlights: toList(json.highlights, 3),
            skills: toList(json.skills, 6),
            actions: toList(json.actions, 3),
            intro: safeText(json.intro)
        }
    };
}

/**
 * 人岗匹配深度解读：求职者侧。
 * JSON 契约：{ score, reasons[], gaps[], advice }
 */
async function explainMatch(resume, job, localMatch) {
    const base = localMatch || localAi.matchResumeToJob(resume, job);
    const prompt = '请分析这份简历与该岗位的匹配情况，输出严格 JSON：' +
        '{"score":0到100的整数,"reasons":["3条匹配点"],"gaps":["3条明显短板"],"advice":"80字内的投递建议"}。' +
        'score 参考本地规则分 ' + base.score + '，可微调但需给出理由；不要编造简历中没有的经历。' +
        '岗位：' + JSON.stringify(jobBrief(job)) + '；简历：' + JSON.stringify(resumeBrief(resume));
    const result = await complete({ prompt: prompt, json: true, temperature: 0.2 });
    if (!result.ok || !result.json) {
        return {
            ok: false,
            error: result.error,
            fallback: {
                score: base.score,
                reasons: base.reasons || [],
                gaps: base.gaps || [],
                advice: base.gaps && base.gaps.length > 0 ? '可先补齐短板再投递，或在招呼语中说明相关经验。' : '匹配度较好，建议尽快投递。'
            }
        };
    }
    const json = result.json;
    let score = Number(json.score);
    if (!isFinite(score) || score < 0 || score > 100) score = base.score;
    const toList = function (value, limit) {
        const list = Array.isArray(value) ? value : [];
        const out = [];
        for (let i = 0; i < list.length && out.length < limit; i += 1) {
            const text = safeText(list[i]).trim();
            if (text !== '' && out.indexOf(text) < 0) out.push(text);
        }
        return out;
    };
    return {
        ok: true,
        model: result.model,
        data: {
            score: Math.round(score),
            reasons: toList(json.reasons, 3),
            gaps: toList(json.gaps, 3),
            advice: safeText(json.advice)
        }
    };
}

/**
 * 招聘者侧：生成面试提问建议。
 * JSON 契约：{ focus, questions[], redFlags[] }
 */
async function interviewPrep(job, resume, match) {
    const base = match || localAi.matchResumeToJob(resume, job);
    const prompt = '你是资深面试官。基于岗位与候选人简历，输出严格 JSON：' +
        '{"focus":"面试重点方向","questions":["5个针对性面试题"],"redFlags":["2个需要澄清的疑点"]}。' +
        '问题要验证简历中真实存在的技能，不要涉及歧视性话题。' +
        '岗位：' + JSON.stringify(jobBrief(job)) + '；候选人简历：' + JSON.stringify(resumeBrief(resume)) +
        '；本地匹配短板：' + JSON.stringify(base.gaps || []);
    const result = await complete({ prompt: prompt, json: true, temperature: 0.4 });
    if (!result.ok || !result.json) {
        return {
            ok: false,
            error: result.error,
            fallback: {
                focus: safeText(job && job.skill) || '岗位核心能力',
                questions: ['请介绍一个最能体现你能力的鸿蒙项目', '你在项目中负责哪些模块？遇到过什么难点？', '如何验证你解决过的性能问题？'],
                redFlags: base.gaps || []
            }
        };
    }
    const json = result.json;
    const toList = function (value, limit) {
        const list = Array.isArray(value) ? value : [];
        const out = [];
        for (let i = 0; i < list.length && out.length < limit; i += 1) {
            const text = safeText(list[i]).trim();
            if (text !== '' && out.indexOf(text) < 0) out.push(text);
        }
        return out;
    };
    return {
        ok: true,
        model: result.model,
        data: {
            focus: safeText(json.focus),
            questions: toList(json.questions, 5),
            redFlags: toList(json.redFlags, 3)
        }
    };
}

/**
 * 求职助手多轮问答。history 由调用方维护并限制长度；不传 conversationId（一次性问答场景除外）。
 */
async function chat(question, history) {
    const list = Array.isArray(history) ? history.slice(-6) : [];
    const lines = [];
    for (let i = 0; i < list.length; i += 1) {
        const item = list[i] || {};
        const role = item.role === 'assistant' ? 'assistant' : 'user';
        lines.push(role + '：' + safeText(item.content).slice(0, 500));
    }
    const prompt = (lines.length > 0 ? ('以下是此前对话：\n' + lines.join('\n') + '\n\n') : '') +
        '请回答用户当前问题：' + safeText(question) + '\n直接输出回答正文，不要 JSON，不要代码围栏。';
    const result = await complete({ prompt: prompt, system: CHAT_SYSTEM, temperature: 0.5 });
    if (!result.ok) {
        return { ok: false, error: result.error, text: '' };
    }
    return { ok: true, text: result.plainText || normalizeAssistantText(result.text), model: result.model };
}

module.exports = {
    DEFAULT_SYSTEM: DEFAULT_SYSTEM,
    sanitize: sanitize,
    parseJsonObject: parseJsonObject,
    normalizeAssistantText: normalizeAssistantText,
    errorInfo: errorInfo,
    resumeBrief: resumeBrief,
    jobBrief: jobBrief,
    complete: complete,
    enhanceResume: enhanceResume,
    explainMatch: explainMatch,
    interviewPrep: interviewPrep,
    chat: chat
};
