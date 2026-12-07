const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');
const tabbar = require('../../utils/tabbar.js');
const ai = require('../../utils/ai.js');

const SHORT_STATUS = {
    submitted: '待处理',
    viewed: '已查看',
    interview: '已邀面试',
    hired: '已录用',
    rejected: '不合适'
};

function markActive(list, active, field) {
    const result = [];
    for (let i = 0; i < list.length; i += 1) {
        const item = Object.assign({}, list[i]);
        item.chipClass = item[field] === active ? 'active' : '';
        result.push(item);
    }
    return result;
}

const STATUS_TABS = [
    { key: 'all', text: '全部' },
    { key: 'submitted', text: '待处理' },
    { key: 'viewed', text: '已查看' },
    { key: 'interview', text: '已邀面试' },
    { key: 'hired', text: '已录用' },
    { key: 'rejected', text: '不合适' }
];

// 招聘者「待处理投递」独立页：收到的投递都在这里处理，字段全部 JS 预计算
Page({
    data: {
        tabItems: [],
        loggedIn: false,
        isRecruiter: false,
        overview: [],
        summaryText: '',
        statusTabs: [],
        statusTab: 'all',
        jobFilters: [],
        jobFilter: 'all',
        // 从职位管理「查看投递」进入时按该岗位锁定，只看这个岗位的投递人
        pageTitle: '待处理投递',
        lockedJobId: '',
        lockedJobTitle: '',
        emptyText: '没有符合条件的投递',
        applications: [],
        appsEmpty: false,
        // 录用二次确认 / 撤销录用确认弹层
        showConfirm: false,
        confirmTitle: '',
        confirmDesc: '',
        confirmAction: '',
        confirmId: '',
        confirmName: '',
        confirmBtnText: ''
    },

    onLoad(options) {
        const input = options || {};
        if (!input.jobId) return;
        const job = data.getJob(input.jobId);
        // 只接受本人职位，避免直接改 URL 看别人的投递
        if (!job || !data.isJobOwnedBy(job, data.getCurrentUserId())) return;
        this.setData({
            pageTitle: '岗位投递',
            lockedJobId: input.jobId,
            lockedJobTitle: job.title || '该职位',
            jobFilter: input.jobId,
            emptyText: '该职位暂时还没有人投递'
        });
    },

    onShow() {
        tabbar.sync();
        this.setData({ tabItems: tabbar.getTabs('home') });
        wx.setNavigationBarTitle({ title: this.data.pageTitle });
        this.refresh();
    },

    refresh() {
        if (!data.isLoggedIn() || data.getRole() !== 'recruiter') {
            this.setData({
                loggedIn: false,
                isRecruiter: false,
                applications: [],
                appsEmpty: true,
                overview: [],
                statusTabs: [],
                jobFilters: [],
                summaryText: ''
            });
            return;
        }
        this.setData({ loggedIn: true, isRecruiter: true });
        this.loadApplications();
    },

    loadApplications() {
        // 待处理优先：submitted > viewed > interview > hired > rejected
        const priority = { submitted: 0, viewed: 1, interview: 2, hired: 3, rejected: 4 };
        let all = data.getReceivedApplications().slice().sort(function (a, b) {
            const pa = priority[a.status || 'submitted'];
            const pb = priority[b.status || 'submitted'];
            return pa - pb;
        });
        // 从职位管理进来只保留该岗位的投递记录
        const lockedJobId = this.data.lockedJobId;
        if (lockedJobId) {
            const jobOnly = [];
            for (let i = 0; i < all.length; i += 1) {
                if (all[i].jobId === lockedJobId) jobOnly.push(all[i]);
            }
            all = jobOnly;
        }
        const tab = this.data.statusTab;
        const jobFilter = this.data.jobFilter;

        // 状态计数与职位筛选下拉
        const counts = { all: all.length, submitted: 0, viewed: 0, interview: 0, hired: 0, rejected: 0 };
        const jobFilters = [{ id: 'all', text: '全部职位' }];
        const seenJobs = {};
        for (let i = 0; i < all.length; i += 1) {
            const app = all[i];
            const status = app.status || 'submitted';
            if (counts[status] !== undefined) counts[status] += 1;
            if (app.jobId && !seenJobs[app.jobId]) {
                seenJobs[app.jobId] = true;
                jobFilters.push({ id: app.jobId, text: app.jobTitle || '职位' });
            }
        }
        const statusTabs = markActive(STATUS_TABS, tab, 'key');
        for (let i = 0; i < statusTabs.length; i += 1) {
            statusTabs[i].countText = String(counts[statusTabs[i].key]);
            statusTabs[i].showCount = counts[statusTabs[i].key] > 0;
        }
        const markedJobFilters = markActive(jobFilters, jobFilter, 'id');

        // 概览：全部投递 / 待处理 / 已邀面试 / 已录用
        const overview = [
            { value: String(all.length), label: '收到投递' },
            { value: String(counts.submitted), label: '待处理' },
            { value: String(counts.interview), label: '已邀面试' },
            { value: String(counts.hired), label: '已录用' }
        ];

        const items = [];
        for (let i = 0; i < all.length; i += 1) {
            const app = all[i];
            const status = app.status || 'submitted';
            if (tab !== 'all' && status !== tab) continue;
            if (jobFilter !== 'all' && app.jobId !== jobFilter) continue;

            const name = app.applicantName || '求职者';
            const resume = data.getResumeByUser(app.applicantId);
            const skills = resume && Array.isArray(resume.skills) ? resume.skills.slice(0, 4) : [];
            let summary = '';
            let eduText = '';
            let workText = '';
            if (resume) {
                const edu = resume.education && resume.education.length > 0 ? resume.education[0] : null;
                const exp = resume.works && resume.works.length > 0 ? resume.works[0] : null;
                eduText = edu ? [edu.school, edu.major, edu.degree].filter(function (x) { return x; }).join(' · ') : '';
                workText = exp ? [exp.company, exp.role].filter(function (x) { return x; }).join(' · ') : '';
                summary = [resume.intent || '', eduText, workText].filter(function (x) { return x; }).join(' · ');
            }
            // 人岗匹配度：用候选人的完整简历和投递职位本地计算，供筛选时参考
            const job = app.jobId ? data.getJob(app.jobId) : null;
            const match = (job && resume) ? ai.matchResumeToJob(resume, job) : null;
            items.push({
                id: app.id,
                applicantId: app.applicantId || app.id,
                applicantName: name,
                avatarText: name.charAt(0),
                jobTitle: app.jobTitle,
                salaryText: app.salary || '',
                metaText: '投递于 ' + app.appliedAt + (app.salary ? ' · 期望 ' + app.salary : ''),
                statusText: status === 'hired' ? '已录用' : (SHORT_STATUS[status] || '已投递'),
                statusClass: status === 'submitted' ? 'status-wait' : (status === 'hired' ? 'status-hired' : ''),
                showSummary: summary !== '',
                summaryText: summary,
                showEdu: eduText !== '',
                eduText: eduText,
                showWork: workText !== '',
                workText: workText,
                showSkills: skills.length > 0,
                skillTags: skills,
                showMatch: !!match,
                matchScoreText: match ? match.scoreText : '',
                matchLevelText: match ? match.levelText : '',
                matchLevelClass: match ? match.levelClass : '',
                matchReasonText: match && match.reasons.length > 0 ? match.reasons[0] : '',
                matchGapText: match && match.gaps.length > 0 ? match.gaps[0] : '',
                showMatchGap: !!match && match.gaps.length > 0,
                showChat: status !== 'rejected',
                showInvite: status !== 'rejected' && status !== 'interview' && status !== 'hired',
                showViewed: status === 'submitted',
                showReject: status !== 'rejected' && status !== 'hired',
                showHire: status !== 'hired' && status !== 'rejected',
                showRevert: status === 'hired',
                favoriteText: data.isFavoriteJob(app.applicantId || app.id) ? '已收藏' : '收藏'
            });
        }

        this.setData({
            overview: overview,
            statusTabs: statusTabs,
            jobFilters: markedJobFilters,
            applications: items,
            appsEmpty: items.length === 0,
            summaryText: '共 ' + all.length + ' 份投递 · ' + counts.submitted + ' 份待处理'
        });
    },

    setStatusTab(event) {
        const key = event.currentTarget.dataset.key;
        this.setData({ statusTab: key }, this.loadApplications);
    },

    setJobFilter(event) {
        if (this.data.lockedJobId) return;
        const id = event.currentTarget.dataset.id;
        this.setData({ jobFilter: id }, this.loadApplications);
    },

    // 岗位投递视图里可以主动切回全部投递
    clearJobLock() {
        const self = this;
        this.setData({
            pageTitle: '待处理投递',
            lockedJobId: '',
            lockedJobTitle: '',
            jobFilter: 'all',
            emptyText: '没有符合条件的投递'
        }, function () {
            wx.setNavigationBarTitle({ title: '待处理投递' });
            self.loadApplications();
        });
    },

    findReceived(id) {
        const received = data.getReceivedApplications();
        for (let i = 0; i < received.length; i += 1) {
            if (received[i].id === id) return received[i];
        }
        return null;
    },

    openHireConfirm(id) {
        const app = this.findReceived(id);
        const name = app ? (app.applicantName || '该候选人') : '该候选人';
        this.setData({
            showConfirm: true,
            confirmTitle: '确认录用人选？',
            confirmDesc: '确认后将向「' + name + '」发送录用通知。若误操作，可在投递列表中撤销录用。',
            confirmAction: 'hire',
            confirmId: id,
            confirmName: name,
            confirmBtnText: '确认录用'
        });
    },

    openRevertConfirm(id) {
        const app = this.findReceived(id);
        const name = app ? (app.applicantName || '该候选人') : '该候选人';
        this.setData({
            showConfirm: true,
            confirmTitle: '撤销录用？',
            confirmDesc: '将「' + name + '」的投递恢复为待处理状态，可重新安排面试或再次录用。',
            confirmAction: 'revertHire',
            confirmId: id,
            confirmName: name,
            confirmBtnText: '撤销录用'
        });
    },

    closeConfirm() {
        this.setData({ showConfirm: false });
    },

    noop() {},

    confirmAction() {
        const action = this.data.confirmAction;
        const id = this.data.confirmId;
        if (!action || !id) return;
        let saved = false;
        let okText = '';
        if (action === 'hire') {
            saved = data.updateApplicationStatus(id, 'hired');
            okText = '已标记录用';
        } else if (action === 'revertHire') {
            saved = data.revertApplicationHire(id);
            okText = '已撤销录用，投递恢复处理中';
        }
        toast.show(saved ? okText : '操作失败，请重试');
        this.setData({ showConfirm: false });
        if (saved) this.loadApplications();
    },

    handleAppAction(event) {
        const id = event.currentTarget.dataset.id;
        const action = event.currentTarget.dataset.action;
        if (!id) return;

        if (action === 'progress') {
            wx.navigateTo({ url: '/pages/candidate-resume/candidate-resume?id=' + id });
            return;
        }
        if (action === 'invite') {
            wx.navigateTo({ url: '/pages/interview-invite/interview-invite?appId=' + id });
            return;
        }
        // 录用属于不可逆操作，先弹确认框防止误触
        if (action === 'hire') {
            this.openHireConfirm(id);
            return;
        }
        // 撤销录用也需确认
        if (action === 'revertHire') {
            this.openRevertConfirm(id);
            return;
        }
        if (action === 'viewed' || action === 'reject') {
            const status = action === 'viewed' ? 'viewed' : 'rejected';
            const saved = data.updateApplicationStatus(id, status);
            toast.show(saved ? (status === 'viewed' ? '已标记为查看' : '已标记不合适') : '操作失败');
            if (saved) this.loadApplications();
            return;
        }
        if (action === 'chat') {
            const received = data.getReceivedApplications();
            let target = null;
            for (let i = 0; i < received.length; i += 1) {
                if (received[i].id === id) { target = received[i]; break; }
            }
            if (!target) return;
            const name = target.applicantName || '求职者';
            const chat = data.findOrCreateChat(target.applicantId || id, name, name.charAt(0), {
                jobTitle: target.jobTitle,
                salary: target.salary || ''
            });
            wx.navigateTo({ url: '/pages/chat/chat?id=' + chat.id });
            return;
        }
        if (action === 'favorite') {
            const received = data.getReceivedApplications();
            let applicantId = id;
            for (let i = 0; i < received.length; i += 1) {
                if (received[i].id === id) { applicantId = received[i].applicantId || id; break; }
            }
            const result = data.toggleCandidateFavorite(applicantId);
            if (result === null) {
                toast.show('请先登录');
                return;
            }
            toast.show(result ? '已收藏候选人' : '已取消收藏');
            this.loadApplications();
        }
    },

    goWorkbench() {
        wx.reLaunch({ url: '/pages/index/index' });
    },

    onTabTap(event) {
        const key = event.currentTarget.dataset.key;
        tabbar.go(key);
    }
});
