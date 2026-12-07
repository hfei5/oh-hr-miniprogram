const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');

Page({
    data: {
        showLogin: false,
        showRolePrompt: false,
        showEditor: false,
        groups: [],
        selected: [],
        selectedText: '未选择',
        countText: '已选 0 个',
        limitText: '最多选择 6 个方向',
        recommendations: [],
        showRecommend: false,
        showEmpty: true,
        saving: false
    },

    onShow() {
        this.load();
    },

    load() {
        if (!data.isLoggedIn()) {
            this.setData({
                showLogin: true,
                showRolePrompt: false,
                showEditor: false,
                groups: [],
                selected: [],
                recommendations: [],
                showRecommend: false
            });
            return;
        }
        if (data.getRole() !== 'seeker') {
            this.setData({
                showLogin: false,
                showRolePrompt: true,
                showEditor: false,
                groups: [],
                recommendations: [],
                showRecommend: false
            });
            return;
        }
        this.applySkills(data.getMySkills());
    },

    // 所有展示字段在 JS 里算好，WXML 只绑定简单变量
    applySkills(selected) {
        const source = data.getSkillGroups();
        const groups = [];
        for (let i = 0; i < source.length; i += 1) {
            const group = source[i];
            const options = [];
            for (let k = 0; k < group.options.length; k += 1) {
                const name = group.options[k];
                const on = selected.indexOf(name) >= 0;
                options.push({
                    name: name,
                    chipClass: on ? 'chip-on' : '',
                    mark: on ? '✓' : '+'
                });
            }
            groups.push({ key: group.key, title: group.title, hint: group.hint, options: options });
        }
        const recommendations = data.getMySkillRecommendations(3);
        this.setData({
            showLogin: false,
            showRolePrompt: false,
            showEditor: true,
            groups: groups,
            selected: selected,
            selectedText: selected.length > 0 ? selected.join(' · ') : '还没有选择技能方向',
            countText: '已选 ' + selected.length + ' / ' + data.MY_SKILL_LIMIT + ' 个',
            limitText: '最多选择 ' + data.MY_SKILL_LIMIT + ' 个方向，选择后首页会优先推荐匹配职位',
            recommendations: recommendations,
            showRecommend: recommendations.length > 0,
            showEmpty: selected.length === 0
        });
    },

    toggleSkill(event) {
        const name = event.currentTarget.dataset.name;
        if (!name) return;
        const selected = this.data.selected.slice();
        const index = selected.indexOf(name);
        if (index >= 0) {
            selected.splice(index, 1);
        } else {
            if (selected.length >= data.MY_SKILL_LIMIT) {
                toast.show('最多选择 ' + data.MY_SKILL_LIMIT + ' 个');
                return;
            }
            selected.push(name);
        }
        this.applySkills(selected);
    },

    clearAll() {
        this.applySkills([]);
        toast.show('已清空，记得保存');
    },

    save() {
        if (this.data.saving) return;
        this.setData({ saving: true });
        const saved = data.saveMySkills(this.data.selected);
        this.setData({ saving: false });
        if (!saved) {
            toast.show('保存失败，请重试');
            return;
        }
        this.applySkills(data.getMySkills());
        toast.show('技能方向已保存');
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login?redirect=' + encodeURIComponent('/pages/my-skills/my-skills') });
    },

    goProfile() {
        wx.reLaunch({ url: '/pages/profile/profile' });
    },

    goJob(event) {
        wx.navigateTo({ url: '/pages/job-detail/job-detail?id=' + event.currentTarget.dataset.id });
    },

    goJobs() {
        wx.reLaunch({ url: '/pages/jobs/jobs' });
    }
});
