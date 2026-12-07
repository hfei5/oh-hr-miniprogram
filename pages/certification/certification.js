const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');

const ROLE_BLOCK_TEXT = '当前账号是求职者身份，认证功能面向招聘者。身份在注册时确定，不可切换。';

Page({
    data: {
        loggedIn: false,
        isRecruiter: false,
        roleBlockText: ROLE_BLOCK_TEXT,
        cert: null,
        company: null,
        // 表单
        companyName: '',
        licenseNo: '',
        realName: '',
        personalRecruiter: true,
        personalClass: 'radio-chip on',
        enterpriseClass: 'radio-chip',
        identityHint: '',
        submittedText: '',
        // 状态展示字段（JS 预计算，WXML 不用复杂表达式）
        companyBadge: '未认证',
        companyBadgeClass: 'badge-off',
        realBadge: '未认证',
        realBadgeClass: 'badge-off',
        showIdentityTip: false,
        verifiedCount: 0,
        completePercent: 0
    },

    onLoad() {
        wx.setNavigationBarTitle({ title: '企业 / 招聘者认证' });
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
        const cert = data.getCert();
        const company = data.getCompanyProfile();
        const verified = (cert.companyVerified ? 1 : 0) + (cert.realNameVerified ? 1 : 0);
        this.setData({
            loggedIn: true,
            isRecruiter: true,
            cert: cert,
            company: company,
            companyName: cert.companyName || company.name || '',
            licenseNo: cert.licenseNo || '',
            realName: cert.realName || '',
            personalRecruiter: cert.personalRecruiter !== false,
            personalClass: cert.personalRecruiter !== false ? 'radio-chip on' : 'radio-chip',
            enterpriseClass: cert.personalRecruiter !== false ? 'radio-chip' : 'radio-chip on',
            identityHint: cert.personalRecruiter !== false
                ? '个人招聘者需在职位中标注真实身份，不得以企业名义发布虚假招聘。'
                : '企业认证需上传营业执照，审核通过后方可使用企业名义发布职位。',
            submittedText: cert.submittedAt ? ('资料提交于 ' + cert.submittedAt) : '',
            companyBadge: cert.companyVerified ? '已认证' : '未认证',
            companyBadgeClass: cert.companyVerified ? 'badge-on' : 'badge-off',
            realBadge: cert.realNameVerified ? '已认证' : '未认证',
            realBadgeClass: cert.realNameVerified ? 'badge-on' : 'badge-off',
            showIdentityTip: cert.personalRecruiter !== false && !cert.companyVerified,
            verifiedCount: verified,
            completePercent: verified * 50
        });
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login' });
    },

    choosePersonal() {
        this.setData({
            personalRecruiter: true,
            personalClass: 'radio-chip on',
            enterpriseClass: 'radio-chip',
            identityHint: '个人招聘者需在职位中标注真实身份，不得以企业名义发布虚假招聘。'
        });
    },

    chooseEnterprise() {
        this.setData({
            personalRecruiter: false,
            personalClass: 'radio-chip',
            enterpriseClass: 'radio-chip on',
            identityHint: '企业认证需上传营业执照，审核通过后方可使用企业名义发布职位。'
        });
    },

    onCompanyInput(event) {
        this.setData({ companyName: event.detail.value });
    },

    onLicenseInput(event) {
        this.setData({ licenseNo: event.detail.value });
    },

    onRealNameInput(event) {
        this.setData({ realName: event.detail.value });
    },

    submitCert() {
        const isPersonal = this.data.personalRecruiter;
        if (this.data.realName.trim() === '') {
            toast.show('请填写真实姓名');
            return;
        }
        if (!isPersonal && this.data.licenseNo.trim() === '') {
            toast.show('企业认证需填写营业执照号');
            return;
        }
        const patch = {
            personalRecruiter: isPersonal,
            realName: this.data.realName.trim(),
            companyName: this.data.companyName.trim(),
            licenseNo: this.data.licenseNo.trim(),
            realNameVerified: true,
            submittedAt: this.formatDate()
        };
        if (!isPersonal && this.data.licenseNo.trim() !== '') {
            patch.companyVerified = true;
        }
        const saved = data.saveCert(patch);
        if (!saved) {
            toast.show('保存失败，请重试');
            return;
        }
        toast.show(isPersonal ? '实名信息已提交' : '企业资料已提交审核');
        this.load();
    },

    goCompanyManage() {
        wx.navigateTo({ url: '/pages/company-manage/company-manage' });
    },

    formatDate() {
        const d = new Date();
        const y = d.getFullYear();
        const m = d.getMonth() + 1 < 10 ? '0' + (d.getMonth() + 1) : String(d.getMonth() + 1);
        const day = d.getDate() < 10 ? '0' + d.getDate() : String(d.getDate());
        return y + '-' + m + '-' + day;
    }
});
