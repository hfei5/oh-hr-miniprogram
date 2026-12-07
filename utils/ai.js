/**
 * 本地智能分析引擎（无需 API key、无需网络）
 * 全部规则在前端计算：简历诊断、人岗匹配度、岗位智能排序。
 * 结果可解释，预览环境与真机表现一致。
 */

// 鸿蒙生态常见技术关键词，用于从职位和简历文本中抽取能力标签
const TECH_KEYWORDS = [
    'OpenHarmony', 'HarmonyOS', '鸿蒙', 'ArkTS', 'ArkUI', '声明式UI',
    'C++', 'Java', 'Kotlin', 'Flutter', 'React Native', 'Linux',
    'BSP', '内核', '驱动', '设备树', '分布式', '软总线',
    'AI', '算法', '大模型', '机器学习', '音视频', '图形渲染',
    '物联网', '嵌入式', '安全', '隐私', '后端', '云原生',
    '数据库', '数据存储', '车机', '智能座舱', '性能', '稳定性',
    '自动化测试', '兼容性', '开发者工具', '社区运营', '生态合作'
];

const LEVELS = [
    { min: 85, text: '高度匹配', className: 'match-high' },
    { min: 70, text: '较为匹配', className: 'match-good' },
    { min: 55, text: '基本匹配', className: 'match-mid' },
    { min: 0, text: '匹配度较低', className: 'match-low' }
];

function trim(str) {
    return typeof str === 'string' ? str.trim() : '';
}

function unique(list) {
    const result = [];
    for (let i = 0; i < list.length; i += 1) {
        const item = trim(list[i]);
        if (item !== '' && result.indexOf(item) < 0) result.push(item);
    }
    return result;
}

function includesInsensitive(text, keyword) {
    return text.toLowerCase().indexOf(keyword.toLowerCase()) >= 0;
}

// 从文本中抽取命中的技术关键词
function extractKeywords(text) {
    const lower = String(text || '').toLowerCase();
    const result = [];
    for (let i = 0; i < TECH_KEYWORDS.length; i += 1) {
        if (lower.indexOf(TECH_KEYWORDS[i].toLowerCase()) >= 0) result.push(TECH_KEYWORDS[i]);
    }
    return result;
}

function resumeText(resume) {
    const r = resume || {};
    const parts = [trim(r.intent), trim(r.intro)];
    if (Array.isArray(r.skills)) parts.push(r.skills.join(' '));
    const groups = [
        { key: 'education', fields: ['school', 'major', 'degree'] },
        { key: 'works', fields: ['company', 'role', 'desc'] },
        { key: 'projects', fields: ['name', 'role', 'desc'] }
    ];
    for (let g = 0; g < groups.length; g += 1) {
        const list = Array.isArray(r[groups[g].key]) ? r[groups[g].key] : [];
        for (let i = 0; i < list.length; i += 1) {
            const entry = list[i] || {};
            for (let f = 0; f < groups[g].fields.length; f += 1) {
                parts.push(trim(entry[groups[g].fields[f]]));
            }
        }
    }
    return parts.filter(function (x) { return x !== ''; }).join(' ');
}

function jobText(job) {
    const j = job || {};
    const parts = [trim(j.title), trim(j.skill), trim(j.desc), trim(j.requirements)];
    if (Array.isArray(j.tags)) parts.push(j.tags.join(' '));
    return parts.filter(function (x) { return x !== ''; }).join(' ');
}

function levelOf(score) {
    for (let i = 0; i < LEVELS.length; i += 1) {
        if (score >= LEVELS[i].min) return LEVELS[i];
    }
    return LEVELS[LEVELS.length - 1];
}

// 解析「3-5年」「2年以上」中的最低年限
function yearsNeeded(text) {
    const value = trim(text);
    const match = value.match(/(\d+)/);
    if (!match) return 0;
    return Number(match[1]);
}

