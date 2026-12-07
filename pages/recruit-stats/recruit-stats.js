const data = require('../../utils/data.js');

const ROLE_BLOCK_TEXT = '数据统计面向招聘者账号，求职者账号不展示招聘数据。';

Page({
    data: {
        loggedIn: false,
        isRecruiter: false,
        roleBlockText: ROLE_BLOCK_TEXT,
        // 漏斗
        funnel: [],
        // 职位效果对比
        jobCompare: [],
        // 汇总
        summaryText: '',
        conversionText: ''
    },

    onLoad() {
        wx.setNavigationBarTitle({ title: '招聘数据统计' });
    },

    onShow() {
        this.load();
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login' });
    },

    load() {
        if (!data.isLoggedIn()) {
            this.setData({ loggedIn: false, isRecruiter: false });
            return;
        }
        if (data.getRole() !== 'recruiter') {
            this.setData({ loggedIn: true, isRecruiter: false });
            return;
        }

        const f = data.getRecruitFunnel();
        const steps = [
            { key: 'exposure', label: '曝光', value: f.exposure, color: '#0b6b68' },
            { key: 'views', label: '浏览', value: f.views, color: '#12807c' },
            { key: 'chats', label: '沟通', value: f.chats, color: '#2b9690' },
            { key: 'applications', label: '投递', value: f.applications, color: '#4aa9a2' },
            { key: 'interviews', label: '面试', value: f.interviews, color: '#6bbdb5' },
            { key: 'hired', label: '录用', value: f.hired, color: '#8fd0c8' }
        ];
        const max = f.exposure > 0 ? f.exposure : 1;
        const funnel = [];
        for (let i = 0; i < steps.length; i += 1) {
            const step = steps[i];
            const item = Object.assign({}, step);
            item.widthPercent = Math.max(8, Math.round(step.value / max * 100));
            item.rateText = i === 0 ? '起点' : (f.exposure > 0 ? (step.value / f.exposure * 100).toFixed(1) + '%' : '0%');
            funnel.push(item);
        }

        const myJobs = data.getMyJobs();
        const compare = [];
        for (let i = 0; i < myJobs.length; i += 1) {
            const job = myJobs[i];
            const s = data.getJobStats(job.id);
            compare.push({
                id: job.id,
                title: job.title,
                exposure: s.exposure,
                views: s.views,
                applications: s.applications,
                rateText: s.exposure > 0 ? (s.applications / s.exposure * 100).toFixed(1) + '%' : '0%'
            });
        }

        const applyRate = f.exposure > 0 ? (f.applications / f.exposure * 100).toFixed(1) : '0.0';
        this.setData({
            loggedIn: true,
            isRecruiter: true,
            funnel: funnel,
            jobCompare: compare,
            summaryText: '累计曝光 ' + f.exposure + ' 次 · 浏览 ' + f.views + ' 次 · 投递 ' + f.applications + ' 份',
            conversionText: '曝光 → 投递转化率 ' + applyRate + '%'
        });
    },

    goJob(event) {
        wx.navigateTo({ url: '/pages/job-detail/job-detail?id=' + event.currentTarget.dataset.id });
    }
});
