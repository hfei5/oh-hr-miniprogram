const toast = require('../../utils/toast.js');

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

function pad(value) {
    return value < 10 ? '0' + value : String(value);
}

function formatDate(year, month, day) {
    return year + '-' + pad(month) + '-' + pad(day);
}

function todayString() {
    const d = new Date();
    return formatDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

Page({
    data: {
        year: 0,
        month: 0,
        monthText: '',
        weekdays: WEEKDAYS,
        weeks: [],
        selected: '',
        selectedText: '',
        confirmText: '确定',
        todayText: ''
    },

    onLoad() {
        let current = '';
        const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
        if (pages.length > 1 && pages[pages.length - 2].data && pages[pages.length - 2].data.form) {
            current = pages[pages.length - 2].data.form.deadline || '';
        }
        const now = new Date();
        let year = now.getFullYear();
        let month = now.getMonth() + 1;
        let selected = '';
        const matched = String(current).match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (matched) {
            year = Number(matched[1]);
            month = Number(matched[2]);
            selected = current;
        } else if (current.indexOf('长期') >= 0) {
            selected = '长期有效';
        }
        this.setData({
            year: year,
            month: month,
            selected: selected,
            todayText: '今天 ' + todayString()
        }, this.refreshCalendar);
    },

    refreshCalendar() {
        const year = this.data.year;
        const month = this.data.month;
        const selected = this.data.selected;
        const today = todayString();
        const firstDay = new Date(year, month - 1, 1).getDay();
        const totalDays = new Date(year, month, 0).getDate();
        const cells = [];
        let i = 0;
        for (i = 0; i < firstDay; i += 1) {
            cells.push({ day: '', value: '', itemClass: 'date-cell cell-empty' });
        }
        for (i = 1; i <= totalDays; i += 1) {
            const value = formatDate(year, month, i);
            let itemClass = 'date-cell';
            if (value === today) itemClass += ' cell-today';
            if (value === selected) itemClass += ' cell-selected';
            if (value < today) itemClass += ' cell-past';
            cells.push({ day: String(i), value: value, itemClass: itemClass });
        }
        while (cells.length % 7 !== 0) {
            cells.push({ day: '', value: '', itemClass: 'date-cell cell-empty' });
        }
        const weeks = [];
        for (i = 0; i < cells.length; i += 7) {
            weeks.push({ days: cells.slice(i, i + 7) });
        }
        const selectedText = selected === '' ? '请选择截止日期' : selected;
        this.setData({
            monthText: year + '年' + pad(month) + '月',
            weeks: weeks,
            selectedText: selectedText,
            confirmText: selected === '' ? '确定' : '确定（' + selected + '）'
        });
    },

    prevMonth() {
        let year = this.data.year;
        let month = this.data.month - 1;
        if (month < 1) {
            month = 12;
            year -= 1;
        }
        this.setData({ year: year, month: month }, this.refreshCalendar);
    },

    nextMonth() {
        let year = this.data.year;
        let month = this.data.month + 1;
        if (month > 12) {
            month = 1;
            year += 1;
        }
        this.setData({ year: year, month: month }, this.refreshCalendar);
    },

    selectToday() {
        this.setData({ selected: todayString() }, this.refreshCalendar);
    },

    selectLongTerm() {
        this.applyToPrev('长期有效');
    },

    selectDay(event) {
        const value = event.currentTarget.dataset.value;
        if (!value) return;
        if (value < todayString()) {
            toast.show('截止日期不能早于今天');
            return;
        }
        this.setData({ selected: value }, this.refreshCalendar);
    },

    applyToPrev(value) {
        const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
        let applied = false;
        if (pages.length > 1) {
            const prev = pages[pages.length - 2];
            if (prev && typeof prev.applyDatePick === 'function') {
                prev.applyDatePick(value);
                applied = true;
            }
        }
        if (!applied) toast.show('已选择 ' + value);
        wx.navigateBack();
    },

    confirmDate() {
        if (!this.data.selected) {
            toast.show('请选择一个日期，或选择长期有效');
            return;
        }
        this.applyToPrev(this.data.selected);
    }
});
