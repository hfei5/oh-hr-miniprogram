const toast = require('../../utils/toast.js');

const WELFARE_OPTIONS = [
    '五险一金', '弹性工作', '股票期权', '带薪年假', '周末双休', '餐补', '交通补贴', '免费体检',
    '补充医疗', '年终奖金', '绩效奖金', '项目奖金', '房补', '通讯补贴', '员工旅游', '团建活动',
    '免费班车', '员工食堂', '定期体检', '节日福利', '生日福利', '培训晋升', '扁平管理', '股票激励'
];

Page({
    data: {
        options: [],
        selected: [],
        selectedCount: 0,
        confirmText: '确定'
    },

    onLoad() {
        // 回显来源页已选福利
        let current = '';
        const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
        if (pages.length > 1) {
            const prev = pages[pages.length - 2];
            if (prev && prev.data && prev.data.form && prev.data.form.welfare) {
                current = prev.data.form.welfare;
            }
        }
        const selected = current.split(/[、,，]/).map(function (v) { return v.trim(); }).filter(function (v) { return v !== ''; });
        const options = [];
        for (let i = 0; i < WELFARE_OPTIONS.length; i += 1) {
            const value = WELFARE_OPTIONS[i];
            const isSelected = selected.indexOf(value) >= 0;
            options.push({
                label: value,
                value: value,
                selected: isSelected,
                itemClass: isSelected ? 'welfare-chip-active' : ''
            });
        }
        this.setData({
            options: options,
            selected: selected.slice(),
            selectedCount: selected.length,
            confirmText: selected.length > 0 ? '确定（' + selected.length + '）' : '确定'
        });
    },

    // 点选切换选中态（多选，不关闭）
    toggleWelfare(event) {
        const value = event.currentTarget.dataset.value;
        if (!value) return;
        let selected = this.data.selected.slice();
        const index = selected.indexOf(value);
        if (index >= 0) {
            selected.splice(index, 1);
        } else {
            selected.push(value);
        }
        const options = this.data.options.slice();
        for (let i = 0; i < options.length; i += 1) {
            if (options[i].value === value) {
                options[i].selected = !options[i].selected;
                options[i].itemClass = options[i].selected ? 'welfare-chip-active' : '';
                break;
            }
        }
        this.setData({
            options: options,
            selected: selected,
            selectedCount: selected.length,
            confirmText: selected.length > 0 ? '确定（' + selected.length + '）' : '确定'
        });
    },

    // 确定：回写来源页并返回
    confirmWelfare() {
        const value = this.data.selected.join('、');
        const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
        let applied = false;
        if (pages.length > 1) {
            const prev = pages[pages.length - 2];
            if (prev && typeof prev.applyWelfarePick === 'function') {
                prev.applyWelfarePick(value);
                applied = true;
            }
        }
        if (!applied) {
            toast.show('已选择 ' + this.data.selectedCount + ' 项');
        }
        wx.navigateBack();
    }
});
