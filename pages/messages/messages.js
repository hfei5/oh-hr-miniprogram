const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');
const tabbar = require('../../utils/tabbar.js');

// 求职者与招聘者共用一个消息页，筛选维度按身份不同：
// 求职者关心「求职职位 + 消息类型」，招聘者关心「关联职位 + 消息类型」。
// 消息类型 key 与数据层 notifyKindOf / 通知设置分类一一对应。
const STATUS_OPTIONS = [
    { key: 'all', text: '全部' },
    { key: 'unread', text: '未读' },
    { key: 'read', text: '已读' }
];
// 求职者的消息类型：去掉只属于招聘者的「招聘数据」，重点突出投递进展与面试
const SEEKER_TYPE_OPTIONS = [
    { key: 'all', text: '全部类型' },
    { key: 'application', text: '投递进展' },
    { key: 'interview', text: '面试邀请' },
    { key: 'chat', text: '企业沟通' },
    { key: 'recommend', text: '职位推荐' },
    { key: 'system', text: '平台通知' }
];
// 招聘者的消息类型，key 与数据层 notifyKindOf 的分类一一对应
const TYPE_OPTIONS = [
    { key: 'all', text: '全部类型' },
    { key: 'application', text: '新投递' },
    { key: 'interview', text: '面试邀请' },
    { key: 'chat', text: '候选人沟通' },
    { key: 'system', text: '平台通知' },
    { key: 'recruitData', text: '招聘数据' },
    { key: 'recommend', text: '职位推荐' }
];
// 时间范围：按消息日期分桶，与通知类型/职位/企业组合出真正可用的多维筛选
const TIME_OPTIONS = [
    { key: 'all', text: '全部时间' },
    { key: 'today', text: '今天' },
    { key: 'week', text: '近 7 天' },
    { key: 'month', text: '近 30 天' },
    { key: 'older', text: '更早' }
];

// 消息日期形如「12-02 10:20」，按与今天的天数差归入时间桶
function timeBucketOf(text) {
    if (!text) return 'older';
    const match = String(text).match(/(\d{1,2})-(\d{1,2})/);
    if (!match) return 'older';
    const now = new Date();
    const todayOrdinal = (now.getMonth() + 1) * 31 + now.getDate();
    const msgOrdinal = Number(match[1]) * 31 + Number(match[2]);
    let diff = todayOrdinal - msgOrdinal;
    if (diff < 0) diff += 372;
    if (diff <= 0) return 'today';
    if (diff <= 7) return 'week';
    if (diff <= 30) return 'month';
    return 'older';
}

function buildChipViews(options, selected) {
    const views = [];
    for (let i = 0; i < options.length; i += 1) {
        views.push({
            key: options[i].key,
            text: options[i].text,
            className: options[i].key === selected ? 'filter-chip selected' : 'filter-chip'
        });
    }
    return views;
}

