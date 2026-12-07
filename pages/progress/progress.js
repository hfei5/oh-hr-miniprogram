const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');

const STATE_TEXT = {
    done: '已完成',
    current: '进行中',
    todo: '待进行',
    skipped: '未进入'
};

Page({
    data: {
        appId: '',
        found: false,
        loggedIn: false,
        isRecruiter: false,
        jobTitle: '',
        company: '',
        salary: '',
        statusLabel: '',
        appliedText: '',
        candidateText: '',
        nodes: [],
        showInterviewEntry: false,
        interviewId: '',
        resume: null,
        showResume: false,
        resumeEmpty: false,
        resumeSkillText: '',
        resumePercentText: '',
        resumeTitle: '本次投递附上的简历',
        showEducation: false,
        showWorks: false,
        showProjects: false,
        showResumeIntro: false,
        showResumeContact: false,
        showResumeSkills: false,
        showResumeAttachments: false,
        resumeAttachments: []
    },

    formatAttachSize(size) {
        if (typeof size !== 'number' || size <= 0) return '未知大小';
        if (size < 1024) return size + ' B';
        if (size < 1024 * 1024) return (Math.round(size / 1024 * 10) / 10) + ' KB';
        return (Math.round(size / 1024 / 1024 * 10) / 10) + ' MB';
    },

    onLoad(options) {
        const id = options && options.id ? options.id : '';
        this.setData({ appId: id });
    },

    onShow() {
        this.load();
    },

    load() {
        const appId = this.data.appId;
        const app = data.getApplication(appId);
        if (!app || !data.isLoggedIn()) {
            this.setData({ found: false, nodes: [], showResume: false });
            return;
        }
        const isRecruiter = data.getRole() === 'recruiter';
        const timeline = data.getApplicationTimeline(appId);
        const nodes = [];
        let interviewId = '';
        for (let i = 0; i < timeline.length; i += 1) {
            const node = timeline[i];
            nodes.push({
                key: node.key,
                title: node.title,
                desc: node.desc,
                timeText: node.time ? node.time : '—',
                stateText: STATE_TEXT[node.state] || '待进行',
                nodeClass: 'timeline-node ' + node.state,
                dotClass: 'timeline-dot ' + node.state,
                dotText: node.state === 'done' ? '✓' : (node.state === 'current' ? '•' : (node.state === 'skipped' ? '–' : String(i + 1))),
                showInterview: node.showInterview
            });
            if (node.showInterview && node.interviewId) {
                interviewId = node.interviewId;
                nodes[nodes.length - 1].showInterview = false;
            }
        }
        const resume = data.getApplicationResume(appId);
        const showResume = !!resume && resume.hasContent;
        const resumeAttachments = [];
        if (showResume && Array.isArray(resume.attachments)) {
            for (let i = 0; i < resume.attachments.length; i += 1) {
                const item = resume.attachments[i];
                const dot = typeof item.name === 'string' ? item.name.lastIndexOf('.') : -1;
                const ext = item.ext || (dot > 0 ? item.name.slice(dot + 1).toLowerCase() : '');
                resumeAttachments.push({
                    id: item.id,
                    name: item.name,
                    extText: ext ? ext.toUpperCase() : '文件',
                    sizeText: this.formatAttachSize(item.size),
                    path: item.path,
                    ext: ext
                });
            }
        }
        this.setData({
            found: true,
            loggedIn: true,
            isRecruiter: isRecruiter,
            jobTitle: app.jobTitle || '职位',
            company: app.company || '',
            salary: app.salary || '',
            statusLabel: data.APP_STATUS[app.status] || '已投递',
            appliedText: '投递于 ' + (app.appliedAt || '—'),
            candidateText: isRecruiter ? ('候选人：' + (app.applicantName || '求职者')) : ('投递企业：' + (app.company || '企业')),
            nodes: nodes,
            showInterviewEntry: interviewId !== '',
            interviewId: interviewId,
            resume: resume,
            showResume: showResume,
            resumeEmpty: !showResume,
            resumeSkillText: showResume && resume.skills.length > 0 ? resume.skills.join(' · ') : '',
            resumePercentText: showResume ? ('完整度 ' + resume.percent + '%') : '',
            resumeTitle: isRecruiter ? '候选人简历' : '本次投递附上的简历',
            showEducation: showResume && resume.education.length > 0,
            showWorks: showResume && resume.works.length > 0,
            showProjects: showResume && resume.projects.length > 0,
            showResumeIntro: showResume && resume.intro !== '',
            showResumeContact: showResume && resume.contactText !== '',
            showResumeSkills: showResume && resume.skills.length > 0,
            showResumeAttachments: resumeAttachments.length > 0,
            resumeAttachments: resumeAttachments
        });
    },

    previewResumeAttachment(event) {
        const id = event.currentTarget.dataset.id;
        const list = this.data.resumeAttachments || [];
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

    goJob() {
        const app = data.getApplication(this.data.appId);
        if (!app || !app.jobId) return;
        wx.navigateTo({ url: '/pages/job-detail/job-detail?id=' + app.jobId });
    },

    goInterview() {
        wx.navigateTo({
            url: '/pages/interviews/interviews' + (this.data.interviewId ? '?id=' + this.data.interviewId : '')
        });
    },

    goResume() {
        wx.navigateTo({ url: '/pages/resume/resume' });
    },

    goApplications() {
        wx.navigateTo({ url: '/pages/applications/applications' });
    },

    goReceived() {
        wx.reLaunch({ url: '/pages/skills/skills' });
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login' });
    }
});
