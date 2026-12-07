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

function markActive(list, activeId) {
    const result = [];
    for (let i = 0; i < list.length; i += 1) {
        const item = Object.assign({}, list[i]);
        item.chipClass = item.id === activeId ? 'active' : '';
        result.push(item);
    }
    return result;
}

Page({
    data: {
        tabItems: [],
        isRecruiter: false,
        // 求职者：技能选岗
        skills: [],
        activeId: 's001',
        activeSkill: null,
        jobs: [],
        showJobsEmpty: false,
        skillSubText: '',
        // 招聘者：候选人 / 简历管理
        applications: [],
        appsEmpty: false,
        overview: [],
        summaryText: '共 0 份投递',
        candidateTabs: [
            { key: 'all', text: '全部', chipClass: 'active' },
            { key: 'new', text: '新简历', chipClass: '' },
            { key: 'chatting', text: '已沟通', chipClass: '' },
            { key: 'interview', text: '待面试', chipClass: '' },
            { key: 'hired', text: '已录用', chipClass: '' },
            { key: 'rejected', text: '不合适', chipClass: '' }
        ],
        candidateTab: 'all',
        jobFilters: [],
        jobFilter: 'all',
        // 录用 / 撤销录用二次确认弹层
        showConfirm: false,
        confirmTitle: '',
        confirmDesc: '',
        confirmAction: '',
        confirmId: '',
        confirmName: '',
        confirmBtnText: ''
    },

    onLoad() {
        const skills = data.getSkills();
        const first = skills.length > 0 ? skills[0] : null;
        const activeId = first ? first.id : '';
        this.setData({
            skills: markActive(skills, activeId),
            activeId: activeId,
            activeSkill: first
        }, this.refresh);
    },

    onShow() {
        tabbar.sync();
        this.setData({ tabItems: tabbar.getTabs('skills') });
        const isRecruiter = data.isLoggedIn() && data.getRole() === 'recruiter';
        wx.setNavigationBarTitle({ title: isRecruiter ? '投递管理' : '技能选岗' });
        this.refresh();
    },

    refresh() {
        const isRecruiter = data.isLoggedIn() && data.getRole() === 'recruiter';
        if (isRecruiter) {
            this.loadApplications();
            return;
        }
        if (!this.data.activeSkill) return;
        const jobs = data.filterJobs({ skill: this.data.activeSkill.name });
        this.setData({
            isRecruiter: false,
            jobs: jobs,
            showJobsEmpty: jobs.length === 0,
            skillSubText: '根据「' + this.data.activeSkill.name + '」为你筛选'
        });
    },

    loadApplications() {
        const all = data.getReceivedApplications();
        const tab = this.data.candidateTab;
        const jobFilter = this.data.jobFilter;
        const items = [];
        let pending = 0;
        let newCount = 0;
        let chattingCount = 0;
        let interviewCount = 0;
        let hiredCount = 0;
        let rejectedCount = 0;

        // 职位筛选下拉项
        const jobFilters = [{ id: 'all', text: '全部职位', chipClass: jobFilter === 'all' ? 'active' : '' }];
        const seenJobs = {};
        for (let j = 0; j < all.length; j += 1) {
            const app = all[j];
            if (app.jobId && !seenJobs[app.jobId]) {
                seenJobs[app.jobId] = true;
                jobFilters.push({
                    id: app.jobId,
                    text: app.jobTitle || '职位',
                    chipClass: jobFilter === app.jobId ? 'active' : ''
                });
            }
        }

        for (let i = 0; i < all.length; i += 1) {
            const app = all[i];
            const status = app.status || 'submitted';
            if (status === 'submitted') { pending += 1; newCount += 1; }
            if (status === 'viewed') chattingCount += 1;
            if (status === 'interview') interviewCount += 1;
            if (status === 'hired') hiredCount += 1;
            if (status === 'rejected') rejectedCount += 1;

            // Tab 过滤
            if (tab === 'new' && status !== 'submitted') continue;
            if (tab === 'chatting' && status !== 'viewed') continue;
            if (tab === 'interview' && status !== 'interview') continue;
            if (tab === 'hired' && status !== 'hired') continue;
            if (tab === 'rejected' && status !== 'rejected') continue;
            // 职位过滤
            if (jobFilter !== 'all' && app.jobId !== jobFilter) continue;

            const resume = data.getResumeByUser(app.applicantId);
            const name = app.applicantName || '求职者';
            const skills = resume && Array.isArray(resume.skills) ? resume.skills.slice(0, 3) : [];
            let resumeMeta = '';
            let eduText = '';
            let workText = '';
            // 人岗匹配度：投递时即计算，列表直接展示，不必点进沟通/查看简历才看到
            const job = app.jobId ? data.getJob(app.jobId) : null;
            const match = (job && resume) ? ai.matchResumeToJob(resume, job) : null;
            if (resume) {
                const edu = resume.education && resume.education.length > 0 ? resume.education[0] : null;
                const exp = resume.works && resume.works.length > 0 ? resume.works[0] : null;
                eduText = edu ? [edu.school, edu.major, edu.degree].filter(x => x).join(' · ') : '';
                workText = exp ? [exp.company, exp.role].filter(x => x).join(' · ') : '';
                resumeMeta = [resume.intent || '', eduText, workText].filter(x => x).join(' · ');
            }
            items.push({
                id: app.id,
                jobTitle: app.jobTitle,
                applicantName: name,
                avatarText: name.charAt(0),
                salaryText: app.salary || '',
                metaText: '投递于 ' + app.appliedAt + (app.salary ? ' · 期望 ' + app.salary : ''),
                statusText: status === 'hired' ? '已录用' : (SHORT_STATUS[status] || '已投递'),
                statusClass: status === 'submitted' ? 'status-wait' : (status === 'hired' ? 'status-hired' : ''),
                showResumeMeta: resumeMeta !== '',
                resumeMeta: resumeMeta,
                showEdu: eduText !== '',
                eduText: eduText,
                showWork: workText !== '',
                workText: workText,
                showSkills: skills.length > 0,
                skills: skills,
                showMatch: !!match,
                matchScoreText: match ? match.scoreText : '',
                matchLevelText: match ? match.levelText : '',
                matchLevelClass: match ? match.levelClass : '',
                matchReasonText: match && match.reasons.length > 0 ? match.reasons[0] : '',
                showChat: status !== 'rejected',
                showInvite: status !== 'rejected' && status !== 'interview' && status !== 'hired',
                showViewed: status === 'submitted',
                showReject: status !== 'rejected' && status !== 'hired',
                showHire: status !== 'hired' && status !== 'rejected',
                showRevert: status === 'hired',
                favoriteText: data.isFavoriteJob(app.applicantId) ? '已收藏' : '收藏'
            });
        }
        const tabs = [];
        const counts = { all: all.length, new: newCount, chatting: chattingCount, interview: interviewCount, hired: hiredCount, rejected: rejectedCount };
        const source = this.data.candidateTabs;
        for (let i = 0; i < source.length; i += 1) {
            const t = Object.assign({}, source[i]);
            t.chipClass = t.key === tab ? 'active' : '';
            t.countText = String(counts[t.key]);
            t.showCount = counts[t.key] > 0;
            tabs.push(t);
        }
        const overview = [
            { value: String(all.length), label: '收到投递' },
            { value: String(newCount), label: '新简历' },
            { value: String(chattingCount + interviewCount), label: '沟通/面试' },
            { value: String(hiredCount), label: '已录用' }
        ];
        this.setData({
            isRecruiter: true,
            applications: items,
            appsEmpty: items.length === 0,
            overview: overview,
            candidateTabs: tabs,
            jobFilters: jobFilters,
            summaryText: '共 ' + all.length + ' 份投递 · ' + pending + ' 份新简历待处理'
        });
    },

    setCandidateTab(event) {
        const key = event.currentTarget.dataset.key;
        this.setData({ candidateTab: key }, this.loadApplications);
    },

    setJobFilter(event) {
        const id = event.currentTarget.dataset.id;
        this.setData({ jobFilter: id }, this.loadApplications);
    },

    selectSkill(event) {
        const id = event.currentTarget.dataset.id;
        let active = null;
        for (let i = 0; i < this.data.skills.length; i += 1) {
            if (this.data.skills[i].id === id) active = this.data.skills[i];
        }
        if (!active) return;
        this.setData({
            activeId: id,
            activeSkill: active,
            skills: markActive(this.data.skills, id)
        }, this.refresh);
    },

    // 整张候选人卡片可点，直接进入完整简历；卡片内按钮用 catchtap 阻止冒泡
    openCandidate(event) {
        const id = event.currentTarget.dataset.id;
        if (!id) return;
        wx.navigateTo({
            url: '/pages/candidate-resume/candidate-resume?id=' + id,
            fail: () => toast.show('打开简历失败，请重试')
        });
    },

    findReceived(id) {
        const applications = data.getReceivedApplications();
        for (let i = 0; i < applications.length; i += 1) {
            if (applications[i].id === id) return applications[i];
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
        if (action === 'hire') {
            this.openHireConfirm(id);
            return;
        }
        if (action === 'revertHire') {
            this.openRevertConfirm(id);
            return;
        }
        if (action === 'progress') {
            wx.navigateTo({ url: '/pages/candidate-resume/candidate-resume?id=' + id });
            return;
        }
        if (action === 'invite') {
            wx.navigateTo({ url: '/pages/interview-invite/interview-invite?appId=' + id });
            return;
        }
        if (action === 'interviews') {
            wx.navigateTo({ url: '/pages/interviews/interviews' });
            return;
        }
        if (action === 'viewed') {
            const saved = data.updateApplicationStatus(id, 'viewed');
            if (!saved) {
                toast.show('操作失败，请重试');
                return;
            }
            toast.show('已标记为查看');
            this.loadApplications();
            return;
        }
        if (action === 'chat') {
            const applications = data.getReceivedApplications();
            let target = null;
            for (let i = 0; i < applications.length; i += 1) {
                if (applications[i].id === id) target = applications[i];
            }
            if (!target) return;
            if (!data.canChatWith(target.applicantId || '')) {
                toast.show('对方已设置不接收主动沟通');
                return;
            }
            const name = target.applicantName || '求职者';
            const chat = data.findOrCreateChat(target.applicantId || id, name, name.charAt(0), {
                jobTitle: target.jobTitle,
                salary: target.salary || ''
            });
            wx.navigateTo({ url: '/pages/chat/chat?id=' + chat.id });
            return;
        }
        if (action === 'reject') {
            const saved = data.updateApplicationStatus(id, 'rejected');
            if (!saved) {
                toast.show('操作失败，请重试');
                return;
            }
            toast.show('已标记不合适');
            this.loadApplications();
            return;
        }
        if (action === 'favorite') {
            const applications = data.getReceivedApplications();
            let applicantId = id;
            for (let i = 0; i < applications.length; i += 1) {
                if (applications[i].id === id) applicantId = applications[i].applicantId || id;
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

    goFavoriteCandidates() {
        wx.navigateTo({ url: '/pages/favorite-candidates/favorite-candidates' });
    },

    goPostJob() {
        wx.navigateTo({ url: '/pages/post-job/post-job' });
    },

    goJob(event) {
        wx.navigateTo({ url: '/pages/job-detail/job-detail?id=' + event.currentTarget.dataset.id });
    },

    goJobs() {
        wx.reLaunch({ url: '/pages/jobs/jobs' });
    },

    onTabTap(event) {
        const key = event.currentTarget.dataset.key;
        tabbar.go(key);
    }
});
