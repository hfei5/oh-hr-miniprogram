const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');
const tabbar = require('../../utils/tabbar.js');

const SEEKER_ITEMS = [
    { key: 'contactVisible', title: '联系方式对企业可见', desc: '关闭后，企业查看你的投递简历时不会看到手机号和邮箱' },
    { key: 'attachmentVisible', title: '简历附件对企业可见', desc: '关闭后，企业无法在投递进度中查看你上传的简历附件' },
    { key: 'showJobIntent', title: '求职意向对企业可见', desc: '关闭后，企业查看简历时不会看到你填写的求职意向' },
    { key: 'allowChat', title: '允许企业主动沟通', desc: '关闭后，企业无法主动向你打招呼；你投递后的会话仍可正常使用' }
];

// 招聘者也有隐私设置：控制求职者能否看到资料、联系方式、能否主动发起沟通
const RECRUITER_ITEMS = [
    { key: 'recruiterAllowChat', title: '允许求职者主动沟通', desc: '关闭后，求职者无法主动向你打招呼；你主动联系的会话不受影响' },
    { key: 'recruiterContactVisible', title: '联系方式对求职者可见', desc: '关闭后，求职者查看你的职位与沟通资料时不会看到招聘联系方式' },
    { key: 'recruiterCompanyVisible', title: '公司资料对外展示', desc: '关闭后，求职者端的企业页将不展示你的公司资料' }
];

Page({
    data: {
        loggedIn: false,
        isRecruiter: false,
        items: [],
        onCountText: '',
        savedText: '',
        accountPhone: '',
        showDeleteConfirm: false
    },

    onLoad() {
        wx.setNavigationBarTitle({ title: '隐私设置' });
    },

    onShow() {
        this.load();
    },

    load() {
        if (!data.isLoggedIn()) {
            this.setData({ loggedIn: false, items: [], isRecruiter: false, savedText: '' });
            return;
        }
        const role = data.getRole();
        const isRecruiter = role === 'recruiter';
        const settings = data.getPrivacySettings();
        const defs = isRecruiter ? RECRUITER_ITEMS : SEEKER_ITEMS;
        const items = [];
        let onCount = 0;
        for (let i = 0; i < defs.length; i += 1) {
            const def = defs[i];
            const on = settings[def.key] !== false;
            if (on) onCount += 1;
            items.push({
                key: def.key,
                title: def.title,
                desc: def.desc,
                on: on,
                switchClass: on ? 'switch on' : 'switch',
                knobClass: on ? 'switch-knob on' : 'switch-knob'
            });
        }
        const account = data.getCurrentAccount();
        this.setData({
            loggedIn: true,
            isRecruiter: isRecruiter,
            accountPhone: account && account.phone ? account.phone : '当前账号',
            items: items,
            onCountText: onCount + ' / ' + defs.length + ' 项已开启',
            introText: isRecruiter
                ? '控制求职者能看到哪些招聘信息，设置按账号保存'
                : '控制企业能看到哪些求职信息，设置按账号保存',
            summaryTitle: isRecruiter ? '招聘信息可见范围' : '信息可见范围',
            summaryDesc: isRecruiter
                ? '关闭后会影响求职者查看资料与主动沟通，你发布的职位与主动联系不受影响。'
                : '关闭后会影响企业查看简历和主动沟通，你自己投递和查看进度不受影响。',
            savedText: '设置仅对当前账号生效，随时可以调整'
        });
    },

    toggle(event) {
        const key = event.currentTarget.dataset.key;
        if (!key) return;
        let nextValue = false;
        for (let i = 0; i < this.data.items.length; i += 1) {
            const item = this.data.items[i];
            if (item.key === key) nextValue = !item.on;
        }
        const patch = {};
        patch[key] = nextValue;
        if (!data.savePrivacySettings(patch)) {
            toast.show('保存失败，请重试');
            return;
        }
        this.load();
        toast.show(nextValue ? '已开启' : '已关闭');
    },

    resetAll() {
        const patch = {};
        const defs = this.data.isRecruiter ? RECRUITER_ITEMS : SEEKER_ITEMS;
        for (let i = 0; i < defs.length; i += 1) patch[defs[i].key] = true;
        data.savePrivacySettings(patch);
        this.load();
        toast.show('已恢复默认设置');
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login?redirect=/pages/privacy-settings/privacy-settings' });
    },

    // 账号管理：退出登录与注销账号集中放在隐私设置页
    logout() {
        data.logout();
        data.cloudSignOut();
        tabbar.sync();
        wx.reLaunch({ url: '/pages/index/index' });
    },

    requestDeleteAccount() {
        this.setData({ showDeleteConfirm: true });
    },

    cancelDeleteAccount() {
        this.setData({ showDeleteConfirm: false });
    },

    confirmDeleteAccount() {
        const ok = data.deleteAccount();
        data.cloudSignOut();
        tabbar.sync();
        this.setData({ showDeleteConfirm: false });
        wx.reLaunch({ url: '/pages/index/index' });
        toast.show(ok ? '账号已注销' : '注销失败，请重试');
    },

    goLocalManager() {
        wx.navigateTo({ url: '/pages/local-data-manager/local-data-manager' });
    },

    noop() {}
});
