const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');
const ai = require('../../utils/ai.js');
const aiCloud = require('../../utils/ai-cloud.js');

// 智能匹配岗位：本地规则先排序，点单个岗位可让大模型解读匹配原因。
Page({
    data: {
        loggedIn: false,
        isSeeker: true,
        showList: false,
        showEmpty: false,
        items: [],
        resultText: '共 0 个职位',
        hintText: '',
        hasResume: false
    },

    onShow() {
        this.load();
    },

    load() {
        if (!data.isLoggedIn()) {
            this.setData({ loggedIn: false, showList: false });
            return;
        }
        if (data.getRole() !== 'seeker') {
            this.setData({ loggedIn: true, isSeeker: false, showList: false });
            return;
        }
        const resume = data.getResume();
        const text = ai.resumeText(resume);
        const hasResume = text.length > 0;
        const jobs = data.filterJobs({ type: 'all', skill: 'all', keyword: '' });
        const ranked = ai.rankJobs(jobs, resume);
        const items = [];
        for (let i = 0; i < ranked.length; i += 1) {
            const item = ranked[i];
            items.push(Object.assign({}, item, {
                aiOpen: false,
                aiLoading: false,
                aiDone: false,
                aiToggleText: 'AI 解读这个岗位',
                aiScoreText: '',
                aiReasons: [],
                aiGaps: [],
                aiAdvice: '',
                aiSourceText: ''
            }));
        }
        this.setData({
            loggedIn: true,
            isSeeker: true,
            showList: true,
            showEmpty: items.length === 0,
            items: items,
            resultText: '共 ' + items.length + ' 个职位 · 按匹配度排序',
            hasResume: hasResume,
            hintText: hasResume
                ? '本地规则按技能、方向、城市、经验综合排序；点职位卡片里的「AI 解读」，可让大模型分析这个岗位适不适合你。'
                : '你还没有填写简历，当前按通用规则排序。先完善简历可以获得更准的匹配结果。'
        });
    },

    openJob(event) {
        const id = event.currentTarget.dataset.id;
        if (!id) return;
        wx.navigateTo({
            url: '/pages/job-detail/job-detail?id=' + id,
            fail: () => toast.show('打开职位失败，请重试')
        });
    },

    // 展开 / 收起 AI 解读；首次展开时调用大模型
    async toggleAi(event) {
        const id = event.currentTarget.dataset.id;
        const index = this.findIndex(id);
        if (index < 0) return;
        const item = this.data.items[index];
        if (item.aiOpen) {
            this.setItem(index, { aiOpen: false, aiToggleText: item.aiDone ? '查看 AI 解读' : 'AI 解读这个岗位' });
            return;
        }
        this.setItem(index, { aiOpen: true, aiToggleText: '收起 AI 解读' });
        if (item.aiDone) return;
        this.setItem(index, { aiLoading: true });
        const resume = data.getResume();
        const job = data.getJob(id);
        const localMatch = ai.matchResumeToJob(resume, job);
        const result = await aiCloud.explainMatch(resume, job, localMatch);
        if (!result.ok && !result.fallback) {
            this.setItem(index, { aiLoading: false, error: true });
            toast.show((result.error && result.error.friendly) || 'AI 解读失败，请稍后重试');
            return;
        }
        const source = result.ok ? result.data : result.fallback;
        this.setItem(index, {
            aiLoading: false,
            aiDone: true,
            aiToggleText: '收起 AI 解读',
            aiScoreText: 'AI 匹配度 ' + source.score + '%',
            aiReasons: source.reasons || [],
            aiGaps: source.gaps || [],
            aiAdvice: source.advice || '',
            aiSourceText: result.ok ? ('由 ' + (result.model || 'AI') + ' 生成，手机号邮箱已脱敏') : '本地规则解读'
        });
    },

    findIndex(id) {
        const items = this.data.items;
        for (let i = 0; i < items.length; i += 1) {
            if (items[i].id === id) return i;
        }
        return -1;
    },

    setItem(index, patch) {
        const key = 'items[' + index + ']';
        const update = {};
        const fields = Object.keys(patch);
        for (let i = 0; i < fields.length; i += 1) {
            update[key + '.' + fields[i]] = patch[fields[i]];
        }
        this.setData(update);
    },

    goResume() {
        wx.navigateTo({
            url: '/pages/resume/resume',
            fail: () => wx.reLaunch({ url: '/pages/resume/resume' })
        });
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login?redirect=/pages/job-match/job-match' });
    },

    goJobs() {
        wx.reLaunch({ url: '/pages/jobs/jobs' });
    },

    goAssistant() {
        wx.navigateTo({
            url: '/pages/ai-assistant/ai-assistant',
            fail: () => toast.show('打开 AI 助手失败')
        });
    }
});
