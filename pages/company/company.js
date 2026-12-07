const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');

Page({
    data: {
        company: null,
        companyLogoUrl: '',
        companyLogoText: '',
        companyHasLogo: false,
        jobs: [],
        showProfile: true,
        canContact: true
    },

    onLoad(options) {
        const id = options && options.id ? options.id : '';
        const company = data.getCompany(id);
        if (!company) {
            toast.show('企业不存在');
            return;
        }
        const jobs = data.getVisibleJobs().filter(job => job.companyId === id);
        const logoView = data.getCompanyLogoView(company);
        // 招聘者隐私：公司资料对外展示 / 联系方式对求职者可见
        const isSeeker = !data.isLoggedIn() || data.getRole() !== 'recruiter';
        const showProfile = !isSeeker || data.isCompanyProfileVisible(id);
        const canContact = !isSeeker || data.canContactCompany(id);
        this.setData({
            company: company,
            companyLogoUrl: logoView.logoUrl,
            companyLogoText: logoView.logoText,
            companyHasLogo: logoView.hasLogo,
            jobs: jobs,
            showProfile: showProfile,
            canContact: canContact
        });
    },

    goJob(event) {
        wx.navigateTo({ url: '/pages/job-detail/job-detail?id=' + event.currentTarget.dataset.id });
    },

    contact() {
        if (!this.data.company) return;
        if (!this.data.canContact) {
            toast.show('该企业未开放联系方式');
            return;
        }
        const company = this.data.company;
        const chat = data.findOrCreateChat(company.id, company.name, company.short);
        if (!chat) {
            toast.show('该企业暂未开放主动沟通');
            return;
        }
        wx.navigateTo({ url: '/pages/chat/chat?id=' + chat.id });
    },

    reportCompany() {
        const company = this.data.company;
        if (!company) return;
        wx.navigateTo({
            url: '/pages/feedback/feedback?type=report&targetType=company&targetId=' + encodeURIComponent(company.id)
                + '&targetName=' + encodeURIComponent(company.name)
        });
    }
});
