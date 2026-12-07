const toast = require('../../utils/toast.js');

// 自定义薪资：招聘者填两个数字区间 + 单位，不局限于预设档位
const UNITS = [
    { label: 'K / 月', value: 'K' },
    { label: '元 / 月', value: '元' },
    { label: '万 / 年', value: '万' }
];

function markUnits(activeIndex) {
    const units = [];
    for (let i = 0; i < UNITS.length; i += 1) {
        units.push({
            label: UNITS[i].label,
            value: UNITS[i].value,
            itemClass: i === activeIndex ? 'unit-chip-active' : ''
        });
    }
    return units;
}

function parseCurrent(text) {
    const result = { min: '', max: '', unitIndex: 0, negotiable: false };
    const value = String(text || '').trim();
    if (value === '') return result;
    if (value.indexOf('面议') >= 0) {
        result.negotiable = true;
        return result;
    }
    let matched = value.match(/^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*(K|万元|万|元)?$/i);
    if (matched) {
        result.min = matched[1];
        result.max = matched[2];
    } else {
        matched = value.match(/^(\d+(?:\.\d+)?)\s*(K|万元|万|元)?/i);
        if (matched) result.min = matched[1];
    }
    const unitText = value.indexOf('万') >= 0 ? '万' : (value.indexOf('元') >= 0 ? '元' : 'K');
    if (value.indexOf('万') >= 0 || value.indexOf('元') >= 0) {
        for (let i = 0; i < UNITS.length; i += 1) {
            if (UNITS[i].value === unitText) result.unitIndex = i;
        }
    }
    return result;
}

Page({
    data: {
        minValue: '',
        maxValue: '',
        unitIndex: 0,
        units: [],
        negotiable: false,
        resultText: '',
        confirmText: '确定'
    },

    onLoad() {
        let current = '';
        const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
        if (pages.length > 1 && pages[pages.length - 2].data && pages[pages.length - 2].data.form) {
            current = pages[pages.length - 2].data.form.salary || '';
        }
        const parsed = parseCurrent(current);
        this.setData({
            minValue: parsed.min,
            maxValue: parsed.max,
            unitIndex: parsed.unitIndex,
            units: markUnits(parsed.unitIndex),
            negotiable: parsed.negotiable,
            resultText: this.buildText(parsed.min, parsed.max, parsed.unitIndex, parsed.negotiable),
            confirmText: parsed.negotiable ? '确定（面议）' : '确定'
        });
    },

    buildText(min, max, unitIndex, negotiable) {
        if (negotiable) return '面议';
        const unit = UNITS[unitIndex] ? UNITS[unitIndex].value : 'K';
        if (min && max) return min + '-' + max + unit;
        if (min) return min + unit + '以上';
        if (max) return max + unit + '以内';
        return '';
    },

    refreshResult() {
        const text = this.buildText(this.data.minValue, this.data.maxValue, this.data.unitIndex, false);
        this.setData({
            resultText: text,
            confirmText: text === '' ? '确定' : '确定（' + text + '）'
        });
    },

    handleMinInput(event) {
        this.setData({ minValue: event.detail.value || '' }, this.refreshResult);
    },

    handleMaxInput(event) {
        this.setData({ maxValue: event.detail.value || '' }, this.refreshResult);
    },

    chooseUnit(event) {
        const value = event.currentTarget.dataset.value;
        let index = 0;
        for (let i = 0; i < UNITS.length; i += 1) {
            if (UNITS[i].value === value) index = i;
        }
        this.setData({ unitIndex: index, units: markUnits(index) }, this.refreshResult);
    },

    // 一键设为面议，直接写回上一页
    chooseNegotiable() {
        this.applyToPrev('面议');
    },

    applyToPrev(value) {
        const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
        let applied = false;
        if (pages.length > 1) {
            const prev = pages[pages.length - 2];
            if (prev && typeof prev.applySalaryPick === 'function') {
                prev.applySalaryPick(value);
                applied = true;
            }
        }
        if (!applied) toast.show('已选择 ' + value);
        wx.navigateBack();
    },

    confirmSalary() {
        const min = String(this.data.minValue || '').trim();
        const max = String(this.data.maxValue || '').trim();
        const numberReg = /^\d+(?:\.\d+)?$/;
        if (min === '' && max === '') {
            toast.show('请填写薪资区间，或选择面议');
            return;
        }
        if ((min !== '' && !numberReg.test(min)) || (max !== '' && !numberReg.test(max))) {
            toast.show('请填写数字，例如 8、15');
            return;
        }
        if (min !== '' && max !== '' && Number(max) < Number(min)) {
            toast.show('最高薪资不能低于最低薪资');
            return;
        }
        this.applyToPrev(this.buildText(min, max, this.data.unitIndex, false));
    }
});
