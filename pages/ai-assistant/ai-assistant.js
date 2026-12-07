const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');
const aiCloud = require('../../utils/ai-cloud.js');
const aiLocal = require('../../utils/ai.js');

const QUICK_QUESTIONS = [
    '我的简历怎么优化更容易被 HR 看到？',
    '鸿蒙开发者面试常问哪些问题？',
    '我不确定投什么岗位，帮我分析一下方向',
    '怎么写一段吸引人的自我评价？'
];

Page({
    data: {
        messages: [],
        inputText: '',
        sending: false,
        scrollTo: '',
        loggedIn: false,
        isSeeker: true,
        showChat: false,
        quickQuestions: QUICK_QUESTIONS,
        showQuick: true,
        sourceText: '',
        sendBtnClass: '',
        sendBtnText: '发送'
    },

    onLoad() {
        if (!data.isLoggedIn()) {
            this.setData({ loggedIn: false, showChat: false });
            return;
        }
        if (data.getRole() !== 'seeker') {
            this.setData({ loggedIn: true, isSeeker: false, showChat: false });
            return;
        }
        this.setData({
            loggedIn: true,
            isSeeker: true,
            showChat: true,
            messages: [{
                id: 'welcome',
                role: 'assistant',
                content: '你好，我是鸿云人才的 AI 求职助手。可以问我简历优化、岗位选择、面试准备等问题。涉及联系方式的内容我不会发送给模型。',
                rowClass: 'msg-row',
                showTime: false
            }]
        });
    },

    onInput(event) {
        this.setData({ inputText: event.detail.value || '' });
    },

    useQuick(event) {
        const text = event.currentTarget.dataset.text;
        if (!text) return;
        this.setData({ inputText: text });
        this.send();
    },

    async send() {
        if (this.data.sending) return;
        const text = (this.data.inputText || '').trim();
        if (text === '') {
            toast.show('请输入你想问的问题');
            return;
        }
        const now = Date.now();
        const userMsg = {
            id: 'u' + now,
            role: 'user',
            content: text,
            rowClass: 'msg-row mine',
            showTime: false
        };
        const messages = this.data.messages.slice();
        messages.push(userMsg);
        this.setData({
            messages: messages,
            inputText: '',
            sending: true,
            sendBtnClass: 'sending',
            sendBtnText: '思考中',
            showQuick: false,
            scrollTo: 'msg-' + userMsg.id
        });

        // 历史只保留最近 6 条角色对话，且过滤掉欢迎语
        const history = [];
        const source = this.data.messages.slice(0, this.data.messages.length - 1);
        for (let i = 0; i < source.length; i += 1) {
            if (source[i].id === 'welcome') continue;
            history.push({ role: source[i].role, content: source[i].content });
        }

        const result = await aiCloud.chat(text, history);
        const fallback = !result.ok;
        // 本地兜底时注入平台真实岗位/公司数据，让「找某城市的实习」这类问题也能给出具体答案
        const localContext = fallback ? {
            jobs: data.getVisibleJobs(),
            companies: data.getCompanies()
        } : null;
        const answerText = fallback
            ? aiLocal.localAnswer(text, data.getResume(), localContext)
            : result.text;
        const error = result.error || {};
        const sourceText = fallback
            ? '本地规则回答（大模型暂不可用：' + (error.friendly || '网络或额度异常') + '）'
            : (result.model ? '由 ' + result.model + ' 生成' : '');

        const reply = {
            id: 'a' + Date.now(),
            role: 'assistant',
            content: answerText,
            rowClass: 'msg-row',
            showTime: false
        };
        const done = this.data.messages.slice();
        done.push(reply);
        this.setData({
            messages: done,
            sending: false,
            sendBtnClass: '',
            sendBtnText: '发送',
            showQuick: true,
            sourceText: sourceText,
            scrollTo: 'msg-' + reply.id
        });
    },

    goResume() {
        wx.navigateTo({
            url: '/pages/resume/resume',
            fail: () => wx.reLaunch({ url: '/pages/resume/resume' })
        });
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login?redirect=/pages/ai-assistant/ai-assistant' });
    }
});
