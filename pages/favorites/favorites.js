const data = require('../../utils/data.js');

// 求职者「我的收藏」独立页：只看本人收藏的职位
Page({
    data: {
        jobs: [],
        jobsEmpty: false
    },

    onShow() {
        wx.setNavigationBarTitle({ title: '我的收藏' });
        this.refresh();
    },

    refresh() {
        const list = data.getFavoriteJobs();
        const items = [];
        for (let i = 0; i < list.length; i += 1) {
            const job = list[i];
            items.push({
                id: job.id,
                title: job.title,
                salary: job.salary,
                metaText: job.company + ' · ' + job.city + ' · ' + job.experience,
                tags: Array.isArray(job.tags) ? job.tags.slice(0, 3) : []
            });
        }
        this.setData({ jobs: items, jobsEmpty: items.length === 0 });
    },

    goJob(event) {
        const id = event.currentTarget.dataset.id;
        if (!id) return;
        wx.navigateTo({ url: '/pages/job-detail/job-detail?id=' + id });
    },

    goJobs() {
        wx.reLaunch({ url: '/pages/jobs/jobs' });
    }
});
