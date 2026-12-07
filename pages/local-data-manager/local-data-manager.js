const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');
const tabbar = require('../../utils/tabbar.js');

// 本机演示数据管理：忘记账号时找回本机账号、清理自己发布的岗位。
// 注意：正式发布版会在数据层拒绝删除操作，这里只服务开发/体验版。
Page({
    data: {
        accounts: [],
        jobs: [],
        accountsEmpty: false,
        jobsEmpty: false,
        showConfirm: false,
        confirmJobId: '',
        confirmJobTitle: '',
        confirmDesc: '',
        showClearConfirm: false,
        myJobCount: 0
    },

    onShow() {
        wx.setNavigationBarTitle({ title: '本机账号与岗位' });
        this.refresh();
    },

    refresh() {
        const accounts = data.getAccounts() || [];
        const current = data.getCurrentAccount();
        const currentId = current ? current.id : '';
        const accountItems = [];
        const phoneById = {};
        for (let i = 0; i < accounts.length; i += 1) {
            const a = accounts[i];
            phoneById[a.id] = a.phone || a.id;
            accountItems.push({
                id: a.id,
                name: a.nickname || '未设置昵称',
                phoneText: a.phone || '微信账号',
                roleText: a.role === 'recruiter' ? '招聘者' : '求职者',
                sourceText: a.source === 'demo' ? '演示账号' : '注册账号',
                isCurrent: a.id === currentId,
                currentClass: a.id === currentId ? 'current' : '',
                actionText: a.id === currentId ? '已登录' : '用此账号登录'
            });
        }

        const jobs = data.getJobs() || [];
        const applications = data.getApplications() || [];
        const jobItems = [];
        let myJobCount = 0;
        for (let i = 0; i < jobs.length; i += 1) {
            const job = jobs[i];
            if (current && data.isJobOwnedBy(job, currentId)) myJobCount += 1;
            let count = 0;
            for (let k = 0; k < applications.length; k += 1) {
                if (applications[k].jobId === job.id) count += 1;
            }
            jobItems.push({
                id: job.id,
                title: job.title || '未命名职位',
                metaText: (job.company || '企业') + ' · ' + (job.salary || '薪资面议') + ' · ' + (job.city || '城市未填'),
                ownerText: '发布账号：' + (phoneById[job.ownerId] || job.ownerId || '未知'),
                statusText: job.status === 'offline' ? '已下架' : '在招中',
                applicationText: count > 0 ? ('另有 ' + count + ' 条投递会一并清除') : '暂无关联投递'
            });
        }

        this.setData({
            accounts: accountItems,
            jobs: jobItems,
            accountsEmpty: accountItems.length === 0,
            jobsEmpty: jobItems.length === 0,
            myJobCount: myJobCount
        });
    },

    loginAs(event) {
        const id = event.currentTarget.dataset.id;
        const account = data.loginDemo(id);
        if (!account) {
            toast.show('该账号无法登录');
            return;
        }
        tabbar.sync();
        wx.reLaunch({ url: '/pages/index/index' });
        toast.show('已切换到该账号');
    },

    requestDelete(event) {
        const id = event.currentTarget.dataset.id;
        const title = event.currentTarget.dataset.title || '该职位';
        this.setData({
            showConfirm: true,
            confirmJobId: id,
            confirmJobTitle: title,
            confirmDesc: '将永久删除「' + title + '」，该职位下的投递记录也会一并清除。此操作不可恢复。'
        });
    },

    cancelDelete() {
        this.setData({ showConfirm: false, confirmJobId: '' });
    },

    confirmDelete() {
        const id = this.data.confirmJobId;
        const result = data.adminDeleteJob(id);
        if (!result.ok) {
            toast.show(result.reason === 'not_allowed' ? '正式版不支持此操作' : '删除失败，请重试');
            this.setData({ showConfirm: false, confirmJobId: '' });
            return;
        }
        this.setData({ showConfirm: false, confirmJobId: '' });
        this.refresh();
        toast.show('岗位已删除');
    },

    requestClearAll() {
        if (this.data.myJobCount === 0) {
            toast.show('当前账号没有发布的岗位');
            return;
        }
        this.setData({ showClearConfirm: true });
    },

    cancelClearAll() {
        this.setData({ showClearConfirm: false });
    },

    confirmClearAll() {
        const result = data.clearMyJobs();
        this.setData({ showClearConfirm: false });
        if (!result.ok) {
            toast.show(result.reason === 'not_allowed' ? '正式版不支持此操作' : '请先登录');
            return;
        }
        this.refresh();
        toast.show('已清空 ' + result.count + ' 个岗位');
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login' });
    },

    noop() {}
});
