const data = require('../../utils/data.js');
const tabbar = require('../../utils/tabbar.js');
const toast = require('../../utils/toast.js');

function markActive(list, active, field) {
    const result = [];
    for (let i = 0; i < list.length; i += 1) {
        const item = Object.assign({}, list[i]);
        item.chipClass = item[field] === active ? 'active' : '';
        result.push(item);
    }
    return result;
}

const TYPES = [
    { key: 'all', text: '全部' },
    { key: 'social', text: '社会招聘' },
    { key: 'campus', text: '校园招聘' }
];

Page({
    data: {
        tabItems: [],
        isRecruiter: false,
        // 求职者：找职位
        type: 'all',
        // 从首页「校园招聘 / 社会招聘」入口进来时锁定类型，不允许互相切换
        typeLocked: false,
        typeLockText: '',
        typeLockTitle: '找职位',
        skill: 'all',
        keyword: '',
        searchPlaceholder: '搜索职位、企业或技术技能',
        types: markActive(TYPES, 'all', 'key'),
        skills: [],
        jobs: [],
        resultText: '共 0 个职位',
        showEmpty: false,
        skillDescText: '',
        showSkillDesc: false,
        // 求职者：按技能方向推荐（从首页迁来）
        showSkillRecommend: false,
        skillText: '',
        recommendItems: [],
        // 招聘者：职位管理
        myJobs: [],
        myJobsEmpty: false,
        summaryText: '共 0 个职位',
        statusTabs: [
            { key: 'all', text: '全部', chipClass: 'active' },
            { key: 'online', text: '招聘中', chipClass: '' },
            { key: 'offline', text: '已下线', chipClass: '' },
            { key: 'review', text: '审核中', chipClass: '' },
            { key: 'draft', text: '草稿', chipClass: '' }
        ],
        statusTab: 'all',
        statusEmptyText: '还没有发布职位',
        // 删除职位二次确认
        showDeleteConfirm: false,
        deleteJobId: '',
        deleteJobTitle: ''
    },

    onLoad(options) {
        const input = options || {};
        const saved = data.getJobFilter();
        // 只有首页快捷入口传入的 campus/social 才锁定；普通进入仍沿用用户上次筛选
        const lockedType = input.type === 'campus' || input.type === 'social' ? input.type : '';
        const type = lockedType || saved.type || 'all';
        let skill = input.skill || saved.skill || 'all';
        // 首页/搜索带进来的可能是技能名称，统一归一成 id，保证筛选与选中态一致
        const catalog = data.getSkills();
        if (skill !== 'all') {
            for (let i = 0; i < catalog.length; i += 1) {
                if (catalog[i].id === skill || catalog[i].name === skill) {
                    skill = catalog[i].id;
                    break;
                }
            }
        }
        // 从搜索结果带着技能参数进来时，不沿用上次的关键词，避免结果为空
        const keyword = input.keyword || (input.skill ? '' : saved.keyword) || '';
        const skills = [{ id: 'all', name: '全部方向' }].concat(catalog);
        const lockedList = lockedType
            ? [TYPES[2], TYPES[1]].filter(function (item) { return item.key === lockedType; })
            : TYPES;
        this.setData({
            type: type,
            typeLocked: lockedType !== '',
            typeLockText: lockedType === 'campus' ? '仅看校园招聘岗位' : (lockedType === 'social' ? '仅看社会招聘岗位' : ''),
            typeLockTitle: lockedType === 'campus' ? '校园招聘' : (lockedType === 'social' ? '社会招聘' : '找职位'),
            skill: skill,
            keyword: keyword,
            searchPlaceholder: keyword || '搜索职位、企业或技术技能',
            types: markActive(lockedList, type, 'key'),
            skills: markActive(skills, skill, 'id')
        }, this.refresh);
    },

    onShow() {
        tabbar.sync();
        this.setData({ tabItems: tabbar.getTabs('jobs') });
        const isRecruiter = data.isLoggedIn() && data.getRole() === 'recruiter';
        wx.setNavigationBarTitle({ title: isRecruiter ? '职位管理' : this.data.typeLockTitle });
        this.refresh();
    },

    refresh() {
        const isRecruiter = data.isLoggedIn() && data.getRole() === 'recruiter';
        if (isRecruiter) {
            this.loadMyJobs();
            return;
        }
        const rawJobs = data.filterJobs({ type: this.data.type, skill: this.data.skill, keyword: this.data.keyword });
        // 列表卡片预计算详细地址文案（WXML 不做字符串拼接）；有坐标的标注地图图标
        const jobs = [];
        for (let i = 0; i < rawJobs.length; i += 1) {
            const job = Object.assign({}, rawJobs[i]);
            const parts = [];
            if (job.locationName) parts.push(job.locationName);
            if (job.location) parts.push(job.location);
            let text = parts.join(' · ').replace(/^\s*·\s*/, '').replace(/\s*·\s*$/, '');
            // 与 city 重复时只保留一段，避免「深圳 · 广东省深圳市…」
            if (text && job.city && text.indexOf(job.city) >= 0 && parts.length === 1) text = '';
            job.locationText = text;
            job.hasMap = !!(job.latitude && job.longitude);
            jobs.push(job);
        }
        // 技能方向推荐受通知设置里的「职位推荐」开关控制
        const loggedIn = data.isLoggedIn();
        const recommendEnabled = data.isNotifyEnabled('recommend');
        const recommendations = loggedIn && recommendEnabled ? data.getMySkillRecommendations(3) : [];
        const mySkills = loggedIn ? data.getMySkills() : [];
        this.setData({
            isRecruiter: false,
            jobs: jobs,
            resultText: '共 ' + jobs.length + ' 个职位',
            showEmpty: jobs.length === 0,
            showSkillRecommend: recommendations.length > 0,
            skillText: mySkills.length > 0 ? mySkills.join(' · ') : '未选择技能方向',
            recommendItems: recommendations
        }, this.refreshSkillDesc);
    },

    // 技能选岗合并进来后，选中方向时给出一句说明（文案在 JS 预计算）
    refreshSkillDesc() {
        const skill = this.data.skill;
        let desc = '';
        if (skill && skill !== 'all') {
            const all = data.getSkills();
            for (let i = 0; i < all.length; i += 1) {
                if (all[i].id === skill || all[i].name === skill) {
                    desc = all[i].desc + ' · 匹配 ' + all[i].name + ' 相关岗位';
                    break;
                }
            }
        }
        this.setData({ skillDescText: desc, showSkillDesc: desc !== '' });
    },

    loadMyJobs() {
        const list = data.getMyJobs();
        const tab = this.data.statusTab;
        const items = [];
        let online = 0;
        let offline = 0;
        let review = 0;
        let draft = 0;
        for (let i = 0; i < list.length; i += 1) {
            const job = list[i];
            const status = job.status || 'online';
            if (status === 'offline') offline += 1;
            else if (status === 'review') review += 1;
            else if (status === 'draft') draft += 1;
            else online += 1;

            // 按 Tab 过滤
            if (tab !== 'all' && status !== tab) continue;

            const stats = data.getJobStats(job.id);
            const statusText = status === 'offline' ? '已下架' : (status === 'review' ? '审核中' : (status === 'draft' ? '草稿' : '在招中'));
            const statusClass = status === 'offline' ? 'badge-off' : (status === 'draft' ? 'badge-draft' : (status === 'review' ? 'badge-review' : ''));
            const isDraft = status === 'draft';
            items.push({
                id: job.id,
                title: job.title,
                salary: job.salary,
                metaText: job.company + ' · ' + job.city + ' · ' + job.skill,
                tags: Array.isArray(job.tags) ? job.tags.slice(0, 3) : [],
                statusText: statusText,
                statusClass: statusClass,
                applicantText: stats.applications + ' 人投递',
                exposureText: String(stats.exposure),
                viewsText: String(stats.views),
                applicationsText: String(stats.applications),
                showWarn: status === 'review',
                warnText: '职位审核中，通过后将自动展示给求职者',
                postedText: job.postedAt || '',
                toggleText: isDraft ? '发布' : (status === 'offline' ? '重新上架' : '下架职位')
            });
        }
        const emptyTexts = {
            all: '还没有发布职位',
            online: '没有招聘中的职位',
            offline: '没有已下线的职位',
            review: '没有审核中的职位',
            draft: '没有草稿职位'
        };
        this.setData({
            isRecruiter: true,
            showSkillRecommend: false,
            recommendItems: [],
            myJobs: items,
            myJobsEmpty: items.length === 0,
            statusEmptyText: emptyTexts[tab],
            summaryText: '共 ' + list.length + ' 个职位 · 招聘中 ' + online + ' · 已下线 ' + offline + ' · 审核中 ' + review + ' · 草稿 ' + draft
        });
    },

    setStatusTab(event) {
        const key = event.currentTarget.dataset.key;
        const tabs = [];
        const source = this.data.statusTabs;
        for (let i = 0; i < source.length; i += 1) {
            const item = Object.assign({}, source[i]);
            item.chipClass = item.key === key ? 'active' : '';
            tabs.push(item);
        }
        this.setData({ statusTab: key, statusTabs: tabs }, this.loadMyJobs);
    },

    handleJobAction(event) {
        const id = event.currentTarget.dataset.id;
        const action = event.currentTarget.dataset.action;
        if (!id) return;
        if (action === 'edit') {
            wx.navigateTo({ url: '/pages/edit-job/edit-job?id=' + id });
            return;
        }
        if (action === 'applications') {
            // 「查看投递」只看当前岗位的投递人，带 jobId 让列表按岗位锁定筛选
            wx.navigateTo({ url: '/pages/pending-applications/pending-applications?jobId=' + id });
            return;
        }
        if (action === 'toggle') {
            const job = data.getJob(id);
            const next = job && (job.status === 'offline' || job.status === 'draft') ? 'online' : 'offline';
            const saved = data.setJobStatus(id, next);
            if (!saved) {
                toast.show('操作失败，请重试');
                return;
            }
            toast.show(next === 'offline' ? '职位已下架' : (job && job.status === 'draft' ? '草稿已发布' : '职位已重新上架'));
            this.loadMyJobs();
            return;
        }
        if (action === 'refresh') {
            const result = data.refreshJob(id);
            if (!result.ok) {
                toast.show('操作失败，请重试');
                return;
            }
            toast.show('职位已刷新，曝光已更新');
            this.loadMyJobs();
            return;
        }
        if (action === 'copy') {
            const copy = data.copyJob(id);
            if (!copy) {
                toast.show('复制失败，请重试');
                return;
            }
            toast.show('已复制为草稿');
            this.loadMyJobs();
            return;
        }
        if (action === 'delete') {
            const job = data.getJob(id);
            this.setData({
                showDeleteConfirm: true,
                deleteJobId: id,
                deleteJobTitle: job ? job.title : '该职位'
            });
        }
    },

    noop() {},

    closeDeleteConfirm() {
        this.setData({ showDeleteConfirm: false });
    },

    confirmDelete() {
        const id = this.data.deleteJobId;
        if (!id) return;
        const result = data.deleteJob(id);
        this.setData({ showDeleteConfirm: false, deleteJobId: '', deleteJobTitle: '' });
        if (!result.ok) {
            toast.show(result.reason === 'has_applications' ? '已有投递记录，请先下架职位' : '删除失败，请重试');
            return;
        }
        toast.show('职位已删除');
        this.loadMyJobs();
    },

    // 从工作台 reLaunch 进入，没有系统返回箭头，这里补一个左上角返回入口
    goWorkbench() {
        wx.reLaunch({ url: '/pages/index/index' });
    },

    goPostJob() {
        if (!data.isLoggedIn()) {
            wx.navigateTo({ url: '/pages/login/login?redirect=/pages/post-job/post-job' });
            return;
        }
        wx.navigateTo({ url: '/pages/post-job/post-job' });
    },

    // 筛选条件按账号保存，下次进入找职位自动恢复
    saveFilter() {
        // 锁定模式只是临时入口筛选，不能把 campus/social 写回普通找职位的默认筛选
        const saved = data.getJobFilter();
        data.saveJobFilter({
            type: this.data.typeLocked ? (saved.type || 'all') : this.data.type,
            skill: this.data.skill,
            keyword: this.data.keyword
        });
    },

    applyFilterChange(patch) {
        const self = this;
        this.setData(patch, function () {
            self.saveFilter();
            self.refresh();
        });
    },

    setType(event) {
        if (this.data.typeLocked) {
            toast.show(this.data.typeLockText);
            return;
        }
        const key = event.currentTarget.dataset.key;
        this.applyFilterChange({ type: key, types: markActive(TYPES, key, 'key') });
    },

    setSkill(event) {
        const key = event.currentTarget.dataset.key;
        this.applyFilterChange({ skill: key, skills: markActive(this.data.skills, key, 'id') });
    },

    goSearch() {
        wx.navigateTo({ url: '/pages/search/search' });
    },

    // 智能匹配：本地计算简历与各岗位的匹配度并排序
    goJobMatch() {
        wx.navigateTo({ url: '/pages/job-match/job-match' });
    },

    goDetail(event) {
        wx.navigateTo({ url: '/pages/job-detail/job-detail?id=' + event.currentTarget.dataset.id });
    },

    // 技能方向推荐卡片的入口
    goMySkills() {
        wx.navigateTo({ url: '/pages/my-skills/my-skills' });
    },

    goRecommendJob(event) {
        wx.navigateTo({ url: '/pages/job-detail/job-detail?id=' + event.currentTarget.dataset.id });
    },

    onTabTap(event) {
        const key = event.currentTarget.dataset.key;
        tabbar.go(key);
    }
});
