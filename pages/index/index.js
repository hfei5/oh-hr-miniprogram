const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');
const tabbar = require('../../utils/tabbar.js');
const adminGuard = require('../../utils/admin-guard.js');

const HOT_KEYWORDS = [
    { key: 'arkts', text: 'ArkTS' },
    { key: 'system', text: '系统框架' },
    { key: 'campus', text: '校招' },
    { key: 'test', text: '测试开发' }
];

// 工作台的「招聘管理」大卡片模板：数量文案在 JS 里预计算，WXML 只用简单变量
const MANAGE_ENTRIES = [
    { key: 'candidates', icon: '人', title: '候选人管理', desc: '筛选简历、沟通、邀请面试与录用' },
    { key: 'jobs', icon: '岗', title: '岗位管理', desc: '发布、编辑、刷新与上下架职位' },
    { key: 'interviews', icon: '面', title: '面试日程', desc: '查看邀请与候选人的确认状态' },
    { key: 'stats', icon: '数', title: '数据统计', desc: '查看投递漏斗与职位表现' }
];

Page({
    data: {
        tabItems: [],
        keyword: '',
        searchPlaceholder: '搜索职位、企业或技术技能',
        entries: [
            { key: 'campus', icon: '校', text: '校园招聘', path: '/pages/jobs/jobs?type=campus', color: '#e6f2f1' },
            { key: 'social', icon: '社', text: '社会招聘', path: '/pages/jobs/jobs?type=social', color: '#e8f1fa' },
            { key: 'skill', icon: '技', text: '技能匹配', path: '/pages/jobs/jobs', color: '#eef0fb' },
            { key: 'company', icon: '企', text: '生态企业', path: '/pages/companies/companies', color: '#fbf1e4' },
            { key: 'application', icon: '投', text: '我的投递', path: '/pages/applications/applications', color: '#ebf2eb' }
        ],
        hotKeywords: HOT_KEYWORDS,
        manageEntries: [],
        skills: [],
        jobItems: [],
        unreadCount: 0,
        showUnread: false,
        role: 'seeker',
        roleLabel: '求职者',
        isRecruiter: false,
        actionText: '我的投递',
        loggedIn: false,
        greetingText: '登录后解锁投递、收藏与消息',
        heroStatText: '',
        showInterviewBanner: false,
        interviewBannerText: '',
        // 招聘者工作台
        recruiterStats: [],
        pendingApps: [],
        interviewItems: [],
        showPending: false,
        showPendingEmpty: false,
        showInterviewList: false,
        showInterviewEmpty: false
    },

    onShow() {
        // 管理员账号不能落回普通首页，直接拉回举报后台
        if (adminGuard.enforce()) return;
        tabbar.sync();
        this.setData({ tabItems: tabbar.getTabs('home') });
        this.refresh();
        // 云端数据到达后自动刷新首页
        getApp().cloudUpdateHandler = () => this.refresh();
    },

    refresh() {
        const visibleJobs = data.getVisibleJobs();
        const skills = data.getSkills();
        const messages = data.getMessages();
        let unread = 0;
        for (let i = 0; i < messages.length; i += 1) {
            if (messages[i].unread) unread += 1;
        }
        const role = data.getRole();
        const loggedIn = data.isLoggedIn();
        const isRecruiter = loggedIn && role === 'recruiter';
        const account = data.getCurrentAccount();
        const profile = data.getProfile();
        const name = (profile.nickname && profile.nickname.trim())
            || (account && account.nickname)
            || '朋友';
        const roleLabel = isRecruiter ? '招聘者' : '求职者';

        const patch = {
            skills: skills,
            unreadCount: unread,
            showUnread: unread > 0,
            role: role,
            roleLabel: roleLabel,
            isRecruiter: isRecruiter,
            actionText: isRecruiter ? '发布职位' : '我的投递',
            loggedIn: loggedIn
        };

        if (isRecruiter) {
            this.fillRecruiter(patch, name);
        } else {
            this.fillSeeker(patch, visibleJobs, skills, name, loggedIn);
        }
        this.setData(patch);
    },

    fillSeeker(patch, visibleJobs, skills, name, loggedIn) {
        // 所有展示字段先在 JS 里算好，WXML 只绑定简单变量
        const jobItems = [];
        const list = visibleJobs.slice(0, 4);
        for (let i = 0; i < list.length; i += 1) {
            const job = list[i];
            let badgeText = '';
            let badgeClass = '';
            if (loggedIn && data.hasApplied(job.id)) {
                badgeText = '已投递';
                badgeClass = 'applied';
            } else if (loggedIn && data.isFavorite(job.id)) {
                badgeText = '已收藏';
                badgeClass = 'favorited';
            } else if (i === 0) {
                badgeText = '最新';
                badgeClass = 'fresh';
            }
            jobItems.push({
                id: job.id,
                title: job.title,
                metaText: job.company + ' · ' + job.city + ' · ' + job.experience,
                tags: Array.isArray(job.tags) ? job.tags.slice(0, 3) : [],
                salary: job.salary,
                postedText: job.postedAt || '',
                showPosted: !!job.postedAt,
                badgeText: badgeText,
                badgeClass: badgeClass,
                showBadge: badgeText !== ''
            });
        }
        const pendingCount = data.getPendingInterviewCount();
        patch.jobItems = jobItems;
        patch.greetingText = loggedIn ? ('你好，' + name + ' · ' + '求职者') : '登录后解锁投递、收藏与消息';
        patch.heroStatText = '在招 ' + visibleJobs.length + ' 个职位 · ' + skills.length + ' 个技术方向';
        patch.showInterviewBanner = loggedIn && pendingCount > 0;
        patch.interviewBannerText = '你有 ' + pendingCount + ' 个面试邀请待确认，去看看 →';
    },

    fillRecruiter(patch, name) {
        const myJobs = data.getMyJobs();
        const received = data.getReceivedApplications();
        const interviews = data.getSentInterviews();
        let online = 0;
        for (let i = 0; i < myJobs.length; i += 1) {
            if (myJobs[i].status !== 'offline') online += 1;
        }
        let pending = 0;
        for (let i = 0; i < received.length; i += 1) {
            if (received[i].status === 'submitted' || received[i].status === 'viewed') pending += 1;
        }
        patch.recruiterStats = [
            { value: online, label: '在招职位' },
            { value: received.length, label: '收到投递' },
            { value: pending, label: '待处理' },
            { value: interviews.length, label: '面试安排' }
        ];

        patch.greetingText = '你好，' + name + ' · 招聘工作台';
        patch.heroStatText = '';

        // 待处理投递：丰富卡片，候选人信息 + 简历摘要 + 技能标签 + 快捷操作，全部字段在 JS 预计算
        const pendingApps = [];
        for (let i = 0; i < received.length && pendingApps.length < 3; i += 1) {
            const item = received[i];
            if (item.status !== 'submitted' && item.status !== 'viewed') continue;
            const status = item.status;
            const appName = item.applicantName || '求职者';
            const resume = data.getResumeByUser(item.applicantId);
            let skillTags = [];
            let summary = '';
            if (resume) {
                if (Array.isArray(resume.skills)) skillTags = resume.skills.slice(0, 3);
                const intent = resume.intent || '';
                const edu = resume.education && resume.education.length > 0 ? resume.education[0].school : '';
                const exp = resume.works && resume.works.length > 0 ? resume.works[0].company : '';
                summary = [intent, edu, exp].filter(function (x) { return x; }).join(' · ');
            }
            pendingApps.push({
                id: item.id,
                applicantId: item.applicantId || item.id,
                applicantName: appName,
                avatarText: appName.charAt(0),
                jobTitle: item.jobTitle,
                salaryText: item.salary || '',
                metaText: '投递于 ' + item.appliedAt + (item.salary ? ' · 期望 ' + item.salary : ''),
                statusText: status === 'viewed' ? '已查看' : '待处理',
                statusClass: status === 'submitted' ? 'status-new' : 'status-viewed',
                summaryText: summary,
                showSummary: summary !== '',
                skillTags: skillTags,
                showSkills: skillTags.length > 0,
                showGreet: true,
                showInvite: status !== 'interview',
                showViewed: status === 'submitted'
            });
        }
        const interviewItems = [];
        for (let i = 0; i < interviews.length && interviewItems.length < 3; i += 1) {
            const item = interviews[i];
            interviewItems.push({
                id: item.id,
                title: item.jobTitle + ' · ' + item.applicantName,
                metaText: item.date.slice(5) + ' ' + item.time + ' · ' + item.mode,
                statusText: data.INTERVIEW_STATUS[item.status] || '待确认'
            });
        }
        const manageEntries = [];
        for (let i = 0; i < MANAGE_ENTRIES.length; i += 1) {
            const entry = MANAGE_ENTRIES[i];
            // 数据统计只做入口不显示数字；其余入口各自显示对应数量
            const count = entry.key === 'candidates' ? pending
                : (entry.key === 'jobs' ? online
                    : (entry.key === 'interviews' ? interviews.length : 0));
            const countLabel = entry.key === 'candidates' ? '待处理'
                : (entry.key === 'jobs' ? '在招' : '已安排');
            manageEntries.push({
                key: entry.key,
                icon: entry.icon,
                title: entry.title,
                desc: entry.desc,
                countText: String(count),
                countLabel: countLabel,
                showCount: count > 0
            });
        }
        patch.manageEntries = manageEntries;
        patch.pendingApps = pendingApps;
        patch.interviewItems = interviewItems;
        patch.showPending = pendingApps.length > 0;
        patch.showPendingEmpty = pendingApps.length === 0;
        patch.showInterviewList = interviewItems.length > 0;
        patch.showInterviewEmpty = interviewItems.length === 0;
        patch.showInterviewBanner = false;
        patch.jobItems = [];
    },

    onKeywordInput(event) {
        const value = event.detail.value;
        this.setData({
            keyword: value,
            searchPlaceholder: value || '搜索职位、企业或技术技能'
        });
    },

    goSearch() {
        wx.navigateTo({
            url: '/pages/search/search' + (this.data.keyword ? '?keyword=' + encodeURIComponent(this.data.keyword) : '')
        });
    },

    goHot(event) {
        const keyword = event.currentTarget.dataset.keyword;
        wx.navigateTo({ url: '/pages/search/search?keyword=' + encodeURIComponent(keyword) });
    },

    goMessages() {
        wx.reLaunch({ url: '/pages/messages/messages' });
    },

    // 页面栈过深时 navigateTo 会静默失败，失败后改用 reLaunch 保证面试日程一定能打开
    goInterviews() {
        wx.navigateTo({
            url: '/pages/interviews/interviews',
            fail: () => wx.reLaunch({ url: '/pages/interviews/interviews' })
        });
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login' });
    },

    // 管理页用 navigateTo 进入，保留页面栈，微信导航栏才会显示系统原生返回箭头（与面试日程一致）
    goAllJobs() {
        wx.navigateTo({
            url: '/pages/jobs/jobs',
            fail: () => wx.reLaunch({ url: '/pages/jobs/jobs' })
        });
    },

    goAction() {
        if (this.data.isRecruiter) this.goPostJob();
        else this.goMyApplications();
    },

    goStats() {
        wx.navigateTo({
            url: '/pages/recruit-stats/recruit-stats',
            fail: () => wx.reLaunch({ url: '/pages/recruit-stats/recruit-stats' })
        });
    },

    goManage(event) {
        const key = event.currentTarget.dataset.key;
        if (key === 'post') this.goPostJob();
        else if (key === 'jobs') wx.navigateTo({
            url: '/pages/jobs/jobs',
            fail: () => wx.reLaunch({ url: '/pages/jobs/jobs' })
        });
        else if (key === 'candidates' || key === 'received') wx.navigateTo({
            url: '/pages/skills/skills',
            fail: () => wx.reLaunch({ url: '/pages/skills/skills' })
        });
        else if (key === 'interviews' || key === 'invite') this.goInterviews();
        else if (key === 'stats') this.goStats();
        else if (key === 'chat') this.goMessages();
    },

    goReceived() {
        wx.navigateTo({
            url: '/pages/skills/skills',
            fail: () => wx.reLaunch({ url: '/pages/skills/skills' })
        });
    },

    // 工作台「待处理投递」全部入口与卡片：进入独立的待处理投递页，不再跳候选人管理
    goPendingApplications() {
        wx.navigateTo({ url: '/pages/pending-applications/pending-applications' });
    },

    // 待处理投递卡片操作：查看简历 / 打招呼 / 邀面试 / 标记已查看
    handlePendingAction(event) {
        const id = event.currentTarget.dataset.id;
        const action = event.currentTarget.dataset.action;
        if (!id) return;

        const received = data.getReceivedApplications();
        let item = null;
        for (let i = 0; i < received.length; i += 1) {
            if (received[i].id === id) { item = received[i]; break; }
        }
        if (!item) return;
        const name = item.applicantName || '求职者';

        if (action === 'resume') {
            wx.navigateTo({ url: '/pages/candidate-resume/candidate-resume?id=' + id });
            return;
        }
        if (action === 'viewed') {
            const saved = data.updateApplicationStatus(id, 'viewed');
            toast.show(saved ? '已标记为查看' : '操作失败');
            if (saved) this.refresh();
            return;
        }
        if (action === 'invite') {
            wx.navigateTo({ url: '/pages/interview-invite/interview-invite?appId=' + id });
            return;
        }
        if (action === 'greet') {
            const chat = data.findOrCreateChat(item.applicantId || id, name, name.charAt(0), {
                jobTitle: item.jobTitle,
                salary: item.salary || ''
            });
            wx.navigateTo({ url: '/pages/chat/chat?id=' + chat.id });
        }
    },

    goEntry(event) {
        const index = Number(event.currentTarget.dataset.index);
        const entry = this.data.entries[index];
        if (!entry) return;
        if (entry.tab) {
            wx.reLaunch({ url: entry.path });
            return;
        }
        wx.navigateTo({ url: entry.path });
    },

    goSkill(event) {
        const name = event.currentTarget.dataset.name;
        wx.navigateTo({ url: '/pages/jobs/jobs?skill=' + encodeURIComponent(name) });
    },

    goAllSkills() {
        wx.navigateTo({
            url: '/pages/jobs/jobs',
            fail: () => wx.reLaunch({ url: '/pages/jobs/jobs' })
        });
    },

    goJob(event) {
        wx.navigateTo({ url: '/pages/job-detail/job-detail?id=' + event.currentTarget.dataset.id });
    },

    goPostJob() {
        if (!data.isLoggedIn()) {
            toast.show('请先登录');
            wx.navigateTo({ url: '/pages/login/login?redirect=/pages/post-job/post-job' });
            return;
        }
        wx.navigateTo({ url: '/pages/post-job/post-job' });
    },

    goMyApplications() {
        if (!data.isLoggedIn()) {
            toast.show('请先登录');
            wx.navigateTo({ url: '/pages/login/login?redirect=' + encodeURIComponent('/pages/applications/applications') });
            return;
        }
        wx.navigateTo({ url: '/pages/applications/applications' });
    },

    onTabTap(event) {
        const key = event.currentTarget.dataset.key;
        tabbar.go(key);
    }
});
