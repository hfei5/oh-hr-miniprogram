const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');
const tabbar = require('../../utils/tabbar.js');

// 求职者与招聘者的「我的」是两套不同的功能，不共用同一组入口。
// 招聘者的「我的」只放账号、企业资料与设置；发布职位、岗位管理、候选人管理（含收藏候选人）、投递沟通都收拢到工作台。
const ROLE_MENUS = {
    seeker: [
        {
            key: 'seek',
            title: '求职管理',
            items: [
                { key: 'resume', text: '我的简历', path: '/pages/resume/resume' },
                { key: 'aiassistant', text: 'AI 求职助手', path: '/pages/ai-assistant/ai-assistant' },
                { key: 'aioptimize', text: 'AI 简历优化', path: '/pages/ai-resume/ai-resume' },
                { key: 'applications', text: '我的投递', path: '/pages/applications/applications' },
                { key: 'interviews', text: '我的面试', path: '/pages/interviews/interviews' },
                { key: 'favorites', text: '我的收藏', path: '/pages/favorites/favorites' },
                { key: 'greeting', text: '我的打招呼语', path: '/pages/greeting/greeting' }
            ]
        },
        {
            key: 'service',
            title: '设置',
            items: [
                { key: 'notify', text: '消息通知管理', path: '/pages/notification-settings/notification-settings' },
                { key: 'privacy', text: '隐私设置 / 账号管理', path: '/pages/privacy-settings/privacy-settings' },
                { key: 'feedback', text: '客服 / 反馈 / 举报', path: '/pages/feedback/feedback' },
                { key: 'about', text: '关于鸿云人才', path: '/pages/about/about' }
            ]
        }
    ],
    recruiter: [
        {
            key: 'enterprise',
            title: '企业与认证',
            items: [
                { key: 'cert', text: '企业 / 招聘者认证', path: '/pages/certification/certification' },
                { key: 'company', text: '公司主页管理', path: '/pages/company-manage/company-manage' }
            ]
        },
        {
            key: 'service',
            title: '设置与服务',
            items: [
                { key: 'edit', text: '编辑企业资料', path: '/pages/edit-profile/edit-profile' },
                { key: 'privacy', text: '隐私设置 / 账号管理', path: '/pages/privacy-settings/privacy-settings' },
                { key: 'notify', text: '消息通知管理', path: '/pages/notification-settings/notification-settings' },
                { key: 'feedback', text: '客服 / 反馈 / 举报', path: '/pages/feedback/feedback' },
                { key: 'about', text: '关于鸿云人才', path: '/pages/about/about' }
            ]
        }
    ]
};

// 菜单是模板，按账号加载时复制一份再填动态摘要，避免污染角色模板
function cloneMenus(role) {
    return JSON.parse(JSON.stringify(ROLE_MENUS[role] || []));
}

// 「我的面试」行内摘要：数量 + 最近一场的时间地点，WXML 只负责显示
function decorateInterviewMenu(menus) {
    const list = data.getMyInterviews();
    const count = list.length;
    const active = list.filter(function (item) {
        return item.status === 'pending' || item.status === 'accepted';
    });
    const source = active.length > 0 ? active : list;
    let desc = '暂无面试邀请，投递后留意企业通知';
    let text = '我的面试';
    if (source.length > 0) {
        const sorted = source.slice().sort(function (a, b) {
            return String((a.date || '') + ' ' + (a.time || '')).localeCompare(String((b.date || '') + ' ' + (b.time || '')));
        });
        const first = sorted[0];
        const dateText = String(first.date || '').slice(5) || '时间待定';
        const placeText = first.place || first.mode || '地点待定';
        desc = '最近 ' + dateText + ' ' + (first.time || '') + ' · ' + placeText;
    }
    if (count > 0) text = '我的面试（' + count + '）';
    for (let g = 0; g < menus.length; g += 1) {
        const items = menus[g].items || [];
        for (let i = 0; i < items.length; i += 1) {
            if (items[i].key === 'interviews') {
                items[i].text = text;
                items[i].desc = desc;
            }
        }
    }
}

