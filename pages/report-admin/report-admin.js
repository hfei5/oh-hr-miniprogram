const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');
const adminGuard = require('../../utils/admin-guard.js');

const TYPE_OPTIONS = [
    { key: 'all', text: '全部' },
    { key: 'report', text: '违规举报' },
    { key: 'feedback', text: '客服反馈' }
];

const STATUS_OPTIONS = [
    { key: 'all', text: '全部状态' },
    { key: 'pending', text: '待处理' },
    { key: 'processing', text: '处理中' },
    { key: 'resolved', text: '已回复' },
    { key: 'rejected', text: '已驳回' }
];

function markOptions(options, active) {
    const result = [];
    for (let i = 0; i < options.length; i += 1) {
        const item = Object.assign({}, options[i]);
        item.className = item.key === active ? 'filter-chip active' : 'filter-chip';
        result.push(item);
    }
    return result;
}

function statusClass(status) {
    if (status === 'resolved') return 'status-chip done';
    if (status === 'processing') return 'status-chip doing';
    if (status === 'rejected') return 'status-chip rejected';
    return 'status-chip';
}

function nowText() {
    const d = new Date();
    const pad = function (n) { return n < 10 ? '0' + n : String(n); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
        ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

Page({
    data: {
        noPermission: false,
        typeOptions: [],
        statusOptions: [],
        typeFilter: 'all',
        statusFilter: 'all',
        totalCount: 0,
        pendingCount: 0,
        processingCount: 0,
        doneCount: 0,
        items: [],
        hasItems: false,
        showDetail: false,
        detail: null,
        reply: ''
    },

    onLoad() {
        wx.setNavigationBarTitle({ title: '举报处置后台' });
        this.setData({
            typeOptions: markOptions(TYPE_OPTIONS, 'all'),
            statusOptions: markOptions(STATUS_OPTIONS, 'all')
        });
        if (!data.isCurrentUserAdmin()) {
            this.setData({ noPermission: true, items: [], hasItems: false });
            return;
        }
        // 管理员页隐藏微信自带「主页」按钮，避免一键回到普通首页
        adminGuard.hideHomeButton();
        this.refresh();
    },

    onShow() {
        if (!data.isCurrentUserAdmin()) {
            this.setData({ noPermission: true, items: [], hasItems: false });
            return;
        }
        adminGuard.hideHomeButton();
        this.refresh();
    },

    // 数据读取与处置均二次校验管理员身份，避免绕过入口直接进入页面
    refresh() {
        if (!data.isCurrentUserAdmin()) return;
        const all = data.getAllFeedbacks();
        let pending = 0;
        let processing = 0;
        let done = 0;
        const items = [];
        for (let i = 0; i < all.length; i += 1) {
            const item = all[i];
            if (item.status === 'pending') pending += 1;
            else if (item.status === 'processing') processing += 1;
            else done += 1;

            if (this.data.typeFilter !== 'all' && item.type !== this.data.typeFilter) continue;
            if (this.data.statusFilter !== 'all' && item.status !== this.data.statusFilter) continue;

            const content = typeof item.content === 'string' ? item.content : '';
            items.push({
                id: item.id,
                typeText: item.type === 'report' ? '举报' : '反馈',
                categoryText: item.categoryText || data.getFeedbackCategoryText(item.category),
                statusText: data.getFeedbackStatusText(item.status),
                statusClass: statusClass(item.status),
                summary: content.length > 46 ? content.slice(0, 46) + '…' : content,
                userText: item.userPhone ? ('提交人 ' + item.userPhone) : (item.role === 'recruiter' ? '招聘者提交' : '求职者提交'),
                targetText: item.targetName ? ('对象：' + item.targetName) : '',
                showTarget: !!item.targetName,
                createdAt: item.createdAt || ''
            });
        }
        this.setData({
            totalCount: all.length,
            pendingCount: pending,
            processingCount: processing,
            doneCount: done,
            items: items,
            hasItems: items.length > 0
        });
    },

    switchTypeFilter(event) {
        const key = event.currentTarget.dataset.key;
        if (!key || key === this.data.typeFilter) return;
        this.setData({ typeFilter: key, typeOptions: markOptions(TYPE_OPTIONS, key) }, this.refresh);
    },

    switchStatusFilter(event) {
        const key = event.currentTarget.dataset.key;
        if (!key || key === this.data.statusFilter) return;
        this.setData({ statusFilter: key, statusOptions: markOptions(STATUS_OPTIONS, key) }, this.refresh);
    },

    viewDetail(event) {
        if (!data.isCurrentUserAdmin()) return;
        const id = event.currentTarget.dataset.id;
        const all = data.getAllFeedbacks();
        for (let i = 0; i < all.length; i += 1) {
            const item = all[i];
            if (item.id !== id) continue;
            const images = Array.isArray(item.images) ? item.images : [];
            this.setData({
                detail: {
                    id: item.id,
                    typeText: item.type === 'report' ? '违规举报' : '客服反馈',
                    categoryText: item.categoryText || data.getFeedbackCategoryText(item.category),
                    statusText: data.getFeedbackStatusText(item.status),
                    content: typeof item.content === 'string' ? item.content : '',
                    images: images,
                    showImages: images.length > 0,
                    targetText: item.targetName || '未指定对象',
                    userText: item.userPhone ? (item.userPhone + ' · ' + (item.role === 'recruiter' ? '招聘者' : '求职者')) : (item.role === 'recruiter' ? '招聘者' : '求职者'),
                    createdAt: item.createdAt || '',
                    reply: item.reply || '',
                    showReply: !!item.reply,
                    canOfflineJob: item.targetType === 'job' && !!item.targetId,
                    canBanUser: item.targetType === 'user' && !!item.targetId,
                    targetId: item.targetId || '',
                    userId: item.userId || '',
                    banUserId: item.targetType === 'user' ? (item.targetId || '') : ''
                },
                reply: item.reply || '',
                showDetail: true
            });
            return;
        }
    },

    closeDetail() {
        this.setData({ showDetail: false, detail: null, reply: '' });
    },

    noop() {},

    // 退出登录：仅清除当前登录态，回到登录页可切换求职者/招聘者/管理员账号
    logout() {
        data.logout();
        wx.reLaunch({ url: '/pages/login/login' });
    },

    // 无权限时快捷切换到管理员账号
    goLogin() {
        wx.reLaunch({ url: '/pages/login/login' });
    },

    onReplyInput(event) {
        this.setData({ reply: event.detail.value || '' });
    },

    setStatus(event) {
        if (!data.isCurrentUserAdmin()) {
            toast.show('无处置权限，请用平台管理员账号登录');
            return;
        }
        const status = event.currentTarget.dataset.status;
        const detail = this.data.detail;
        if (!detail || !status) return;
        const reply = this.data.reply.trim();
        if ((status === 'resolved' || status === 'rejected') && reply === '') {
            toast.show('请先填写处理回复');
            return;
        }
        const ok = data.updateFeedback(detail.id, {
            status: status,
            reply: reply,
            handledAt: nowText()
        });
        if (!ok) {
            toast.show('操作失败，请重试');
            return;
        }
        toast.show('处理状态已更新');
        this.closeDetail();
        this.refresh();
    },

    offlineJob() {
        if (!data.isCurrentUserAdmin()) {
            toast.show('无处置权限，请用平台管理员账号登录');
            return;
        }
        const detail = this.data.detail;
        if (!detail || !detail.targetId) return;
        const ok = data.adminSetJobStatus(detail.targetId, 'offline');
        toast.show(ok ? '职位已下架' : '下架失败，请重试');
        this.refresh();
    },

    banUser() {
        if (!data.isCurrentUserAdmin()) {
            toast.show('无处置权限，请用平台管理员账号登录');
            return;
        }
        const detail = this.data.detail;
        if (!detail || !detail.banUserId) return;
        const ok = data.setAccountBanned(detail.banUserId, true);
        toast.show(ok ? '账号已封禁' : '封禁失败，请重试');
        this.refresh();
    }
});
