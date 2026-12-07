const data = require('../../utils/data.js');
const toast = require('../../utils/toast.js');
const ai = require('../../utils/ai.js');
const aiCloud = require('../../utils/ai-cloud.js');

function formatSize(size) {
    const value = Number(size) || 0;
    if (value < 1024) return value + ' B';
    if (value < 1024 * 1024) return (value / 1024).toFixed(1) + ' KB';
    return (value / 1024 / 1024).toFixed(1) + ' MB';
}

Page({
    data: {
        appId: '',
        errorText: '',
        name: '',
        avatarText: '',
        intent: '',
        contactText: '',
        intro: '',
        skillText: '',
        showSkills: false,
        education: [],
        works: [],
        projects: [],
        attachments: [],
        showAttachments: false,
        percentText: '0%',
        appMeta: '',
        jobTitle: '',
        showChat: false,
        showInvite: true,
        showActions: true,
        showMatch: false,
        matchScoreText: '',
        matchLevelText: '',
        matchLevelClass: '',
        matchReasons: [],
        matchGaps: [],
        matchReasonText: '',
        matchGapText: '',
            showMatchGap: false,
            // AI 面试建议
            showAiPrep: false,
            aiPrepLoading: false,
            aiPrepFocus: '',
            aiPrepQuestions: [],
            aiPrepFlags: [],
            showAiPrepFlags: false,
            aiPrepSource: '',
            aiPrepError: false,
            emptyHintText: '',
        hasResume: false,
        showContact: false,
        showIntro: false,
        showEducation: false,
        showWorks: false,
        showProjects: false
    },

    onLoad(options) {
        if (!data.isLoggedIn()) {
            this.setData({ errorText: '请先登录后再查看简历', showActions: false });
            return;
        }
        const input = options || {};
        const chatId = input.chatId || '';
        const msgId = input.msgId || '';

        // 来源一：聊天里求职者主动分享的简历卡片
        if (chatId && msgId) {
            const chatResume = data.getChatResumeView(chatId, msgId);
            if (!chatResume) {
                this.setData({ errorText: '简历消息不存在或已被移除', showActions: false });
                return;
            }
            const chatName = chatResume.name || '求职者';
            this.applyResumeView(chatResume, {
                name: chatName,
                appMeta: '来自聊天的简历 · 点击查看完整内容',
                showChat: false,
                showInvite: false,
                showActions: false
            });
            wx.setNavigationBarTitle({ title: chatName + ' · 简历' });
            return;
        }

        // 来源二：投递记录里的候选人简历（含完整联系方式，仅招聘者可见）
        if (data.getRole() !== 'recruiter') {
            this.setData({ errorText: '只有招聘者可以查看候选人简历', showActions: false });
            return;
        }
        const id = input.id || '';
        const app = data.getApplication(id);
        if (!app) {
            this.setData({ errorText: '投递记录不存在或已被移除', showActions: false });
            return;
        }
        const resume = data.getApplicationResume(id);
        const name = app.applicantName || '求职者';
        // 匹配度用完整简历计算（隐私过滤只影响展示字段，不影响招聘端本地评分）
        const job = app.jobId ? data.getJob(app.jobId) : null;
        const fullResume = data.getResumeByUser(app.applicantId);
        const match = (job && fullResume) ? ai.matchResumeToJob(fullResume, job) : null;
        // 暂存 AI 面试建议所需上下文（用完整简历，联系方式在 ai-cloud 内已脱敏）
        this.aiContext = (job && fullResume) ? { job: job, resume: fullResume, match: match } : null;
        this.applyResumeView(resume, {
            name: name,
            appId: id,
            appMeta: '投递于 ' + (app.appliedAt || '') + ' · ' + (app.jobTitle || ''),
            jobTitle: app.jobTitle || '',
            showChat: data.canChatWith(app.applicantId),
            showInvite: app.status !== 'interview' && app.status !== 'hired',
            showActions: true,
            match: match
        });
        wx.setNavigationBarTitle({ title: name + ' · 简历' });
    },

    // 两种来源共用同一套简历展示数据，全部在 JS 预计算
    applyResumeView(resume, meta) {
        const attachments = [];
        if (resume && Array.isArray(resume.attachments)) {
            for (let i = 0; i < resume.attachments.length; i += 1) {
                const item = resume.attachments[i];
                attachments.push({
                    id: item.id,
                    name: item.name,
                    ext: item.ext,
                    path: item.path,
                    sizeText: formatSize(item.size)
                });
            }
        }
        const name = meta.name || '求职者';
        const match = meta.match || null;
        this.setData({
            appId: meta.appId || '',
            name: name,
            avatarText: name.charAt(0),
            intent: resume ? resume.intent : '未填写求职意向',
            contactText: resume ? resume.contactText : '',
            intro: resume ? resume.intro : '',
            skillText: resume && resume.skills.length > 0 ? resume.skills.join(' · ') : '',
            showSkills: !!resume && resume.skills.length > 0,
            education: resume ? resume.education : [],
            works: resume ? resume.works : [],
            projects: resume ? resume.projects : [],
            attachments: attachments,
            showAttachments: attachments.length > 0,
            percentText: resume ? resume.percent + '%' : '0%',
            appMeta: meta.appMeta || '',
            jobTitle: meta.jobTitle || '',
            showChat: !!meta.showChat,
            showInvite: !!meta.showInvite,
            showActions: meta.showActions !== false,
            showMatch: !!match,
            matchScoreText: match ? match.scoreText : '',
            matchLevelText: match ? match.levelText : '',
            matchLevelClass: match ? match.levelClass : '',
            matchReasons: match ? match.reasons : [],
            matchGaps: match ? match.gaps : [],
            matchReasonText: match && match.reasons.length > 0 ? match.reasons[0] : '',
            matchGapText: match && match.gaps.length > 0 ? match.gaps[0] : '',
            showMatchGap: !!match && match.gaps.length > 0,
            emptyHintText: meta.showActions === false ? '可以返回聊天直接联系对方了解更多。' : '可以通过下方「打招呼」直接联系对方了解更多。',
            hasResume: !!resume && resume.hasContent,
            showContact: !!resume && resume.contactText !== '',
            showIntro: !!resume && resume.intro !== '',
            showEducation: !!resume && resume.education.length > 0,
            showWorks: !!resume && resume.works.length > 0,
            showProjects: !!resume && resume.projects.length > 0
        });
    },

    goBack() {
        wx.navigateBack({
            fail: () => wx.reLaunch({ url: '/pages/messages/messages' })
        });
    },

    previewAttachment(event) {
        const id = event.currentTarget.dataset.id;
        const list = this.data.attachments;
        let target = null;
        for (let i = 0; i < list.length; i += 1) {
            if (list[i].id === id) target = list[i];
        }
        if (!target) return;
        wx.openDocument({
            filePath: target.path,
            fileType: target.ext,
            showMenu: true,
            fail() {
                toast.show('预览失败，附件可能来自其他设备');
            }
        });
    },

    greet() {
        const id = this.data.appId;
        const app = data.getApplication(id);
        if (!app || !this.data.showChat) {
            toast.show('对方设置了不允许主动沟通');
            return;
        }
        const name = this.data.name;
        const chat = data.findOrCreateChat(app.applicantId || id, name, name.charAt(0), {
            jobTitle: app.jobTitle || '',
            salary: app.salary || ''
        });
        wx.navigateTo({ url: '/pages/chat/chat?id=' + chat.id });
    },

    invite() {
        wx.navigateTo({ url: '/pages/interview-invite/interview-invite?appId=' + this.data.appId });
    },

    // AI 面试建议：调用免密钥大模型生成针对性问题，失败时回退本地模板
    async aiPrep() {
        if (!this.aiContext) {
            toast.show('该简历没有关联职位，无法生成面试建议');
            return;
        }
        if (this.data.aiPrepLoading) return;
        if (this.data.showAiPrep && !this.data.aiPrepError) {
            this.setData({ showAiPrep: false });
            return;
        }
        this.setData({ aiPrepLoading: true, showAiPrep: true, aiPrepError: false });
        toast.show('AI 正在生成面试建议');
        const ctx = this.aiContext;
        const result = await aiCloud.interviewPrep(ctx.job, ctx.resume, ctx.match);
        if (!result.ok && !result.fallback) {
            const error = result.error || {};
            this.setData({ aiPrepLoading: false, aiPrepError: true, aiPrepSource: error.friendly || 'AI 暂时不可用' });
            toast.show(error.friendly || 'AI 生成失败，请重试');
            return;
        }
        const source = result.ok ? result.data : result.fallback;
        this.setData({
            aiPrepLoading: false,
            aiPrepFocus: source.focus || '',
            aiPrepQuestions: source.questions || [],
            aiPrepFlags: source.redFlags || [],
            showAiPrepFlags: (source.redFlags || []).length > 0,
            aiPrepSource: result.ok ? ('由 ' + (result.model || 'AI') + ' 生成，联系方式已脱敏') : '本地规则建议'
        });
    },

    goProgress() {
        wx.navigateTo({ url: '/pages/progress/progress?id=' + this.data.appId });
    }
});
