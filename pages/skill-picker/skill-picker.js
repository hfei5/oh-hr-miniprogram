const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');

// 技术方向独立选择页：目录较长，用页面原生滚动，避免预览环境弹层滑不动
Page({
    data: {
        keyword: '',
        items: [],
        selected: '',
        selectedName: '',
        totalCount: 0
    },

    onLoad() {
        let current = '';
        const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
        if (pages.length > 1 && pages[pages.length - 2].data && pages[pages.length - 2].data.form) {
            current = pages[pages.length - 2].data.form.skill || '';
        }
        this.setData({ selected: current }, this.refresh);
    },

    refresh() {
        const skills = data.getSkills();
        const keyword = String(this.data.keyword || '').trim().toLowerCase();
        const items = [];
        let selectedName = '';
        for (let i = 0; i < skills.length; i += 1) {
            const item = skills[i];
            if (keyword !== '' && item.name.toLowerCase().indexOf(keyword) < 0
                && String(item.desc).toLowerCase().indexOf(keyword) < 0) continue;
            const isSelected = item.name === this.data.selected;
            if (isSelected) selectedName = item.name;
            items.push({
                id: item.id,
                name: item.name,
                desc: item.desc,
                icon: item.icon,
                color: item.color,
                countText: item.count + ' 条公开线索',
                showCheck: isSelected,
                itemClass: isSelected ? 'skill-item skill-item-active' : 'skill-item'
            });
        }
        this.setData({
            items: items,
            totalCount: skills.length,
            selectedName: selectedName || this.data.selected
        });
    },

    handleSearchInput(event) {
        this.setData({ keyword: event.detail.value || '' }, this.refresh);
    },

    clearSearch() {
        this.setData({ keyword: '' }, this.refresh);
    },

    selectSkill(event) {
        const value = event.currentTarget.dataset.value;
        if (!value) return;
        const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
        let applied = false;
        if (pages.length > 1) {
            const prev = pages[pages.length - 2];
            if (prev && typeof prev.applySkillPick === 'function') {
                prev.applySkillPick(value);
                applied = true;
            }
        }
        if (!applied) toast.show('已选择 ' + value);
        wx.navigateBack();
    }
});
