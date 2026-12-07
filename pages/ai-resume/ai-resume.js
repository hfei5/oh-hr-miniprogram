const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');
const ai = require('../../utils/ai.js');
const aiCloud = require('../../utils/ai-cloud.js');

// 简历诊断：本地规则秒出报告；点「AI 深度诊断」再调用 WorkBuddy 免密钥大模型润色。
Page({
    data: {
        loggedIn: false,
        isSeeker: true,
        showReport: false,
        percent: 0,
        percentText: '0%',
        levelText: '',
        levelClass: '',
        checks: [],
        issues: [],
        issueCount: 0,
        suggestions: [],
        suggestedSkills: [],
        optimizedText: '',
        // AI 深度诊断
        aiLoading: false,
        aiBtnText: 'AI 深度诊断',
        showAiReport: false,
        aiFromCloud: false,
        aiSourceText: '',
        aiSummary: '',
        aiHighlights: [],
        showAiHighlights: false,
        aiSkills: [],
        showAiSkills: false,
        aiActions: [],
        aiIntro: '',
        showAiIntro: false
    },

    onLoad() {
        this.setData({ aiOwner: '' });
    },

    onShow() {
        this.load();
    },

    load() {
        if (!data.isLoggedIn()) {
            this.setData({ loggedIn: false, showReport: false, showAiReport: false });
            return;
        }
        if (data.getRole() !== 'seeker') {
            this.setData({ loggedIn: true, isSeeker: false, showReport: false, showAiReport: false });
            return;
        }
        const account = data.getCurrentAccount() || {};
        const owner = account.id || account.phone || '';
        const keepAi = owner !== '' && this.data.aiOwner === owner;
        const resume = data.getResume();
        const report = ai.analyzeResume(resume, data.getSkills());
        this.setData({
            loggedIn: true,
            isSeeker: true,
            showReport: true,
            aiOwner: owner,
            percent: report.percent,
            percentText: report.percentText,
            levelText: report.levelText,
            levelClass: report.levelClass,
            checks: report.checks,
            issues: report.issues,
            issueCount: report.issueCount,
            suggestions: report.suggestions,
            suggestedSkills: report.suggestedSkills,
            showAiReport: keepAi && this.data.showAiReport
        });
    },

    // 一键补充技能与自我评价，保存后回到简历页
    optimize() {
        if (this.data.suggestedSkills.length === 0 && this.data.issues.length === 0) {
            toast.show('简历已经很完善了');
            return;
        }
        const current = data.getResume();
        const result = ai.applyOptimizations(current, this.data.suggestedSkills);
        if (!data.saveResume(result.resume)) {
            toast.show('保存失败，请重试');
            return;
        }
        this.setData({ optimizedText: result.message });
        toast.show(result.message);
        this.load();
    },

    // AI 深度诊断：调用免密钥大模型，失败时展示本地兜底建议
    async deepAnalyze() {
        if (this.data.aiLoading) return;
        this.setData({ aiLoading: true, aiBtnText: 'AI 分析中…' });
        toast.show('AI 正在分析你的简历');
        const result = await aiCloud.enhanceResume(data.getResume());
        this.setData({ aiLoading: false, aiBtnText: 'AI 深度诊断' });
        if (!result.ok && !result.fallback) {
            const error = result.error || {};
            toast.show(error.friendly || 'AI 分析失败，请稍后再试');
            return;
        }
        const source = result.ok ? result.data : result.fallback;
        this.setData({
            showAiReport: true,
            aiFromCloud: !!result.ok,
            aiSourceText: result.ok ? ('由 ' + (result.model || 'AI') + ' 生成') : (result.error && result.error.friendly) || '本地规则建议',
            aiSummary: source.summary || '',
            aiHighlights: source.highlights || [],
            showAiHighlights: (source.highlights || []).length > 0,
            aiSkills: source.skills || [],
            showAiSkills: (source.skills || []).length > 0,
            aiActions: source.actions || [],
            aiIntro: source.intro || '',
            showAiIntro: !!source.intro
        });
        if (result.ok) toast.show('AI 诊断完成');
    },

    // 采纳 AI 生成的自我评价草稿（只改自评，不动姓名/联系方式）
    applyAiIntro() {
        const intro = this.data.aiIntro;
        if (!intro) return;
        const resume = data.getResume();
        resume.intro = intro;
        if (!data.saveResume(resume)) {
            toast.show('保存失败，请重试');
            return;
        }
        toast.show('自我评价已更新');
        this.setData({ optimizedText: 'AI 自我评价已保存到简历' });
        this.load();
    },

    // 保存 AI 优化结果：把 AI 建议技能与自评草稿一次性写入简历（不动姓名/联系方式/经历）
    saveAiResult() {
        const skills = this.data.aiSkills || [];
        const intro = this.data.aiIntro || '';
        if (skills.length === 0 && intro === '') {
            toast.show('暂无可保存的 AI 优化内容');
            return;
        }
        const resume = data.getResume();
        if (!Array.isArray(resume.skills)) resume.skills = [];
        let added = 0;
        for (let i = 0; i < skills.length && resume.skills.length < 12 && added < 6; i += 1) {
            const skill = String(skills[i]).trim();
            if (skill !== '' && resume.skills.indexOf(skill) < 0) {
                resume.skills.push(skill);
                added += 1;
            }
        }
        let introApplied = false;
        if (intro !== '' && resume.intro !== intro) {
            resume.intro = intro;
            introApplied = true;
        }
        if (added === 0 && !introApplied) {
            toast.show('这些优化内容已经在简历里了');
            return;
        }
        if (!data.saveResume(resume)) {
            toast.show('保存失败，请重试');
            return;
        }
        const parts = [];
        if (added > 0) parts.push('补充 ' + added + ' 个技能');
        if (introApplied) parts.push('更新自我评价');
        toast.show('已保存到简历：' + parts.join('、'));
        this.setData({ optimizedText: 'AI 优化已保存到简历' });
        this.load();
    },

    goResume() {
        wx.navigateTo({
            url: '/pages/resume/resume',
            fail: () => wx.reLaunch({ url: '/pages/resume/resume' })
        });
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login?redirect=/pages/ai-resume/ai-resume' });
    },

    goJobs() {
        wx.reLaunch({ url: '/pages/jobs/jobs' });
    },

    goAssistant() {
        wx.navigateTo({
            url: '/pages/ai-assistant/ai-assistant',
            fail: () => toast.show('打开 AI 助手失败')
        });
    }
});
