const data = require('../../utils/data.js');
const toast = require('../../utils/toast.js');

Page({
    data: {
        keyword: '',
        jobs: [],
        companies: [],
        skills: [],
        searched: false,
        hotKeywords: [],
        searchHistory: [],
        showHistory: false
    },

    onLoad(options) {
        const self = this;
        const keyword = options && options.keyword ? decodeURIComponent(options.keyword) : '';
        this.setData({
            hotKeywords: data.getHotKeywords(),
            searchHistory: data.getSearchHistory()
        }, function () {
            self.setData({ showHistory: self.data.searchHistory.length > 0 });
            if (keyword !== '') self.setData({ keyword: keyword }, self.doSearch);
        });
    },

    handleInput(event) {
        this.setData({ keyword: event.detail.value });
    },

    handleConfirm() {
        this.doSearch();
    },

    setHot(event) {
        this.setData({ keyword: event.currentTarget.dataset.keyword }, this.doSearch);
    },

    clearKeyword() {
        this.setData({ keyword: '', jobs: [], companies: [], skills: [], searched: false });
    },

    clearHistory() {
        data.clearSearchHistory();
        this.setData({ searchHistory: [], showHistory: false });
        toast.show('已清空搜索历史');
    },

    doSearch() {
        const keyword = this.data.keyword.trim().toLowerCase();
        if (keyword === '') {
            this.setData({ jobs: [], companies: [], skills: [], searched: false });
            return;
        }

        const jobs = data.filterJobs({ keyword: keyword });
        const allCompanies = data.getCompanies();
        const companies = [];
        for (let i = 0; i < allCompanies.length; i += 1) {
            const c = allCompanies[i];
            const text = (c.name + ' ' + c.industry + ' ' + c.city + ' ' + c.desc).toLowerCase();
            if (text.indexOf(keyword) >= 0) companies.push(c);
        }
        const allSkills = data.getSkills();
        const skills = [];
        for (let i = 0; i < allSkills.length; i += 1) {
            const s = allSkills[i];
            const text = (s.name + ' ' + s.desc + ' ' + s.clues.join(' ')).toLowerCase();
            if (text.indexOf(keyword) >= 0) skills.push(s);
        }

        data.addSearchHistory(keyword);
        // 搜索词同步到找职位筛选，返回列表时直接沿用
        const jobFilter = data.getJobFilter();
        jobFilter.keyword = keyword;
        data.saveJobFilter(jobFilter);
        const history = data.getSearchHistory();
        this.setData({
            jobs: jobs,
            companies: data.decorateCompanies(companies),
            skills: skills,
            searched: true,
            searchHistory: history,
            showHistory: history.length > 0
        });
    },

    goJob(event) {
        wx.navigateTo({ url: '/pages/job-detail/job-detail?id=' + event.currentTarget.dataset.id });
    },

    goCompany(event) {
        wx.navigateTo({ url: '/pages/company/company?id=' + event.currentTarget.dataset.id });
    },

    goSkill(event) {
        wx.navigateTo({ url: '/pages/jobs/jobs?skill=' + encodeURIComponent(event.currentTarget.dataset.name) });
    }
});