Page({
    data: {
        tabItems: [],
        title: '我的',
        subtitle: '管理个人资料与求职进展',
        loggedIn: false,
        role: 'seeker',
        roleLabel: '求职者',
        roleBadgeIcon: '求',
        roleBadgeClass: '',
        roleNote: '注册时确定，不可更改',
        account: null,
        profile: { nickname: '', intro: '', avatarPath: '', skills: [] },
        mySkills: [],
        displayNickname: '未设置昵称',
        displayIntro: '这个人很低调，还没有留下简介',
        avatarText: '?',
        avatarPath: '',
        showSkillTags: false,
        showSkillStrip: false,
        skillStripText: '还没有选择技能方向',
        isRecruiter: false,
        menuGroups: [],
        showLogoutConfirm: false
    },

    onShow() {
        tabbar.sync();
        this.setData({ tabItems: tabbar.getTabs('profile') });
        wx.setNavigationBarTitle({ title: '我的' });
        this.load();
    },

    load() {
        if (!data.isLoggedIn()) {
            this.setData({
                loggedIn: false,
                account: null,
                displayNickname: '未登录',
                displayIntro: '登录后管理你的求职与招聘',
                avatarText: '?',
                avatarPath: '',
                showSkillTags: false,
                showSkillStrip: false,
                isRecruiter: false,
                menuGroups: []
            });
            return;
        }
        const role = data.getRole();
        const account = data.getCurrentAccount();
        const isRecruiter = role === 'recruiter';
        this.setData({
            loggedIn: true,
            account: account,
            role: role,
            isRecruiter: isRecruiter,
            title: '我的',
            roleLabel: isRecruiter ? '招聘者' : '求职者',
            roleBadgeIcon: isRecruiter ? '招' : '求',
            roleBadgeClass: isRecruiter ? 'recruiter-badge' : '',
            roleNote: isRecruiter ? '企业账号 · 注册后固定' : '注册时确定，不可更改',
            menuGroups: cloneMenus(role),
            subtitle: isRecruiter ? '管理企业资料、认证与通知偏好' : '管理个人资料与求职进展'
        });
        this.loadProfile();
    },

    loadProfile() {
        const profile = data.getProfile();
        const account = this.data.account;
        const nickname = typeof profile.nickname === 'string' ? profile.nickname.trim() : '';
        const finalName = nickname || (account ? account.nickname : '');
        const intro = typeof profile.intro === 'string' ? profile.intro.trim() : '';
        const chars = Array.from(finalName);
        const skills = data.getMySkills();
        const menus = JSON.parse(JSON.stringify(this.data.menuGroups || []));
        decorateInterviewMenu(menus);
        this.setData({
            profile: profile,
            menuGroups: menus,
            mySkills: skills,
            displayNickname: finalName === '' ? '未设置昵称' : finalName,
            displayIntro: intro === '' ? '这个人很低调，还没有留下简介' : intro,
            avatarText: chars.length > 0 ? chars[0] : '?',
            avatarPath: profile.avatarPath || '',
            showSkillTags: !this.data.isRecruiter && skills.length > 0,
            showSkillStrip: !this.data.isRecruiter,
            skillStripText: skills.length > 0 ? skills.join(' · ') : '还没有选择技能方向，去选几个 →'
        });
    },

    goRoute(route) {
        if (!route) return;
        if (route.tab) {
            wx.reLaunch({ url: route.url, fail: () => toast.show('页面打开失败，请稍后再试') });
            return;
        }
        wx.navigateTo({ url: route.url, fail: () => toast.show('页面打开失败，请稍后再试') });
    },

    goMySkills() {
        wx.navigateTo({ url: '/pages/my-skills/my-skills' });
    },

    // 「关于鸿云人才」不需要登录，未登录态也直接进入，不跳登录页
    goAbout() {
        wx.navigateTo({ url: '/pages/about/about' });
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login' });
    },

    logout() {
        this.setData({ showLogoutConfirm: true });
    },

    noop() {},

    cancelLogout() {
        this.setData({ showLogoutConfirm: false });
    },

    confirmLogout() {
        data.logout();
        data.cloudSignOut();
        this.setData({ showLogoutConfirm: false });
        tabbar.sync();
        this.load();
        toast.show('已退出登录');
    },

    goEdit() {
        if (data.requireLogin('/pages/edit-profile/edit-profile')) {
            wx.navigateTo({ url: '/pages/edit-profile/edit-profile' });
        }
    },

    handleMenuTap(event) {
        const dataset = event && event.currentTarget ? event.currentTarget.dataset : null;
        const groupIndex = Number(dataset ? dataset.group : -1);
        const itemIndex = Number(dataset ? dataset.index : -1);
        const group = this.data.menuGroups[groupIndex];
        const menuItem = group && Array.isArray(group.items) ? group.items[itemIndex] : null;
        if (!menuItem) return;
        this.goRoute({ url: menuItem.path, tab: menuItem.tab === true });
    },

    onTabTap(event) {
        const key = event.currentTarget.dataset.key;
        tabbar.go(key);
    }
});
