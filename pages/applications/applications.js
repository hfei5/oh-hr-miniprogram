const data = require('../../utils/data.js');

// 求职者「我的投递」独立页：只看本人投递，字段全部在 JS 预计算
Page({
    data: {
        loggedIn: false,
        applications: [],
        appsEmpty: false,
        interviewCount: 0,
        showInterviewEntry: false
    },

    onShow() {
        wx.setNavigationBarTitle({ title: '我的投递' });
        this.refresh();
    },

    refresh() {
        if (!data.isLoggedIn()) {
            this.setData({
                loggedIn: false,
                applications: [],
                appsEmpty: true,
                interviewCount: 0,
                showInterviewEntry: false
            });
            return;
        }
        const list = data.getMyApplications();
        const items = [];
        for (let i = 0; i < list.length; i += 1) {
            const item = list[i];
            items.push({
                id: item.id,
                jobTitle: item.jobTitle,
                metaText: (item.company || '') + ' · 投递于 ' + item.appliedAt,
                statusLabel: data.APP_STATUS[item.status] || '已投递',
                statusClass: 'status-' + item.status,
                showInterview: item.status === 'interview'
            });
        }
        this.setData({
            loggedIn: true,
            applications: items,
            appsEmpty: items.length === 0,
            interviewCount: data.getPendingInterviewCount(),
            showInterviewEntry: items.length > 0
        });
    },

    goProgress(event) {
        const id = event.currentTarget.dataset.id;
        if (!id) return;
        wx.navigateTo({ url: '/pages/progress/progress?id=' + id });
    },

    goInterviews() {
        wx.navigateTo({ url: '/pages/interviews/interviews' });
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login?redirect=/pages/applications/applications' });
    },

    goJobs() {
        wx.reLaunch({ url: '/pages/jobs/jobs' });
    }
});
