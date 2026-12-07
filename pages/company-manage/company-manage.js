const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');

const ROLE_BLOCK_TEXT = '企业主页由招聘者账号管理，求职者账号不可编辑。';

function logoActionText(hasLogo) {
    return hasLogo ? '更换 Logo' : '上传 Logo';
}

Page({
    data: {
        loggedIn: false,
        isRecruiter: false,
        roleBlockText: ROLE_BLOCK_TEXT,
        profile: null,
        logoUrl: '',
        logoText: '',
        hasLogo: false,
        logoActionText: '上传 Logo',
        // 表单
        name: '',
        industry: '',
        scale: '',
        address: '',
        intro: '',
        cardName: '',
        cardRole: '',
        contact: '',
        // 展示
        jobCount: 0,
        onlineJobs: 0,
        myJobs: [],
        editing: false,
        editBtnText: '编辑主页',
        previewText: ''
    },

    onLoad() {
        wx.setNavigationBarTitle({ title: '公司主页管理' });
    },

    onShow() {
        this.load();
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
        const profile = data.getCompanyProfile();
        const logoView = data.getCompanyLogoView(profile);
        const myJobs = data.getMyJobs();
        let online = 0;
        for (let i = 0; i < myJobs.length; i += 1) {
            if (myJobs[i].status !== 'offline' && myJobs[i].status !== 'draft') online += 1;
        }
        const jobItems = [];
        for (let i = 0; i < myJobs.length && i < 4; i += 1) {
            jobItems.push({
                id: myJobs[i].id,
                title: myJobs[i].title,
                salary: myJobs[i].salary,
                city: myJobs[i].city
            });
        }
        this.setData({
            loggedIn: true,
            isRecruiter: true,
            profile: profile,
            logoUrl: logoView.logoUrl,
            logoText: logoView.logoText,
            hasLogo: logoView.hasLogo,
            logoActionText: logoActionText(logoView.hasLogo),
            name: profile.name,
            industry: profile.industry,
            scale: profile.scale,
            address: profile.address,
            intro: profile.intro,
            cardName: profile.cardName,
            cardRole: profile.cardRole,
            contact: profile.contact,
            jobCount: myJobs.length,
            onlineJobs: online,
            myJobs: jobItems,
            previewText: this.buildPreview(profile)
        });
    },

    buildPreview(profile) {
        const parts = [];
        parts.push(profile.name || '企业名称');
        parts.push(profile.industry);
        parts.push(profile.scale);
        parts.push(profile.address);
        return parts.join(' · ');
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login' });
    },

    toggleEdit() {
        const editing = !this.data.editing;
        this.setData({ editing: editing, editBtnText: editing ? '取消编辑' : '编辑主页' });
    },

    bindField(event) {
        const field = event.currentTarget.dataset.field;
        const patch = {};
        patch[field] = event.detail.value;
        this.setData(patch);
    },

    // 上传企业 Logo（保存到本地持久化路径，重启后仍可用）
    chooseLogo() {
        const self = this;
        wx.chooseMedia({
            count: 1,
            mediaType: ['image'],
            sourceType: ['album', 'camera'],
            sizeType: ['compressed'],
            success(res) {
                const files = res && res.tempFiles ? res.tempFiles : [];
                if (files.length === 0) return;
                const temp = files[0].tempFilePath;
                const manager = wx.getFileSystemManager();
                manager.saveFile({
                    tempFilePath: temp,
                    success: function (saved) { self.applyLogo(saved.savedFilePath); },
                    fail: function () { self.applyLogo(temp); }
                });
            },
            fail() {
                // 用户取消，不打扰
            }
        });
    },

    applyLogo(path) {
        this.setData({ logoUrl: path, hasLogo: true, logoActionText: logoActionText(true) }, () => {
            toast.show('Logo 已选择，记得保存主页');
        });
    },

    previewLogo() {
        if (!this.data.hasLogo) return;
        wx.previewImage({ current: this.data.logoUrl, urls: [this.data.logoUrl] });
    },

    removeLogo() {
        this.setData({ logoUrl: '', hasLogo: false, logoActionText: logoActionText(false) });
    },

    save() {
        if (this.data.name.trim() === '') {
            toast.show('请填写公司名称');
            return;
        }
        const patch = {
            name: this.data.name.trim(),
            logoText: this.data.logoText.trim() || this.data.name.trim().charAt(0),
            logo: this.data.hasLogo ? this.data.logoUrl : '',
            industry: this.data.industry.trim(),
            scale: this.data.scale.trim(),
            address: this.data.address.trim(),
            intro: this.data.intro.trim(),
            cardName: this.data.cardName.trim(),
            cardRole: this.data.cardRole.trim(),
            contact: this.data.contact.trim()
        };
        const saved = data.saveCompanyProfile(patch);
        if (!saved) {
            toast.show('保存失败，请重试');
            return;
        }
        toast.show('公司主页已保存');
        this.setData({ editing: false });
        this.load();
    },

    goJob(event) {
        wx.navigateTo({ url: '/pages/job-detail/job-detail?id=' + event.currentTarget.dataset.id });
    },

    goJobManage() {
        wx.reLaunch({ url: '/pages/jobs/jobs' });
    },

    goCert() {
        wx.navigateTo({ url: '/pages/certification/certification' });
    }
});
