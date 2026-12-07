const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');
const security = require('../../utils/content-security.js');

const TYPES = [
    { key: 'feedback', text: '客服反馈' },
    { key: 'report', text: '违规举报' }
];

const VIEWS = [
    { key: 'form', text: '提交' },
    { key: 'records', text: '我的记录' }
];

Page({
    data: {
        loggedIn: false,
        isAdmin: false,
        types: TYPES,
        views: VIEWS,
        typeViews: [],
        viewViews: [],
        currentType: 'feedback',
        currentView: 'form',
        canAddImage: true,
        contentPlaceholder: '请描述你遇到的问题，方便我们尽快处理',
        submitText: '提交反馈',
        categoryTitle: '反馈类型',
        contentTitle: '问题描述',
        categoryOptions: [],
        categoryIndex: 0,
        categoryText: '',
        content: '',
        contentLength: 0,
        targetName: '',
        targetType: '',
        targetId: '',
        showTarget: false,
        images: [],
        showSubmitHint: false,
        records: [],
        allRecords: [],
        recordFilter: 'all',
        recordFilterViews: [],
        hasRecords: false,
        recordCountText: '0 条',
        showRecordDetail: false,
        detail: null
    },

    onLoad(options) {
        const opt = options || {};
        const type = opt.type === 'report' ? 'report' : 'feedback';
        let view = opt.view === 'records' ? 'records' : 'form';
        // 从聊天/职位/企业页跳转时预填举报对象，直接进入举报表单
        if (opt.targetName || opt.targetId) {
            view = 'form';
        }
        wx.setNavigationBarTitle({ title: type === 'report' ? '违规举报' : '客服反馈' });
        this.setData({
            loggedIn: data.isLoggedIn(),
            isAdmin: data.isCurrentUserAdmin(),
            currentType: type,
            currentView: view,
            // 从职位/企业/聊天页跳转时对象名经过 URL 编码，这里解码后再展示与提交
            targetName: data.decodeReportText(opt.targetName),
            targetType: data.decodeReportText(opt.targetType),
            targetId: data.decodeReportText(opt.targetId),
            showTarget: !!(opt.targetName || opt.targetId)
        }, () => {
            this.refreshCategories();
            this.refreshSwitchViews();
        });
        if (this.data.loggedIn) this.loadRecords();
    },

    onShow() {
        const isAdmin = data.isCurrentUserAdmin();
        if (this.data.isAdmin !== isAdmin) this.setData({ isAdmin: isAdmin });
        if (!this.data.loggedIn && data.isLoggedIn()) {
            this.setData({ loggedIn: true });
        }
        if (this.data.loggedIn) this.loadRecords();
    },

    // WXML 不写三元/比较表达式，切换态全部在 JS 预计算
    refreshSwitchViews() {
        const type = this.data.currentType;
        const view = this.data.currentView;
        const typeViews = [];
        for (let i = 0; i < TYPES.length; i += 1) {
            typeViews.push({
                key: TYPES[i].key,
                text: TYPES[i].text,
                className: TYPES[i].key === type ? 'type-item active' : 'type-item'
            });
        }
        const viewViews = [];
        for (let i = 0; i < VIEWS.length; i += 1) {
            viewViews.push({
                key: VIEWS[i].key,
                text: VIEWS[i].key === 'records' ? ('我的记录 ' + this.data.recordCountText) : '提交',
                className: VIEWS[i].key === view ? 'view-item active' : 'view-item'
            });
        }
        this.setData({
            typeViews: typeViews,
            viewViews: viewViews,
            canAddImage: this.data.images.length < 3,
            contentPlaceholder: type === 'report' ? '请说明发生了什么，例如对方的具体违规行为' : '请描述你遇到的问题，方便我们尽快处理',
            submitText: type === 'report' ? '提交举报' : '提交反馈',
            categoryTitle: type === 'report' ? '举报类型' : '反馈类型',
            contentTitle: type === 'report' ? '违规说明' : '问题描述'
        });
    },

    switchType(event) {
        const key = event.currentTarget.dataset.key;
        if (!key || key === this.data.currentType) return;
        this.setData({
            currentType: key,
            categoryIndex: 0,
            content: '',
            contentLength: 0,
            showSubmitHint: false,
            images: []
        }, () => {
            this.refreshCategories();
            this.refreshSwitchViews();
        });
        wx.setNavigationBarTitle({ title: key === 'report' ? '违规举报' : '客服反馈' });
    },

    switchView(event) {
        const key = event.currentTarget.dataset.key;
        if (!key || key === this.data.currentView) return;
        this.setData({ currentView: key, showRecordDetail: false, detail: null }, this.refreshSwitchViews);
        if (key === 'records') this.loadRecords();
    },

    refreshCategories() {
        const list = data.getFeedbackCategories(this.data.currentType);
        const options = [];
        for (let i = 0; i < list.length; i += 1) {
            options.push({ key: list[i].key, text: list[i].text });
        }
        this.setData({
            categoryOptions: options,
            categoryText: options.length > 0 ? options[0].text : ''
        });
    },

    onCategoryChange(event) {
        const index = Number(event.detail.value);
        const options = this.data.categoryOptions;
        if (index < 0 || index >= options.length) return;
        this.setData({ categoryIndex: index, categoryText: options[index].text });
    },

    onContentInput(event) {
        const value = event.detail.value || '';
        this.setData({ content: value, contentLength: value.length });
    },

    chooseImages() {
        const self = this;
        if (this.data.images.length >= 3) {
            toast.show('最多上传 3 张凭证图');
            return;
        }
        wx.chooseMedia({
            count: 3 - this.data.images.length,
            mediaType: ['image'],
            sourceType: ['album', 'camera'],
            success(res) {
                const files = res && res.tempFiles ? res.tempFiles : [];
                const manager = wx.getFileSystemManager();
                for (let i = 0; i < files.length; i += 1) {
                    const temp = files[i].tempFilePath;
                    manager.saveFile({
                        tempFilePath: temp,
                        success: function (saved) { self.appendImage(saved.savedFilePath); },
                        fail: function () { self.appendImage(temp); }
                    });
                }
            },
            fail() {
                // 用户取消选择，不打扰
            }
        });
    },

    appendImage(path) {
        const images = this.data.images.slice();
        if (images.length >= 3 || images.indexOf(path) >= 0) return;
        images.push(path);
        this.setData({ images: images }, this.refreshSwitchViews);
    },

    removeImage(event) {
        const index = Number(event.currentTarget.dataset.index);
        const images = this.data.images.slice();
        if (index < 0 || index >= images.length) return;
        images.splice(index, 1);
        this.setData({ images: images }, this.refreshSwitchViews);
    },

    previewImage(event) {
        const index = Number(event.currentTarget.dataset.index);
        wx.previewImage({ current: this.data.images[index], urls: this.data.images.slice() });
    },

    async submit() {
        if (!this.data.loggedIn) {
            wx.navigateTo({ url: '/pages/login/login?redirect=/pages/feedback/feedback' });
            return;
        }
        const options = this.data.categoryOptions;
        const category = options.length > 0 ? options[this.data.categoryIndex].key : '';
        const checkResult = await security.check(this.data.content, { scene: 4 });
        if (!checkResult.pass) {
            toast.show(checkResult.reason);
            return;
        }
        const record = data.submitFeedback({
            type: this.data.currentType,
            category: category,
            content: this.data.content,
            images: this.data.images,
            targetType: this.data.targetType,
            targetId: this.data.targetId,
            targetName: this.data.targetName
        });
        if (!record) {
            toast.show('请填写至少 5 个字的问题描述');
            return;
        }
        this.setData({
            content: '',
            contentLength: 0,
            images: [],
            targetName: '',
            targetType: '',
            targetId: '',
            showTarget: false,
            showSubmitHint: true,
            currentView: 'records'
        }, this.refreshSwitchViews);
        this.loadRecords();
        toast.show(this.data.currentType === 'report' ? '举报已提交' : '反馈已提交');
    },

    goForm() {
        this.setData({ currentView: 'form', showRecordDetail: false, detail: null });
    },

    loadRecords() {
        const all = data.getFeedbacks();
        const records = [];
        for (let i = 0; i < all.length; i += 1) {
            const item = all[i];
            const typeText = item.type === 'report' ? '举报' : '反馈';
            records.push({
                id: item.id,
                type: item.type,
                typeText: typeText,
                categoryText: item.categoryText || data.getFeedbackCategoryText(item.category),
                statusText: data.getFeedbackStatusText(item.status),
                statusClass: item.status === 'resolved' ? 'status-chip done' : (item.status === 'processing' ? 'status-chip doing' : 'status-chip'),
                summary: item.content.length > 40 ? item.content.slice(0, 40) + '…' : item.content,
                targetText: item.targetName ? ('对象：' + item.targetName) : '',
                createdAt: item.createdAt || ''
            });
        }
        this.setData({ allRecords: records }, this.applyRecordFilter);
    },

    // 举报记录可单独筛选：全部 / 客服反馈 / 违规举报
    applyRecordFilter() {
        const all = this.data.allRecords;
        const filter = this.data.recordFilter;
        const records = [];
        for (let i = 0; i < all.length; i += 1) {
            if (filter === 'all' || all[i].type === filter) records.push(all[i]);
        }
        const options = [
            { key: 'all', text: '全部' },
            { key: 'feedback', text: '客服反馈' },
            { key: 'report', text: '违规举报' }
        ];
        const filterViews = [];
        for (let i = 0; i < options.length; i += 1) {
            filterViews.push({
                key: options[i].key,
                text: options[i].text,
                className: options[i].key === filter ? 'record-filter active' : 'record-filter'
            });
        }
        this.setData({
            records: records,
            recordFilterViews: filterViews,
            hasRecords: records.length > 0,
            recordCountText: all.length + ' 条'
        }, this.refreshSwitchViews);
    },

    switchRecordFilter(event) {
        const key = event.currentTarget.dataset.key;
        if (!key || key === this.data.recordFilter) return;
        this.setData({ recordFilter: key, showRecordDetail: false, detail: null }, this.applyRecordFilter);
    },

    viewRecord(event) {
        const id = event.currentTarget.dataset.id;
        const all = data.getFeedbacks();
        for (let i = 0; i < all.length; i += 1) {
            if (all[i].id === id) {
                this.setData({
                    detail: Object.assign({}, all[i], {
                        typeText: all[i].type === 'report' ? '违规举报' : '客服反馈',
                        statusText: data.getFeedbackStatusText(all[i].status),
                        showTarget: !!all[i].targetName,
                        showReply: !!all[i].reply,
                        showImages: Array.isArray(all[i].images) && all[i].images.length > 0
                    }),
                    showRecordDetail: true
                });
                return;
            }
        }
    },

    closeRecord() {
        this.setData({ showRecordDetail: false, detail: null });
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login?redirect=/pages/feedback/feedback' });
    },

    goAdmin() {
        if (!data.isCurrentUserAdmin()) {
            toast.show('仅平台管理员可进入举报处置后台');
            return;
        }
        wx.navigateTo({ url: '/pages/report-admin/report-admin' });
    },

    noop() {}
});