// 从工作经历的时间字段粗略推算相关年限
function yearsFromResume(resume) {
    const works = (resume && Array.isArray(resume.works)) ? resume.works : [];
    let total = 0;
    for (let i = 0; i < works.length; i += 1) {
        const period = trim(works[i] && works[i].period);
        const years = period.match(/20\d{2}/g);
        if (!years || years.length === 0) continue;
        const start = Number(years[0]);
        const end = years.length > 1 ? Number(years[years.length - 1]) : 2026;
        if (end >= start) total += end - start;
    }
    return total;
}

function degreeRank(text) {
    const value = trim(text);
    if (value.indexOf('博士') >= 0) return 4;
    if (value.indexOf('硕士') >= 0) return 3;
    if (value.indexOf('本科') >= 0) return 2;
    if (value.indexOf('大专') >= 0) return 1;
    return 0;
}

/**
 * 计算简历与职位的匹配度
 * 返回 { score, levelText, levelClass, reasons, gaps, matchedSkills, missingSkills }
 */
function matchResumeToJob(resume, job) {
    const r = resume || {};
    const j = job || {};
    const rText = resumeText(r);
    const jText = jobText(j);
    const jobKeywords = extractKeywords(jText);
    const resumeKeywords = extractKeywords(rText);
    const reasons = [];
    const gaps = [];
    let score = 0;

    // 1) 技术关键词（40 分）
    const matched = [];
    const missing = [];
    for (let i = 0; i < jobKeywords.length; i += 1) {
        if (resumeKeywords.indexOf(jobKeywords[i]) >= 0) matched.push(jobKeywords[i]);
        else missing.push(jobKeywords[i]);
    }
    if (jobKeywords.length === 0) {
        score += 24;
        reasons.push('岗位未标注具体技术栈，按通用岗位计分');
    } else {
        score += Math.round(matched.length / jobKeywords.length * 40);
        if (matched.length > 0) reasons.push('技能契合：' + matched.slice(0, 5).join('、'));
        if (missing.length > 0) gaps.push('可补充：' + missing.slice(0, 5).join('、'));
    }

    // 2) 技术方向（20 分）
    const direction = trim(j.skill);
    const skills = Array.isArray(r.skills) ? r.skills.join(' ') : '';
    if (direction !== '' && (includesInsensitive(rText, direction) || includesInsensitive(skills, direction))) {
        score += 20;
        reasons.push('方向一致：' + direction);
    } else if (matched.length > 0) {
        score += 12;
        gaps.push('求职意向可写明「' + direction + '」方向');
    } else {
        score += 4;
        if (direction !== '') gaps.push('缺少「' + direction + '」相关经历');
    }

    // 3) 城市（15 分）
    const city = trim(j.city);
    const myCity = trim(r.city);
    if (city !== '' && myCity !== '' && city.indexOf(myCity) >= 0) {
        score += 15;
        reasons.push('城市匹配：' + city);
    } else if (city === '' || myCity === '') {
        score += 7;
        gaps.push('补充意向城市可提高匹配度');
    } else {
        score += 4;
        gaps.push('工作城市为 ' + city + '，与意向城市不同');
    }

    // 4) 经验（10 分）
    const need = yearsNeeded(j.experience);
    const have = yearsFromResume(r);
    if (need === 0) {
        score += 10;
    } else if (have >= need) {
        score += 10;
        reasons.push('经验满足：' + j.experience);
    } else if (have > 0) {
        score += 6;
        gaps.push('岗位要求 ' + j.experience + '，当前经历约 ' + have + ' 年');
    } else {
        score += 3;
        gaps.push('岗位要求 ' + j.experience + '，建议补充工作经历年限');
    }

    // 5) 学历（10 分）
    const needDegree = degreeRank(j.education);
    const myDegree = degreeRank((r.education && r.education.length > 0) ? r.education[0].degree : '');
    if (needDegree === 0) {
        score += 10;
    } else if (myDegree >= needDegree) {
        score += 10;
        reasons.push('学历满足：' + j.education);
    } else {
        score += 4;
        gaps.push('岗位要求 ' + j.education + '，简历中未体现');
    }

    // 6) 简历质量（5 分）
    const hasDetail = rText.length >= 60 && (r.works.length + r.projects.length) > 0;
    if (hasDetail) {
        score += 5;
    } else {
        score += 2;
        gaps.push('补充项目/工作描述，企业更容易判断能力');
    }

    if (score > 100) score = 100;
    if (score < 0) score = 0;
    const level = levelOf(score);
    return {
        score: score,
        scoreText: score + '%',
        levelText: level.text,
        levelClass: level.className,
        reasons: reasons.slice(0, 4),
        gaps: gaps.slice(0, 4),
        matchedSkills: matched,
        missingSkills: missing,
        hasGap: gaps.length > 0
    };
}

