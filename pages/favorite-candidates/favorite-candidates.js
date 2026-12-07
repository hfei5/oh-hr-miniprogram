const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');
const ai = require('../../utils/ai.js');

// 招聘者收藏的候选人：按账号隔离，按收藏顺序展示，并直接带出人岗匹配度
Page({
    data: {
        loggedIn: false,
        isRecruiter: false,
        items: [],
        empty: false,
        emptyText: ''
    },

    onShow() {
        wx.setNavigationBarTitle({ title: '收藏的候选人' });
        this.refresh();
    },

    refresh() {
        if (!data.isLoggedIn()) {
            this.setData({
                loggedIn: false,
                isRecruiter: false,
                items: [],
                empty: true,
                emptyText: '登录后查看收藏的候选人'
            });
            return;
        }
        if (data.getRole() !== 'recruiter') {
            this.setData({
                loggedIn: true,
                isRecruiter: false,
                items: [],
                empty: true,
                emptyText: '只有招聘者账号可以收藏候选人'
            });
            return;
        }

        const ids = data.getFavoriteCandidateIds();
        const applications = data.getReceivedApplications();
        const items = [];
        for (let i = 0; i < ids.length; i += 1) {
            const applicantId = ids[i];
            let app = null;
            for (let k = 0; k < applications.length; k += 1) {
                if ((applications[k].applicantId || applications[k].id) === applicantId) {
                    app = applications[k];
                    break;
                }
            }
            const resume = data.getResumeByUser(applicantId);
            const name = (resume && resume.name) || (app && app.applicantName) || '候选人';
            const skills = resume && Array.isArray(resume.skills) ? resume.skills.slice(0, 4) : [];
            const job = app && app.jobId ? data.getJob(app.jobId) : null;
            const match = (job && resume) ? ai.matchResumeToJob(resume, job) : null;
            items.push({
                applicantId: applicantId,
                appId: app ? app.id : '',
                name: name,
                avatarText: name.charAt(0),
                jobText: app ? ('投递职位：' + (app.jobTitle || '职位')) : '暂未关联投递职位',
                metaText: app ? ('投递于 ' + (app.appliedAt || '') + (app.salary ? ' · 期望 ' + app.salary : '')) : '对方尚未投递你的职位',
                showSkills: skills.length > 0,
                skills: skills,
                showMatch: !!match,
                matchScoreText: match ? match.scoreText : '',
                matchLevelText: match ? match.levelText : '',
                matchLevelClass: match ? match.levelClass : '',
                matchReasonText: match && match.reasons.length > 0 ? match.reasons[0] : ''
            });
        }
        this.setData({
            loggedIn: true,
            isRecruiter: true,
            items: items,
            empty: items.length === 0,
            emptyText: '还没有收藏候选人，可在候选人管理里点「收藏」'
        });
    },

    openResume(event) {
        const appId = event.currentTarget.dataset.appid;
        if (!appId) {
            toast.show('该候选人暂无关联的投递简历');
            return;
        }
        wx.navigateTo({
            url: '/pages/candidate-resume/candidate-resume?id=' + appId,
            fail: () => toast.show('打开简历失败，请重试')
        });
    },

    chat(event) {
        const id = event.currentTarget.dataset.id;
        const name = event.currentTarget.dataset.name || '候选人';
        if (!id) return;
        const chat = data.findOrCreateChat(id, name, name.charAt(0), {});
        wx.navigateTo({ url: '/pages/chat/chat?id=' + chat.id });
    },

    removeFavorite(event) {
        const id = event.currentTarget.dataset.id;
        const result = data.toggleCandidateFavorite(id);
        if (result === null) {
            toast.show('请先登录');
            return;
        }
        toast.show('已取消收藏');
        this.refresh();
    },

    goCandidates() {
        wx.reLaunch({ url: '/pages/skills/skills' });
    }
});
