Page({
    data: {
        success: true,
        title: '发布成功',
        description: '你的职位已经出现在职位列表中，可在下方直接查看刚发布的职位。',
        jobId: '',
        iconClass: '',
        iconText: '✓'
    },

    onLoad(options) {
        const status = options && options.status ? options.status : 'success';
        const success = status === 'success';
        const jobId = options && options.jobId ? options.jobId : '';
        this.setData({
            success: success,
            title: success ? '发布成功' : '发布失败',
            description: success
                ? '你的职位已经出现在职位列表中，可在下方直接查看刚发布的职位。'
                : '发布未完成，请返回检查信息后重试。',
            jobId: jobId,
            iconClass: success ? '' : 'failed',
            iconText: success ? '✓' : '!'
        });
    },

    // 查看刚发布的职位详情；若未带职位 ID 则回退到职位列表
    viewJob() {
        const jobId = this.data.jobId;
        if (jobId) {
            wx.navigateTo({
                url: '/pages/job-detail/job-detail?id=' + jobId,
                fail: () => wx.reLaunch({ url: '/pages/jobs/jobs' })
            });
            return;
        }
        wx.reLaunch({ url: '/pages/jobs/jobs' });
    },

    backHome() {
        wx.reLaunch({ url: '/pages/index/index' });
    },

    continuePost() {
        wx.navigateTo({ url: '/pages/post-job/post-job' });
    }
});