/**
 * 简历诊断：输出问题清单和可一键采纳的优化建议
 */
function analyzeResume(resume, skillCatalog) {
    const r = resume || {};
    const checks = [];
    const issues = [];
    const addCheck = function (label, done, detail, suggestion, action) {
        checks.push({ label: label, done: !!done, stateText: done ? '✓' : '○', className: done ? 'ai-check done' : 'ai-check' });
        if (!done) issues.push({ label: label, detail: detail, suggestion: suggestion, action: action });
    };

    addCheck('真实姓名', trim(r.name) !== '', '姓名为空', '填写真实姓名，方便企业联系你', 'manual');
    addCheck('求职意向', trim(r.intent) !== '', '没有写清楚想做什么岗位', '写明具体岗位，如「OpenHarmony 系统开发工程师」', 'manual');
    addCheck('意向城市', trim(r.city) !== '', '没有意向城市', '填写城市后，岗位匹配度会同步提升', 'manual');
    addCheck('联系方式', trim(r.phone) !== '' || trim(r.email) !== '', '企业无法直接联系到你', '至少填写手机号或邮箱', 'manual');
    addCheck('技能标签', (r.skills || []).length >= 5, '技能少于 5 个', '补充 ArkTS、C++、分布式软总线等具体技能', 'skill');
    addCheck('自我评价', trim(r.intro).length >= 30, '自我评价过短或为空', '用两三句话说明方向、优势和期待', 'intro');
    addCheck('项目或工作经历', (r.works || []).length + (r.projects || []).length > 0, '没有项目或工作经历', '添加一段经历，并写明技术与实际成果', 'manual');
    addCheck('简历附件', (r.attachments || []).length > 0, '未上传简历文件', '上传 PDF 简历或作品集，投递时会自动附上', 'manual');

    const done = checks.length - issues.length;
    const percent = checks.length === 0 ? 0 : Math.round(done / checks.length * 100);
    const level = levelOf(percent);
    const suggestions = [];
    const text = resumeText(r);
    const catalog = Array.isArray(skillCatalog) ? skillCatalog : [];
    const suggestedSkills = [];
    for (let i = 0; i < catalog.length; i += 1) {
        const item = catalog[i] || {};
        const clues = Array.isArray(item.clues) ? item.clues : [];
        for (let k = 0; k < clues.length && suggestedSkills.length < 12; k += 1) {
            const clue = trim(clues[k]);
            if (clue !== '' && (r.skills || []).indexOf(clue) < 0 && suggestedSkills.indexOf(clue) < 0) {
                suggestedSkills.push(clue);
            }
        }
    }
    if (suggestedSkills.length > 0) {
        suggestions.push({
            title: '推荐补充技能',
            detail: suggestedSkills.slice(0, 6).join('、'),
            action: 'skill'
        });
    }
    if (trim(r.intro).length < 30) {
        const intro = buildIntro(r);
        suggestions.push({ title: '生成自我评价草稿', detail: intro, action: 'intro' });
    }
    if (text.length < 60) {
        suggestions.push({
            title: '补充可量化成果',
            detail: '例如「将启动耗时从 2.1s 优化到 1.3s」「完成 3 款设备适配」，比泛泛描述更可信',
            action: 'manual'
        });
    }
    return {
        percent: percent,
        percentText: percent + '%',
        levelText: level.text,
        levelClass: level.className,
        checks: checks,
        issues: issues,
        issueCount: issues.length,
        suggestions: suggestions,
        suggestedSkills: suggestedSkills.slice(0, 6)
    };
}

