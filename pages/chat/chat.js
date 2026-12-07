const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');
const security = require('../../utils/content-security.js');

// 求职者视角：企业 HR 的自动回复
const SEEKER_REPLIES = [
    '收到你的消息，我们这边会尽快查看并回复你，感谢关注。',
    '你的背景和岗位要求比较匹配，方便的话可以再发一份项目经历给我们。',
    '好的，后续进展会在这个会话里同步给你，请留意消息。',
    '感谢你的耐心，我们正在集中安排面试，稍后会和你确认时间。'
];

// 招聘者视角：候选人的自动回复
const RECRUITER_REPLIES = [
    '收到，我会准备好相关项目与经历，方便时再和您详细沟通。',
    '感谢邀请，这个时间我可以参加面试，期待进一步交流。',
    '我已更新简历，辛苦您再看一下我的项目经历。',
    '好的，后续安排我会在这个会话里及时回复。'
];

// WXML 不写三元表达式，消息气泡样式在 JS 预计算
function decorateMessages(list, isRecruiter) {
    const messages = [];
    for (let i = 0; i < list.length; i += 1) {
        const msg = list[i];
        messages.push(Object.assign({}, msg, {
            msgClass: msg.from === 'me' ? 'msg-row mine' : 'msg-row',
            bubbleClass: msg.resumeCard === true ? 'bubble resume-bubble' : 'bubble',
            showResumeCard: msg.resumeCard === true,
            resumeMsgId: msg.id,
            resumeCardMeta: msg.resumeCardMeta || '',
            showResumeRequestButton: msg.resumeRequest === true && msg.from === 'peer' && !isRecruiter,
            showResumeRequestHint: msg.resumeRequest === true && msg.from === 'me' && !!isRecruiter
        }));
    }
    return messages;
}

