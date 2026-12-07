const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const TABS = [
    { key: 'all', text: '全部' },
    { key: 'pending', text: '待确认' },
    { key: 'accepted', text: '已确认' },
    { key: 'closed', text: '已结束' }
];

const STATUS_CLASS = {
    pending: 'badge pending',
    accepted: 'badge accepted',
    declined: 'badge declined',
    completed: 'badge completed',
    cancelled: 'badge cancelled'
};

function makeTabs(active) {
    const list = [];
    for (let i = 0; i < TABS.length; i += 1) {
        const tab = TABS[i];
        list.push({
            key: tab.key,
            text: tab.text,
            className: tab.key === active ? 'tab active' : 'tab'
        });
    }
    return list;
}

function statusWeight(status) {
    if (status === 'pending') return 0;
    if (status === 'accepted') return 1;
    return 2;
}

function dateParts(text) {
    const value = String(text || '');
    const match = value.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return { monthDay: value || '待定', weekday: '' };
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(year, month - 1, day);
    return {
        monthDay: (month < 10 ? '0' + month : month) + '-' + (day < 10 ? '0' + day : day),
        weekday: WEEKDAYS[date.getDay()] || ''
    };
}

Page({
    data: {
        loggedIn: false,
        isRecruiter: false,
        pageTitle: '面试日程',
        headDesc: '企业发来的面试邀请都在这里',
        tabs: makeTabs('all'),
        activeTab: 'all',
        items: [],
        filteredItems: [],
        empty: false,
        emptyText: '还没有面试邀请',
        emptyTip: '',
        pendingCount: 0,
        acceptedCount: 0,
        totalCount: 0,
        showPendingBanner: false,
        detail: null,
        focusId: ''
    },

    onLoad(options) {
        const focusId = options && options.id ? options.id : '';
        this.setData({ focusId: focusId });
    },

    onShow() {
        this.load();
    },

    load() {
        if (!data.isLoggedIn()) {
            this.setData({
                loggedIn: false, items: [], filteredItems: [], empty: false,
                pendingCount: 0, acceptedCount: 0, totalCount: 0, showPendingBanner: false, detail: null
            });
            return;
        }
        const isRecruiter = data.getRole() === 'recruiter';
        const raw = isRecruiter ? data.getSentInterviews() : data.getMyInterviews();
        const items = [];
        let pendingCount = 0;
        let acceptedCount = 0;
        for (let i = 0; i < raw.length; i += 1) {
            const item = raw[i];
            if (item.status === 'pending') pendingCount += 1;
            if (item.status === 'accepted') acceptedCount += 1;
            const parts = dateParts(item.date);
            const place = item.place || '';
            const contact = item.contact || '';
            const note = item.note || '';
            const latitude = Number(item.latitude) || 0;
            const longitude = Number(item.longitude) || 0;
            const hasLocation = latitude !== 0 && longitude !== 0;
            items.push({
                id: item.id,
                applicationId: item.applicationId || '',
                jobId: item.jobId || '',
                jobTitle: item.jobTitle || '职位',
                company: item.company || '企业',
                salary: item.salary || '',
                personLabel: isRecruiter ? '候选人' : '邀请方',
                personName: isRecruiter ? (item.applicantName || '求职者') : (item.recruiterName || item.company || '企业 HR'),
                monthDay: parts.monthDay,
                weekday: parts.weekday,
                time: item.time || '',
                whenText: parts.monthDay + ' ' + (parts.weekday ? parts.weekday + ' ' : '') + (item.time || ''),
                mode: item.mode || '线上视频',
                status: item.status,
                statusText: data.INTERVIEW_STATUS[item.status] || '待确认',
                statusClass: STATUS_CLASS[item.status] || 'badge',
                place: place,
                contact: contact,
                note: note,
                latitude: latitude,
                longitude: longitude,
                locationName: item.locationName || '',
                hasLocation: hasLocation,
                showPlace: place !== '',
                showNavigate: hasLocation,
                showContact: contact !== '',
                showNote: note !== '',
                showAccept: !isRecruiter && item.status === 'pending',
                arrivalConfirmed: !!item.arrivalConfirmed,
                arrivedAt: item.arrivedAt || '',
                arrivalLabel: item.arrivalConfirmed
                    ? (isRecruiter ? '候选人已到达面试地点' : '你已确认到达面试地点') + (item.arrivedAt ? ' · ' + item.arrivedAt : '')
                    : '',
                showConfirmArrival: !isRecruiter && item.status === 'accepted' && !item.arrivalConfirmed,
                showRecruiterActions: isRecruiter && item.status !== 'completed' && item.status !== 'cancelled',
                group: item.status === 'completed' || item.status === 'cancelled' || item.status === 'declined' ? 'closed' : item.status
            });
        }
        items.sort(function (a, b) {
            const weight = statusWeight(a.status) - statusWeight(b.status);
            if (weight !== 0) return weight;
            const dateA = String(a.monthDay) + ' ' + String(a.time);
            const dateB = String(b.monthDay) + ' ' + String(b.time);
            return dateA.localeCompare(dateB);
        });
        const focusId = this.data.focusId;
        const self = this;
        this.setData({
            loggedIn: true,
            tabs: makeTabs(this.data.activeTab),
            isRecruiter: isRecruiter,
            pageTitle: isRecruiter ? '面试日程 · 我发出的' : '面试日程',
            headDesc: isRecruiter ? '查看候选人确认情况与面试安排' : '企业发来的面试邀请都在这里',
            items: items,
            pendingCount: pendingCount,
            acceptedCount: acceptedCount,
            totalCount: items.length,
            showPendingBanner: !isRecruiter && pendingCount > 0,
            emptyTip: isRecruiter ? '去「收到的投递」里邀请候选人面试 →' : '投递职位后，企业可以在这里向你发出邀请 →'
        }, function () {
            self.applyFilter();
            if (focusId) {
                self.setData({ focusId: '' });
                self.openDetailById(focusId);
            }
        });
    },

    applyFilter() {
        const tab = this.data.activeTab;
        const all = this.data.items;
        const list = [];
        for (let i = 0; i < all.length; i += 1) {
            const item = all[i];
            if (tab === 'all') list.push(item);
            else if (tab === 'closed' && (item.status === 'completed' || item.status === 'cancelled' || item.status === 'declined')) list.push(item);
            else if (tab === item.status) list.push(item);
        }
        let emptyText = '暂无面试安排';
        if (tab === 'pending') emptyText = '没有待确认的邀请';
        if (tab === 'accepted') emptyText = '还没有已确认的面试';
        if (tab === 'closed') emptyText = '还没有已结束的面试';
        if (this.data.items.length === 0) emptyText = this.data.isRecruiter ? '还没有发出面试邀请' : '还没有收到面试邀请';
        this.setData({ filteredItems: list, empty: list.length === 0, emptyText: emptyText });
    },

    setTab(event) {
        const key = event.currentTarget.dataset.key;
        this.setData({ activeTab: key, tabs: makeTabs(key) }, this.applyFilter);
    },

    openDetail(event) {
        const id = event.currentTarget.dataset.id;
        this.openDetailById(id);
    },

    openDetailById(id) {
        const items = this.data.items;
        for (let i = 0; i < items.length; i += 1) {
            if (items[i].id === id) {
                this.setData({ detail: items[i] });
                return;
            }
        }
        toast.show('邀请不存在或已失效');
    },

    closeDetail() {
        this.setData({ detail: null });
    },

    noop() {},

    respond(event) {
        const id = event.currentTarget.dataset.id;
        const answer = event.currentTarget.dataset.answer;
        if (!data.respondInterview(id, answer)) {
            toast.show('操作失败，可能已处理过');
            return;
        }
        toast.show(answer === 'accepted' ? '已接受，请按时参加' : '已婉拒邀请');
        this.setData({ detail: null });
        this.load();
    },

    updateStatus(event) {
        const id = event.currentTarget.dataset.id;
        const status = event.currentTarget.dataset.status;
        if (!data.updateInterviewStatus(id, status)) {
            toast.show('操作失败，请重试');
            return;
        }
        toast.show(status === 'completed' ? '已标记面试完成' : '已取消邀请');
        this.setData({ detail: null });
        this.load();
    },

    // 求职者确认已到达面试地点（招聘者端随后能看到状态并收到消息）
    confirmArrival(event) {
        const id = event.currentTarget.dataset.id;
        if (!data.confirmInterviewArrival(id)) {
            toast.show('操作失败，请重试');
            return;
        }
        toast.show('已确认到达面试地点');
        this.setData({ detail: null });
        this.load();
    },

    // 打开微信内置地图导航到面试地点（腾讯底图，合规）
    openMap(event) {
        const id = event.currentTarget.dataset.id;
        const source = this.data.detail && this.data.detail.id === id
            ? [this.data.detail]
            : this.data.items;
        let target = null;
        for (let i = 0; i < source.length; i += 1) {
            if (source[i].id === id) target = source[i];
        }
        if (!target || !target.hasLocation) {
            toast.show('该面试未标注地图坐标，可按地点文字自行导航');
            return;
        }
        wx.openLocation({
            latitude: target.latitude,
            longitude: target.longitude,
            name: target.locationName || target.company || target.jobTitle,
            address: target.place || '',
            scale: 16,
            fail() {
                toast.show('打开地图失败，请检查位置权限');
            }
        });
    },

    goJob(event) {
        const id = event.currentTarget.dataset.id;
        if (!id) return;
        wx.navigateTo({ url: '/pages/job-detail/job-detail?id=' + id });
    },

    goProgress(event) {
        const id = event.currentTarget.dataset.app;
        if (!id) return;
        wx.navigateTo({ url: '/pages/progress/progress?id=' + id });
    },

    goReceived() {
        wx.reLaunch({ url: '/pages/skills/skills' });
    },

    goApplications() {
        wx.navigateTo({ url: '/pages/applications/applications' });
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login?redirect=/pages/interviews/interviews' });
    }
});