Page({
    data: {
        tabItems: [],
        tabViews: [],
        activeTab: 'all',
        loggedIn: false,
        isRecruiter: false,
        messages: [],
        filteredMessages: [],
        unreadSystem: 0,
        unreadChat: 0,
        detailMessage: null,
        // 筛选（所有展示态由 JS 预计算，WXML 不写三元/比较）
        showFilter: false,
        filterArrowText: '筛选',
        statusViews: [],
        jobViews: [],
        companyViews: [],
        timeViews: [],
        extraViews: [],
        // 五组筛选：状态 / 职位 / 企业 / 时间 / 消息类型，全部由 JS 预计算
        jobLabel: '关联职位',
        companyLabel: '关联企业 / 对象',
        timeLabel: '时间范围',
        extraLabel: '消息类型',
        extraOptions: SEEKER_TYPE_OPTIONS,
        jobNames: [],
        companyNames: [],
        statusFilter: 'all',
        jobFilter: 'all',
        companyFilter: 'all',
        timeFilter: 'all',
        typeFilter: 'all',
        extraFilter: 'all',
        filterCount: 0,
        hasActiveFilter: false,
        showFilterReset: false,
        showFilterCount: false,
        filterSummary: '全部消息',
        filteredEmpty: false,
        emptyText: '暂无消息'
    },

    onShow() {
        tabbar.sync();
        this.setData({ tabItems: tabbar.getTabs('messages') });
        this.load();
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login' });
    },

    goNotifySettings() {
        wx.navigateTo({ url: '/pages/notification-settings/notification-settings' });
    },

    load() {
        if (!data.isLoggedIn()) {
            this.setData({ loggedIn: false, messages: [], filteredMessages: [], unreadSystem: 0, unreadChat: 0 });
            return;
        }
        this.setData({ loggedIn: true });
        const isRecruiter = data.getRole() === 'recruiter';
        this.setData({
            isRecruiter: isRecruiter,
            jobLabel: isRecruiter ? '我发布的职位' : '关联职位',
            companyLabel: isRecruiter ? '候选人 / 企业' : '关联企业 / 对象',
            extraLabel: '消息类型',
            extraOptions: isRecruiter ? TYPE_OPTIONS : SEEKER_TYPE_OPTIONS,
            extraFilter: this.data.typeFilter,
            jobNames: data.getJobFilterOptions(isRecruiter ? 'recruiter' : 'seeker'),
            companyNames: data.getObjectFilterOptions(isRecruiter ? 'recruiter' : 'seeker')
        });
        const all = data.getMessages();
        let unreadSystem = 0;
        let unreadChat = 0;
        for (let i = 0; i < all.length; i += 1) {
            const item = all[i];
            if (item.unread) {
                if (item.type === 'chat') unreadChat += 1;
                else unreadSystem += 1;
            }
        }
        this.setData({
            messages: this.withAvatar(all),
            unreadSystem: unreadSystem,
            unreadChat: unreadChat
        }, this.afterFilterChange);
    },

    withAvatar(messages) {
        const list = [];
        for (let i = 0; i < messages.length; i += 1) {
            const source = messages[i];
            const item = Object.assign({}, source);
            const chars = Array.from(item.title || '');
            item.avatar = chars.length > 0 ? chars[0] : '?';
            item.isChat = item.type === 'chat';
            item.isInterview = item.type === 'interview';
            const kind = data.notifyKindOf(source);
            item.typeText = this.kindText(kind);
            item.avatarClass = item.isChat ? 'avatar chat-avatar' : 'avatar';
            item.typeTagClass = item.isChat ? 'type-tag chat-tag' : 'type-tag';
            item.showInterviewBtn = !!item.interviewId;
            item.jobTitle = item.jobTitle || '';
            item.salary = item.salary || '';
            // 关联职位/企业与时间桶预计算，供多维筛选使用
            const refs = data.inferMessageRefs(source);
            item.refJobs = refs.jobTitles;
            item.refCompanies = refs.companyNames;
            item.timeBucket = timeBucketOf(item.time);
            list.push(item);
        }
        return list;
    },

    // 消息类型中文文案：按 notifyKindOf 分类，与筛选选项、通知设置一致
    kindText(kind) {
        if (kind === 'application') return '投递进展';
        if (kind === 'interview') return '面试邀请';
        if (kind === 'chat') return '企业沟通';
        if (kind === 'recommend') return '职位推荐';
        if (kind === 'recruitData') return '招聘数据';
        return '平台通知';
    },

    // 预计算顶部标签 / 三组筛选 chip 的选中态（WXML 只渲染 className）
    refreshFilterViews() {
        // 顶部 tab
        const tabDefs = [
            { key: 'all', text: '全部', badge: 0 },
            { key: 'system', text: '系统通知', badge: this.data.unreadSystem },
            { key: 'chat', text: '沟通消息', badge: this.data.unreadChat }
        ];
        const tabViews = [];
        for (let i = 0; i < tabDefs.length; i += 1) {
            const def = tabDefs[i];
            tabViews.push({
                key: def.key,
                text: def.text,
                badge: def.badge,
                showBadge: def.badge > 0,
                className: def.key === this.data.activeTab ? 'tab active' : 'tab'
            });
        }
        // 职位 chip：全平台职位 + 投递过的职位，不再只取消息里零星几个
        const jobDefs = [{ key: 'all', text: '全部职位' }];
        for (let i = 0; i < this.data.jobNames.length; i += 1) {
            jobDefs.push({ key: this.data.jobNames[i], text: this.data.jobNames[i] });
        }
        // 企业 chip
        const companyDefs = [{ key: 'all', text: '全部企业' }];
        for (let i = 0; i < this.data.companyNames.length; i += 1) {
            companyDefs.push({ key: this.data.companyNames[i], text: this.data.companyNames[i] });
        }
        this.setData({
            tabViews: tabViews,
            statusViews: buildChipViews(STATUS_OPTIONS, this.data.statusFilter),
            jobViews: buildChipViews(jobDefs, this.data.jobFilter),
            companyViews: buildChipViews(companyDefs, this.data.companyFilter),
            timeViews: buildChipViews(TIME_OPTIONS, this.data.timeFilter),
            extraViews: buildChipViews(this.data.extraOptions, this.data.extraFilter),
            filterArrowText: this.data.showFilter ? '收起' : '筛选'
        });
    },

    setTab(event) {
        this.setData({ activeTab: event.currentTarget.dataset.key }, this.afterFilterChange);
    },

    toggleFilter() {
        this.setData({ showFilter: !this.data.showFilter }, this.refreshFilterViews);
    },

    setStatusFilter(event) {
        this.setData({ statusFilter: event.currentTarget.dataset.key }, this.afterFilterChange);
    },

    setJobFilter(event) {
        this.setData({ jobFilter: event.currentTarget.dataset.key }, this.afterFilterChange);
    },

    setCompanyFilter(event) {
        this.setData({ companyFilter: event.currentTarget.dataset.key }, this.afterFilterChange);
    },

    setTimeFilter(event) {
        this.setData({ timeFilter: event.currentTarget.dataset.key }, this.afterFilterChange);
    },

    setExtraFilter(event) {
        // 两端第三组都是消息类型，只是选项不同；统一落到 typeFilter
        const key = event.currentTarget.dataset.key;
        this.setData({ typeFilter: key, extraFilter: key }, this.afterFilterChange);
    },

    afterFilterChange() {
        this.refreshFilterViews();
        this.applyFilter();
    },

    resetFilter() {
        this.setData({
            statusFilter: 'all',
            jobFilter: 'all',
            companyFilter: 'all',
            timeFilter: 'all',
            typeFilter: 'all',
            extraFilter: 'all'
        }, this.afterFilterChange);
    },

    applyFilter() {
        const all = this.data.messages;
        const tab = this.data.activeTab;
        const status = this.data.statusFilter;
        const job = this.data.jobFilter;
        const company = this.data.companyFilter;
        const time = this.data.timeFilter;
        const extra = this.data.extraFilter;
        const list = [];
        for (let i = 0; i < all.length; i += 1) {
            const item = all[i];
            if (!this.matchType(item, tab)) continue;
            if (!this.matchStatus(item, status)) continue;
            if (!this.matchJob(item, job)) continue;
            if (!this.matchCompany(item, company)) continue;
            if (!this.matchTime(item, time)) continue;
            if (!this.matchCategory(item, extra)) continue;
            list.push(item);
        }
        let count = 0;
        if (status !== 'all') count += 1;
        if (job !== 'all') count += 1;
        if (company !== 'all') count += 1;
        if (time !== 'all') count += 1;
        if (extra !== 'all') count += 1;
        this.setData({
            filteredMessages: list,
            filteredEmpty: list.length === 0,
            emptyText: count > 0 ? '没有符合条件的消息，试试重置筛选' : '暂无消息',
            filterCount: count,
            hasActiveFilter: count > 0,
            showFilterReset: count > 0,
            showFilterCount: count > 0,
            filterSummary: count > 0 ? ('已筛选 · ' + count + ' 项') : '全部消息'
        });
    },

    matchType(item, tab) {
        if (tab === 'chat') return item.isChat;
        if (tab === 'system') return !item.isChat;
        return true;
    },

    matchStatus(item, status) {
        if (status === 'unread') return item.unread === true;
        if (status === 'read') return item.unread !== true;
        return true;
    },

    matchJob(item, job) {
        if (job === 'all') return true;
        if (item.jobTitle === job) return true;
        const refs = item.refJobs || [];
        for (let i = 0; i < refs.length; i += 1) {
            if (refs[i] === job) return true;
        }
        return false;
    },

    matchCompany(item, company) {
        if (company === 'all') return true;
        const refs = item.refCompanies || [];
        for (let i = 0; i < refs.length; i += 1) {
            if (refs[i] === company) return true;
        }
        return false;
    },

    matchTime(item, time) {
        if (time === 'all') return true;
        return item.timeBucket === time;
    },

    // 两端统一按消息业务类型筛选，分类与通知设置的类别一致
    matchCategory(item, category) {
        if (category === 'all') return true;
        return data.notifyKindOf(item) === category;
    },

    openMessage(event) {
        const id = event.currentTarget.dataset.id;
        const messages = this.data.messages;
        let target = null;
        for (let i = 0; i < messages.length; i += 1) {
            if (messages[i].id === id) target = messages[i];
        }
        if (!target) return;

        if (target.isChat) {
            data.readChat(target.chatId);
            wx.navigateTo({ url: '/pages/chat/chat?id=' + target.chatId });
            return;
        }

        data.readMessage(id);
        this.load();
        const detail = Object.assign({}, target, {
            showSingleBtn: !target.showInterviewBtn
        });
        this.setData({ detailMessage: detail });
    },

    noop() {},

    closeDetail() {
        this.setData({ detailMessage: null });
    },

    openInterview() {
        const message = this.data.detailMessage;
        if (!message || !message.interviewId) return;
        this.setData({ detailMessage: null });
        wx.navigateTo({ url: '/pages/interviews/interviews?id=' + message.interviewId });
    },

    // 一个「全部已读」，作用范围跟随当前标签：
    // 系统通知标签只清系统、沟通消息标签只清沟通、全部标签两类都清。
    readAll() {
        const tab = this.data.activeTab;
        const unread = tab === 'system'
            ? this.data.unreadSystem
            : (tab === 'chat' ? this.data.unreadChat : this.data.unreadSystem + this.data.unreadChat);
        if (unread === 0) {
            toast.show('暂无未读消息');
            return;
        }
        if (tab !== 'chat') data.readSystemMessages();
        if (tab !== 'system') data.readChatMessages();
        this.load();
        toast.show('已全部标为已读');
    },

    onTabTap(event) {
        const key = event.currentTarget.dataset.key;
        tabbar.go(key);
    }
});
