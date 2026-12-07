const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');

const SAMPLE_JOB = {
    title: 'OpenHarmony 系统框架工程师',
    company: '深开鸿',
    salary: '25-45K'
};

const VARIABLES = [
    { key: 'job', value: '{职位}', desc: '职位名称' },
    { key: 'company', value: '{公司}', desc: '企业名称' },
    { key: 'salary', value: '{薪资}', desc: '薪资范围' },
    { key: 'me', value: '{我}', desc: '我的昵称' }
];

Page({
    data: {
        loggedIn: false,
        greeting: '',
        count: 0,
        limit: 200,
        variables: VARIABLES,
        preview: ''
    },

    onShow() {
        if (!data.isLoggedIn()) {
            this.setData({ loggedIn: false, greeting: '', count: 0, preview: '' });
            return;
        }
        const text = data.getGreeting();
        this.setData({
            loggedIn: true,
            greeting: text,
            count: text.length,
            limit: data.GREETING_LIMIT || 200
        });
        this.refreshPreview(text);
    },

    refreshPreview(text) {
        const value = typeof text === 'string' && text.trim() !== '' ? text : data.getDefaultGreeting();
        this.setData({ preview: data.renderGreeting(value, SAMPLE_JOB) });
    },

    onGreetingInput(event) {
        const text = String(event.detail.value || '').slice(0, this.data.limit);
        this.setData({ greeting: text, count: text.length });
        this.refreshPreview(text);
    },

    insertVar(event) {
        const value = event.currentTarget.dataset.value;
        const text = (this.data.greeting + value).slice(0, this.data.limit);
        this.setData({ greeting: text, count: text.length });
        this.refreshPreview(text);
    },

    resetDefault() {
        const text = data.getDefaultGreeting();
        this.setData({ greeting: text, count: text.length });
        this.refreshPreview(text);
        toast.show('已恢复默认，记得保存');
    },

    save() {
        const text = this.data.greeting.trim();
        if (text === '') {
            toast.show('内容不能为空');
            return;
        }
        if (!data.saveGreeting(text)) {
            toast.show('保存失败，请重试');
            return;
        }
        toast.show('已保存');
        setTimeout(() => wx.navigateBack(), 500);
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login' });
    }
});