Page({
    data: {
        chatId: '',
        peerName: '企业',
        peerShort: '企',
        peerStatus: '企业沟通',
        chatTip: '以下为企业沟通记录，消息仅对你可见',
        messages: [],
        input: '',
        lastId: '',
        replyIndex: 0,
        replies: SEEKER_REPLIES,
        isRecruiter: false,
        showQuickReplies: false,
        showResumeTool: false,
        quickReplyItems: [],
        lastApplicationId: '',
        chatResumeMsgId: ''
    },

    onLoad(options) {
        const id = options && options.id ? options.id : '';
        if (!data.isLoggedIn()) {
            toast.show('请先登录');
            const redirect = '/pages/chat/chat' + (id ? '?id=' + encodeURIComponent(id) : '');
            wx.navigateTo({ url: '/pages/login/login?redirect=' + encodeURIComponent(redirect) });
            return;
        }
        const chat = data.readChat(id);
        if (!chat) {
            toast.show('会话不存在');
            return;
        }
        const isRecruiter = data.getRole() === 'recruiter';
        const replies = isRecruiter ? RECRUITER_REPLIES : SEEKER_REPLIES;
        const quickReplyItems = [];
        for (let i = 0; i < replies.length; i += 1) {
            quickReplyItems.push({ index: i, text: replies[i].length > 12 ? replies[i].slice(0, 12) + '…' : replies[i] });
        }

        // 招聘者「查看简历」要定位到当前会话的候选人投递，不能随便取第一条
        let lastApplicationId = '';
        let chatResumeMsgId = '';
        if (isRecruiter) {
            const app = data.getReceivedApplicationByApplicant(chat.peerId || '');
            if (app) lastApplicationId = app.id;
            // 会话里对方主动发过简历卡片时，也记下来作为兜底入口
            const chats = chat.messages || [];
            let resumeOwnerId = '';
            for (let i = chats.length - 1; i >= 0; i -= 1) {
                if (chats[i].resumeCard === true) {
                    chatResumeMsgId = chats[i].id;
                    resumeOwnerId = chats[i].resumeOwnerId || '';
                    break;
                }
            }
            if (!lastApplicationId && resumeOwnerId) {
                const shared = data.getReceivedApplicationByApplicant(resumeOwnerId);
                if (shared) lastApplicationId = shared.id;
            }
            // 最后的兜底：按候选人昵称匹配投递，仍然找不到就提示对方先发简历
            if (!lastApplicationId && chat.peerName) {
                const apps = data.getReceivedApplications();
                for (let i = 0; i < apps.length; i += 1) {
                    if (apps[i].applicantName === chat.peerName) { lastApplicationId = apps[i].id; break; }
                }
            }
        }

        this.setData({
            chatId: id,
            peerName: chat.peerName,
            peerShort: chat.peerShort,
            peerStatus: isRecruiter ? '候选人沟通' : '企业沟通',
            chatTip: isRecruiter ? '以下为候选人沟通记录，消息仅对你可见' : '以下为企业沟通记录，消息仅对你可见',
            messages: decorateMessages(chat.messages, isRecruiter),
            replies: replies,
            isRecruiter: isRecruiter,
            showQuickReplies: isRecruiter,
            showResumeTool: !isRecruiter,
            quickReplyItems: quickReplyItems,
            lastApplicationId: lastApplicationId,
            chatResumeMsgId: chatResumeMsgId
        }, this.updateLastId);
    },

    handleInput(event) {
        this.setData({ input: event.detail.value });
    },

    // 求职者：把个人简历作为卡片发给招聘者
    sendResume() {
        if (this.data.isRecruiter) {
            toast.show('招聘者无需发送个人简历');
            return;
        }
        const result = data.shareResumeInChat(this.data.chatId);
        if (!result.ok) {
            if (result.reason === 'empty') {
                toast.show('请先完善简历再发送');
                wx.navigateTo({ url: '/pages/resume/resume' });
            } else if (result.reason === 'role') {
                toast.show('只有求职者可以发送简历');
            } else {
                toast.show('发送失败，请重试');
            }
            return;
        }
        this.refresh();
        toast.show('简历已发送给对方');
        // 演示版模拟企业 HR 收到简历后的回复
        const self = this;
        setTimeout(() => {
            data.addChatMessage(self.data.chatId, { from: 'peer', content: '已收到你的简历，我们会尽快查看并回复你。' });
            self.refresh();
        }, 900);
    },

    // 点消息里的简历卡片，查看完整简历（含附件）
    viewChatResume(event) {
        const msgId = event.currentTarget.dataset.id;
        if (!msgId) return;
        wx.navigateTo({
            url: '/pages/candidate-resume/candidate-resume?chatId=' + this.data.chatId + '&msgId=' + msgId,
            fail: () => toast.show('打开简历失败，请重试')
        });
    },

    // 招聘者：发送职位卡片
    sendJobCard() {
        const chat = data.getChat(this.data.chatId);
        let title = '在招职位';
        if (chat && Array.isArray(chat.messages)) {
            for (let i = 0; i < chat.messages.length; i += 1) {
                if (chat.messages[i].jobTitle) { title = chat.messages[i].jobTitle; break; }
            }
        }
        const jobs = data.getMyJobs();
        const job = jobs.length > 0 ? jobs[0] : null;
        const card = job
            ? '【职位推荐】' + job.title + ' · ' + job.salary + ' · ' + job.city + '，感兴趣可以聊聊。'
            : '【职位推荐】我这里有一个在招职位，方便的话可以详细沟通。';
        data.addChatMessage(this.data.chatId, { from: 'me', content: card, jobTitle: title });
        this.setData({ input: '' }, this.refresh);
        toast.show('职位卡片已发送');
    },

    // 招聘者：发起面试邀请——跳到邀请页真正创建面试记录（不再只发一句文本）
    sendInterviewInvite() {
        const appId = this.data.lastApplicationId;
        if (!appId) {
            toast.show('该会话没有关联的投递，暂时不能发面试邀请');
            return;
        }
        const app = data.getApplication(appId);
        if (!app) {
            toast.show('投递记录不存在，请稍后再试');
            return;
        }
        wx.navigateTo({
            url: '/pages/interview-invite/interview-invite?appId=' + appId,
            fail: () => toast.show('打开面试邀请页失败')
        });
    },

    // 招聘者：快捷回复
    quickReply(event) {
        const index = Number(event.currentTarget.dataset.index);
        const replies = this.data.replies;
        if (index < 0 || index >= replies.length) return;
        const text = replies[index];
        data.addChatMessage(this.data.chatId, { from: 'me', content: text });
        this.refresh();
    },

    // 求职者：收到索要后，在消息卡片里一键发简历
    sendResumeFromRequest() {
        this.sendResume();
    },

    // 招聘者：主动索要简历。相比打招呼就自动发简历，这种方式尊重候选人隐私设置
    requestResume() {
        if (!this.data.isRecruiter) {
            toast.show('只有招聘者可以索要简历');
            return;
        }
        const ok = data.addChatMessage(this.data.chatId, {
            from: 'me',
            content: '您好，方便发一份最新简历吗？我想进一步了解您的项目经历。',
            resumeRequest: true
        });
        if (!ok) {
            toast.show('发送失败，请重试');
            return;
        }
        this.refresh();
        toast.show('已向对方索要简历');
        // 演示版模拟候选人看到请求后的回复
        const self = this;
        setTimeout(() => {
            data.addChatMessage(self.data.chatId, { from: 'peer', content: '好的，我这就把简历发给您。' });
            self.refresh();
        }, 900);
    },

    // 招聘者：查看候选人简历（完整简历页，不是投递进度页）
    viewResume() {
        if (this.data.lastApplicationId) {
            wx.navigateTo({
                url: '/pages/candidate-resume/candidate-resume?id=' + this.data.lastApplicationId,
                fail: () => toast.show('打开简历失败，请重试')
            });
            return;
        }
        if (this.data.chatResumeMsgId) {
            wx.navigateTo({
                url: '/pages/candidate-resume/candidate-resume?chatId=' + this.data.chatId + '&msgId=' + this.data.chatResumeMsgId,
                fail: () => toast.show('打开简历失败，请重试')
            });
            return;
        }
        toast.show('该会话暂无关联简历，可让对方先发送简历');
    },

    // 举报对方：跳转到举报页并带上会话对象信息
    reportPeer() {
        const chat = data.getChat(this.data.chatId);
        const peerId = chat && chat.peerId ? chat.peerId : this.data.chatId;
        const targetType = this.data.isRecruiter ? 'candidate' : 'recruiter';
        const parts = [
            '/pages/feedback/feedback?type=report',
            '&targetType=' + targetType,
            '&targetId=' + encodeURIComponent(peerId),
            '&targetName=' + encodeURIComponent(this.data.peerName || '聊天对象')
        ];
        wx.navigateTo({ url: parts.join('') });
    },

    async send() {
        const text = this.data.input.trim();
        if (text === '') return;
        if (!this.data.chatId) return;

        const checkResult = await security.check(text, { scene: 4 });
        if (!checkResult.pass) {
            toast.show(checkResult.reason);
            return;
        }
        data.addChatMessage(this.data.chatId, { from: 'me', content: text });
        this.setData({ input: '' }, this.refresh);

        const self = this;
        const replies = this.data.replies;
        const reply = replies[this.data.replyIndex % replies.length];
        this.setData({ replyIndex: this.data.replyIndex + 1 });
        setTimeout(() => {
            data.addChatMessage(self.data.chatId, { from: 'peer', content: reply });
            self.refresh();
        }, 900);
    },

    refresh() {
        const chat = data.getChat(this.data.chatId);
        if (!chat) return;
        this.setData({ messages: decorateMessages(chat.messages, this.data.isRecruiter) }, this.updateLastId);
    },

    updateLastId() {
        const messages = this.data.messages;
        if (messages.length === 0) return;
        this.setData({ lastId: 'msg-' + messages[messages.length - 1].id });
    }
});
