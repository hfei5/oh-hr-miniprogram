const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');

// 求职者与招聘者共用同一个「消息通知管理」页面，但通知项按身份完全不同：
// 求职者关心投递进展 / 企业沟通 / 职位推荐；招聘者关心新投递 / 候选人面试 / 招聘数据。
// key 仍沿用数据层的通知类别，保证开关真实作用于消息生成。
const ITEMS_BY_ROLE = {
    seeker: [
        { key: 'application', title: '投递进展', desc: '简历被查看、投递状态更新时通知我' },
        { key: 'interview', title: '面试邀请', desc: '收到企业面试邀请、日程变更时通知我' },
        { key: 'chat', title: '沟通消息提醒', desc: '企业 HR 发来消息时显示未读红点' },
        { key: 'system', title: '系统公告', desc: '平台公告、活动与账号相关提醒' },
        { key: 'recommend', title: '职位推荐', desc: '在找职位页展示按我的技能方向推荐的职位' },
        { key: 'quiet', title: '免打扰', desc: '时段内消息仍会保留，但不产生未读提醒' }
    ],
    recruiter: [
        { key: 'application', title: '新投递提醒', desc: '候选人投递我发布的职位时通知我' },
        { key: 'interview', title: '面试确认提醒', desc: '候选人接受或婉拒面试邀请时通知我' },
        { key: 'chat', title: '候选人沟通提醒', desc: '候选人发来消息时显示未读红点' },
        { key: 'system', title: '平台与认证通知', desc: '认证结果与账号相关提醒' },
        { key: 'recruitData', title: '招聘数据提醒', desc: '职位曝光、投递转化与招聘数据周报' },
        { key: 'quiet', title: '免打扰', desc: '时段内消息仍会保留，但不产生未读提醒' }
    ]
};

const PRESETS = [
    { key: 'night', text: '22:00 - 08:00', start: '22:00', end: '08:00' },
    { key: 'late', text: '23:00 - 07:00', start: '23:00', end: '07:00' },
    { key: 'noon', text: '12:00 - 13:30', start: '12:00', end: '13:30' }
];

Page({
    data: {
        loggedIn: false,
        role: 'seeker',
        roleLabel: '求职者',
        introDesc: '按需要开启或关闭各类提醒；消息列表仍然保留全部记录',
        items: [],
        presets: PRESETS,
        summaryText: '',
        quietStart: '22:00',
        quietEnd: '08:00',
        quietText: '',
        showQuiet: false
    },

    onShow() {
        wx.setNavigationBarTitle({ title: '消息通知管理' });
        this.load();
    },

    load() {
        if (!data.isLoggedIn()) {
            this.setData({ loggedIn: false, items: [], showQuiet: false, summaryText: '', introDesc: '按需要开启或关闭各类提醒；消息列表仍然保留全部记录' });
            return;
        }
        const role = data.getRole() === 'recruiter' ? 'recruiter' : 'seeker';
        const source = ITEMS_BY_ROLE[role];
        const settings = data.getNotificationSettings();
        const items = [];
        let enabled = 0;
        for (let i = 0; i < source.length; i += 1) {
            const item = source[i];
            const on = settings[item.key] !== false;
            if (on) enabled += 1;
            items.push({
                key: item.key,
                title: item.title,
                desc: item.desc,
                switchClass: on ? 'switch-on' : '',
                knobClass: on ? 'knob-on' : ''
            });
        }
        const roleLabel = role === 'recruiter' ? '招聘者' : '求职者';
        this.setData({
            loggedIn: true,
            role: role,
            roleLabel: roleLabel,
            introDesc: role === 'recruiter'
                ? '招聘者通知偏好：新投递、候选人面试与招聘数据；消息列表仍保留全部记录'
                : '求职者通知偏好：投递进展、面试邀请与职位推荐；消息列表仍保留全部记录',
            items: items,
            summaryText: roleLabel + ' · 已开启 ' + enabled + ' / ' + source.length + ' 项设置',
            quietStart: settings.quietStart,
            quietEnd: settings.quietEnd,
            quietText: '当前免打扰时段 ' + settings.quietStart + ' - ' + settings.quietEnd,
            showQuiet: settings.quiet === true
        });
    },

    toggle(event) {
        const key = event.currentTarget.dataset.key;
        if (!key) return;
        let on = true;
        const items = this.data.items;
        for (let i = 0; i < items.length; i += 1) {
            if (items[i].key === key) on = items[i].switchClass !== 'switch-on';
        }
        const patch = {};
        patch[key] = on;
        data.saveNotificationSettings(patch);
        this.load();
        toast.show(on ? '已开启' : '已关闭');
    },

    setPreset(event) {
        const key = event.currentTarget.dataset.key;
        let preset = null;
        for (let i = 0; i < PRESETS.length; i += 1) {
            if (PRESETS[i].key === key) preset = PRESETS[i];
        }
        if (!preset) return;
        data.saveNotificationSettings({ quietStart: preset.start, quietEnd: preset.end, quiet: true });
        this.load();
        toast.show('免打扰时段已设置');
    },

    onStartChange(event) {
        data.saveNotificationSettings({ quietStart: event.detail.value });
        this.load();
    },

    onEndChange(event) {
        data.saveNotificationSettings({ quietEnd: event.detail.value });
        this.load();
    },

    resetAll() {
        data.saveNotificationSettings(data.DEFAULT_NOTIFY);
        this.load();
        toast.show('已恢复默认设置');
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login?redirect=' + encodeURIComponent('/pages/notification-settings/notification-settings') });
    },

    goMessages() {
        wx.reLaunch({ url: '/pages/messages/messages' });
    }
});