function buildIntro(resume) {
    const r = resume || {};
    const intent = trim(r.intent) || '鸿蒙生态相关岗位';
    const city = trim(r.city);
    const skills = Array.isArray(r.skills) ? r.skills.slice(0, 3) : [];
    const skillText = skills.length > 0 ? skills.join('、') : '系统开发、组件适配';
    const years = yearsFromResume(r);
    const prefix = years > 0 ? ('拥有约 ' + years + ' 年相关研发经验，') : '';
    return prefix + '求职方向为' + intent + '，熟悉' + skillText + '。' +
        (city !== '' ? ('希望在' + city + '长期发展，') : '') +
        '注重协作与交付质量，期待参与有技术挑战的项目。';
}

/**
 * 一键采纳可自动完成的优化（技能、自我评价），不改动姓名/电话等敏感信息
 * 返回 { resume, applied, message }
 */
function applyOptimizations(resume, suggestedSkills) {
    const r = resume || {};
    const value = {
        name: trim(r.name),
        intent: trim(r.intent),
        city: trim(r.city),
        phone: trim(r.phone),
        email: trim(r.email),
        intro: trim(r.intro),
        skills: Array.isArray(r.skills) ? r.skills.slice() : [],
        education: Array.isArray(r.education) ? r.education.slice() : [],
        works: Array.isArray(r.works) ? r.works.slice() : [],
        projects: Array.isArray(r.projects) ? r.projects.slice() : [],
        attachments: Array.isArray(r.attachments) ? r.attachments.slice() : []
    };
    const applied = [];
    const source = Array.isArray(suggestedSkills) ? suggestedSkills : [];
    let added = 0;
    for (let i = 0; i < source.length && value.skills.length < 12 && added < 3; i += 1) {
        const skill = trim(source[i]);
        if (skill === '' || value.skills.indexOf(skill) >= 0) continue;
        value.skills.push(skill);
        added += 1;
    }
    if (added > 0) applied.push('补充 ' + added + ' 个推荐技能');
    if (value.intro.length < 30) {
        value.intro = buildIntro(value);
        applied.push('生成自我评价草稿');
    }
    return {
        resume: value,
        applied: applied,
        message: applied.length > 0 ? ('已优化：' + applied.join('、') + '，请保存简历') : '暂无可自动优化的内容'
    };
}

/**
 * 给岗位列表附加匹配度并排序
 */
function rankJobs(jobs, resume) {
    const list = Array.isArray(jobs) ? jobs : [];
    const items = [];
    for (let i = 0; i < list.length; i += 1) {
        const job = list[i] || {};
        const match = matchResumeToJob(resume, job);
        items.push({
            job: job,
            id: job.id,
            title: job.title,
            company: job.company,
            salary: job.salary,
            city: job.city,
            skill: job.skill,
            score: match.score,
            scoreText: match.scoreText,
            levelText: match.levelText,
            levelClass: match.levelClass,
            reasonText: match.reasons.length > 0 ? match.reasons[0] : '可投递',
            gapText: match.gaps.length > 0 ? match.gaps[0] : '',
            hasGap: match.gaps.length > 0
        });
    }
    items.sort(function (a, b) { return b.score - a.score; });
    return items;
}

// 城市词表：从问题里识别意向城市，用于岗位/公司类问题的具体推荐
const CITY_WORDS = [
    '北京', '上海', '深圳', '广州', '杭州', '南京', '武汉', '成都', '西安', '苏州',
    '重庆', '天津', '长沙', '惠州', '东莞', '珠海', '厦门', '青岛', '合肥', '郑州'
];

/**
 * 本地问答引擎：大模型不可用时，也能根据具体问题和本地数据给出有价值的回答。
 * 支持找岗位/城市/实习校招/薪资/公司/技能/面试/简历/打招呼等多类意图。
 * @param {string} question 用户问题
 * @param {object} resume 当前简历
 * @param {object} context 可选上下文 { jobs, companies }，由调用方注入，避免 ai.js 依赖 data.js
 */
function localAnswer(question, resume, context) {
    const q = String(question || '');
    const r = resume || {};
    const ctx = context || {};
    const jobs = Array.isArray(ctx.jobs) ? ctx.jobs : [];
    const companies = Array.isArray(ctx.companies) ? ctx.companies : [];

    function cityInQuestion() {
        for (let i = 0; i < CITY_WORDS.length; i += 1) {
            if (q.indexOf(CITY_WORDS[i]) >= 0) return CITY_WORDS[i];
        }
        return '';
    }
    function skillInQuestion() {
        // 「鸿蒙 / HarmonyOS / OpenHarmony」是生态泛称，几乎覆盖全部岗位，不作为过滤条件
        const generic = ['鸿蒙', 'HarmonyOS', 'OpenHarmony', '生态'];
        for (let i = 0; i < TECH_KEYWORDS.length; i += 1) {
            const word = TECH_KEYWORDS[i];
            if (generic.indexOf(word) >= 0) continue;
            if (includesInsensitive(q, word)) return word;
        }
        return '';
    }
    // 返回岗位数据里的真实 type 值（campus / social），用于精确筛选
    function jobTypeInQuestion() {
        if (/实习|在校|应届|校招|校园招聘/.test(q)) return 'campus';
        if (/社招|社会招聘/.test(q)) return 'social';
        return '';
    }
    // 把英文 type 转成展示文案
    function typeText(type) {
        if (type === 'campus') return '校招/实习';
        if (type === 'social') return '社招';
        return '';
    }
    function jobLine(job) {
        const bits = [job.title, job.company, job.city, job.salary].filter(function (x) { return !!x; });
        return '· ' + bits.join(' · ');
    }
    // 按城市 / 类型 / 技术关键词筛出候选岗位，最多 6 条
    function pickJobs() {
        const city = cityInQuestion();
        const type = jobTypeInQuestion();
        const skill = skillInQuestion();
        const words = ['找', '推荐', '有哪些', '什么岗位', '有什么岗位', '招', '岗位', '职位', '工作', '机会',
            '实习', '校招', '社招', '薪资', '工资', '待遇', '公司', '企业'];
        let hit = false;
        for (let i = 0; i < words.length; i += 1) {
            if (q.indexOf(words[i]) >= 0) { hit = true; break; }
        }
        if (!hit) return { list: [], city: city, type: type, skill: skill };
        const list = [];
        for (let i = 0; i < jobs.length; i += 1) {
            const job = jobs[i] || {};
            if (city && job.city && job.city.indexOf(city) < 0) continue;
            if (type && job.type && job.type !== type) continue;
            if (skill) {
                const text = [job.title, job.skill, job.desc, (job.tags || []).join(' ')].join(' ');
                if (!includesInsensitive(text, skill)) continue;
            }
            list.push(job);
            if (list.length >= 6) break;
        }
        return { list: list, city: city, type: type, skill: skill };
    }

    // 自我评价 / 自我介绍
    if (/自评|自我评价|自我介绍|怎么介绍/.test(q)) {
        const intro = buildIntro(r);
        return '自我评价建议按「技术方向 + 核心技能 + 项目经历 + 求职意向」四段写，控制在 120 字以内。' +
            '基于你现在的简历，可参考这样一段草稿：\n' + intro + '\n' +
            '如果已经有实际项目或数据成果，把草稿里的泛化描述替换成具体数字会更有说服力。';
    }

    // 面试准备
    if (/面试|常问|面试题|准备|面经/.test(q)) {
        const skill = skillInQuestion();
        const focus = skill
            ? '你问到「' + skill + '」，面试大概率会围绕它深挖，建议重点准备一块能讲透的实战案例。\n'
            : '';
        return focus + '鸿蒙方向面试通常围绕这几块：\n' +
            '1）ArkTS / ArkUI：声明式 UI、状态管理、组件生命周期；\n' +
            '2）系统能力：Ability 生命周期、分布式软总线、跨设备迁移；\n' +
            '3）性能：启动优化、渲染性能、内存与功耗；\n' +
            '4）项目深挖：你在项目里具体负责什么、遇到什么问题、怎么解决。\n' +
            '建议把简历里写的每一项技能都准备一个能讲 3 分钟的真实案例。';
    }

    // 薪资 / 待遇
    if (/薪资|工资|待遇|多少钱|收入|薪酬/.test(q)) {
        const picked = pickJobs();
        if (picked.list.length > 0) {
            const salaries = [];
            for (let i = 0; i < picked.list.length; i += 1) {
                if (picked.list[i].salary) salaries.push(picked.list[i].salary);
            }
            return '平台上的岗位薪资跨度比较大，常见区间有 ' + unique(salaries).slice(0, 6).join('、') + '。' +
                (picked.city ? '\n在' + picked.city + '的相关岗位：\n' : '\n例如这些岗位：\n') +
                picked.list.slice(0, 4).map(jobLine).join('\n') +
                '\n实际薪资和工作经验、技能深度有关，建议点进岗位详情看具体描述，面试时再当面确认。';
        }
        return '薪资主要看城市、方向和经验深度。鸿蒙生态里系统/驱动方向通常比应用开发更高，' +
            '一线城市也普遍高于其他城市。建议到「找职位」页按方向筛选，直接看各岗位标注的薪资区间；' +
            '投递前可以用「智能匹配岗位」先看看自己的匹配度，匹配度高时谈薪更有底气。';
    }

    // 公司 / 企业
    if (/公司|企业|哪家|单位/.test(q)) {
        const picked = pickJobs();
        const names = [];
        if (picked.list.length > 0) {
            for (let i = 0; i < picked.list.length; i += 1) {
                addToArray(names, picked.list[i].company);
            }
        }
        if (names.length === 0) {
            for (let i = 0; i < companies.length && names.length < 6; i += 1) {
                addToArray(names, (companies[i] || {}).name);
            }
        }
        if (names.length > 0) {
            return (picked.city ? picked.city + '方向' : '平台上') + '在招的相关企业有：' + names.join('、') + '。' +
                '\n你可以在「找职位」页按城市和技术方向筛选，点进岗位详情看公司介绍；' +
                '首页「生态企业」里也能按来源查看企业资料。';
        }
        return '平台汇集了鸿蒙生态的多家企业和开源机构，涵盖系统框架、驱动 BSP、应用开发等方向。' +
            '建议到首页「生态企业」浏览，或在「找职位」页按方向筛选岗位来发现企业。';
    }

    // 找岗位 / 城市 / 实习校招 / 具体技能 —— 结合真实岗位数据给出具体推荐
    const picked = pickJobs();
    if (picked.list.length > 0) {
        const cond = [];
        if (picked.city) cond.push(picked.city);
        const typeLabel = typeText(picked.type);
        if (typeLabel) cond.push(typeLabel);
        if (picked.skill) cond.push(picked.skill);
        return '根据你说的' + (cond.length > 0 ? cond.join('、') : '条件') + '，平台上目前有这些匹配的岗位：\n' +
            picked.list.map(jobLine).join('\n') +
            '\n\n到「找职位」页可以按城市、技术方向和岗位类型进一步筛选，点开岗位详情看职位要求、工作地点和地图。' +
            '如果你想让我按某个技能或城市再细看，直接说就行。';
    }
    if (picked.city || picked.type || picked.skill) {
        const cond = [picked.city, typeText(picked.type), picked.skill].filter(function (x) { return !!x; });
        return '我查了一下，平台上暂时没有完全符合「' + cond.join(' + ') + '」的岗位。' +
            '可以试试放宽一个条件，比如去掉城市或换一个技术方向；' +
            '也可以到「找职位」页用筛选条件自己组合看看，新岗位会持续更新。';
    }

    // 岗位方向（未指定具体城市/技能时的通用建议）
    if (/方向|岗位|投什么|选岗|职业|职位|工作/.test(q)) {
        const skills = Array.isArray(r.skills) ? r.skills : [];
        const text = skills.join('、') || '你的技能还没填写';
        return '选方向可以先看你已有的技能，再补岗位要求里缺的部分。\n' +
            '你目前简历里的技能是：' + text + '。\n' +
            '建议做法：到「找职位」页打开「智能匹配岗位」，系统按技能、方向、城市、经验算匹配度并排序；' +
            '优先投匹配度高的，再看「待补技能」里有针对性补充。技能方向不确定时，可以在「我的技能方向」里多选几个试试。';
    }

    // 简历优化（含「怎么被 HR 看到」）
    if (/简历|优化|完善|被.{0,4}看到|曝光|通过率/.test(q)) {
        const report = analyzeResume(r, []);
        const suggestions = (report.issues || []).slice(0, 3).map(function (item) {
            return '· ' + item.label + '：' + item.suggestion;
        });
        return '你当前的简历诊断得分是 ' + report.percentText + '，共发现 ' + report.issueCount + ' 项可优化内容。' +
            (suggestions.length > 0 ? '\n优先处理：\n' + suggestions.join('\n') : '\n基础信息比较完整，接下来重点补充项目成果和量化数据。') +
            '\n另外建议：技能写具体技术名（如 ArkTS、OpenHarmony、分布式软总线），而不是笼统写「熟悉鸿蒙」；' +
            '项目经历用「做了什么 + 结果如何」的句式。';
    }

    // 打招呼 / 沟通
    if (/打招呼|招呼语|怎么聊|沟通|HR/.test(q)) {
        return '打招呼语建议三句话：说明你是谁、为什么匹配这个岗位、表达进一步沟通的意愿。\n' +
            '例如：「你好，我是有 OpenHarmony / ArkTS 项目经验的开发者，看到岗位要求和我做过的应用开发比较契合，' +
            '方便的话想了解一下团队目前主要负责哪块业务。」\n' +
            '可以在「我的 → 我的打招呼语」里自定义，投递时会自动带上。';
    }

    // 技能 / 学习建议
    if (/技能|技术|学什么|提升|补/.test(q)) {
        const skills = Array.isArray(r.skills) ? r.skills : [];
        return '结合鸿蒙生态的岗位要求，建议优先补这几类具体技能：ArkTS / ArkUI 声明式开发、' +
            'Ability 生命周期与分布式能力、性能优化与内存调优。' +
            (skills.length > 0 ? '\n你已经有：' + skills.join('、') + '，可以在此基础上往项目实战延伸。' : '\n你还没填技能，建议先到简历里补上具体技术名。') +
            '\n到「AI 简历优化」可以做一次完整诊断，会给出更贴合你当前简历的补充建议。';
    }

    // 兜底：给一个真正有用的引导，而不是「只能用本地规则」
    return '我可以帮你分析简历、选岗位方向、准备面试、优化打招呼语，也能按城市或技术方向找平台上的具体岗位。' +
        '\n你可以直接这样问我：\n' +
        '· 上海有哪些应用开发的岗位？\n' +
        '· 找一份鸿蒙方向的实习\n' +
        '· 我的简历怎么优化更容易被 HR 看到？\n' +
        '· 鸿蒙开发者面试常问哪些问题？\n' +
        '另外，去「找职位」页用「智能匹配岗位」能按技能算出真实匹配度，结果会更精确。';
}

function addToArray(list, value) {
    const v = trim(value);
    if (v !== '' && list.indexOf(v) < 0) list.push(v);
}

module.exports = {
    TECH_KEYWORDS: TECH_KEYWORDS,
    extractKeywords: extractKeywords,
    resumeText: resumeText,
    jobText: jobText,
    matchResumeToJob: matchResumeToJob,
    analyzeResume: analyzeResume,
    buildIntro: buildIntro,
    applyOptimizations: applyOptimizations,
    rankJobs: rankJobs,
    localAnswer: localAnswer,
    levelOf: levelOf
};
