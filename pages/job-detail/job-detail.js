const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');

Page({
    data: {
        job: null,
        company: null,
        companyLogoUrl: '',
        companyLogoText: '',
        companyHasLogo: false,
        applied: false,
        offline: false,
        applyText: '立即投递',
        applyClass: '',
        // 招聘者身份：不能给自己/他人职位投递，隐藏投递与收藏入口
        isRecruiter: false,
        isOwnJob: false,
        showApplyBar: true,
        applyBarTip: '',
        showFavorite: true,
        ownerHint: '',
        favorite: false,
        favoriteText: '收藏',
        favoriteClass: '',
        showContinueChat: false,
        chatId: '',
        showApplySuccess: false,
        applicationId: '',
        shareOpen: false,
        shareTitle: '',
        shareText: '',
        sharePath: '',
        // 工作地点：微信原生地图（腾讯底图），有经纬度才渲染地图与导航
        hasLocation: false,
        showMap: false,
        locationText: '',
        mapLatitude: 0,
        mapLongitude: 0,
        mapMarkers: []
    },

    onLoad(options) {
        const id = options && options.id ? options.id : '';
        const job = data.getJob(id);
        if (!job) {
            // 好友分享过来的职位可能还没同步到本机，落到搜索页并预填职位名，避免白屏
            const sharedTitle = options && options.t ? decodeURIComponent(options.t) : '';
            if (sharedTitle) {
                wx.redirectTo({ url: '/pages/search/search?keyword=' + encodeURIComponent(sharedTitle) });
                return;
            }
            toast.show('职位不存在');
            return;
        }
        const shareTitle = '【招聘】' + job.title + ' · ' + job.salary + ' · ' + job.company;
        const sharePath = '/pages/job-detail/job-detail?id=' + job.id + '&t=' + encodeURIComponent(job.title);
        const offline = job.status === 'offline';
        const applied = data.hasApplied(id);
        let continueChatId = '';
        if (applied) {
            // 已投递的职位直接给「继续沟通」入口，不用再点一次投递
            const existing = data.findOrCreateChat(job.companyId || job.company, job.company, job.company.charAt(0), {
                jobTitle: job.title,
                salary: job.salary
            });
            continueChatId = existing ? existing.id : '';
        }
        const brief = String(job.desc || '').slice(0, 46);
        const lines = [
            '【鸿云人才】' + job.title,
            job.company + ' · ' + job.city + ' · ' + job.salary,
            (job.experience || '') + ' · ' + (job.education || ''),
            brief ? brief + '…' : '',
            '在「鸿云人才」小程序搜索该职位即可查看详情'
        ];
        const shareText = lines.filter(function (line) { return line !== ''; }).join('\n');
        const company = data.getCompany(job.companyId);
        const logoView = data.getCompanyLogoView(company);
        // 招聘者不能投递职位（尤其不能自己投自己），收藏也仅对求职者有意义
        const isRecruiter = data.isLoggedIn() && data.getRole() === 'recruiter';
        const uid = data.getCurrentUserId();
        const isOwnJob = isRecruiter && !!uid && !!job.ownerId && job.ownerId === uid;
        const ownerHint = isOwnJob ? '这是你发布的职位，可在「职位」页管理' : (isRecruiter ? '招聘者账号不可投递职位' : '');
        // 地图展示：只在有合法经纬度时渲染，WXML 不做数值判断
        const lat = Number(job.latitude);
        const lng = Number(job.longitude);
        const hasCoords = !!job.latitude && !!job.longitude
            && !isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
        const locationText = (job.locationName ? job.locationName + ' · ' : '') + (job.location || '');
        this.setData({
            hasLocation: !!(job.location || job.locationName),
            showMap: hasCoords,
            locationText: locationText.replace(/^\s*·\s*/, '').replace(/\s*·\s*$/, ''),
            mapLatitude: hasCoords ? lat : 0,
            mapLongitude: hasCoords ? lng : 0,
            mapMarkers: hasCoords ? [{
                id: 1,
                latitude: lat,
                longitude: lng,
                name: job.locationName || job.company || job.title,
                callout: {
                    content: job.locationName || job.title,
                    color: '#183330',
                    fontSize: 12,
                    borderRadius: 8,
                    padding: 6,
                    display: 'ALWAYS'
                }
            }] : [],
            job: job,
            company: company,
            companyLogoUrl: logoView.logoUrl,
            companyLogoText: logoView.logoText,
            companyHasLogo: logoView.hasLogo,
            applied: applied,
            offline: offline,
            isRecruiter: isRecruiter,
            isOwnJob: isOwnJob,
            showApplyBar: !isRecruiter,
            applyBarTip: ownerHint,
            showFavorite: !isRecruiter,
            applyText: offline ? '职位已下架' : (applied ? '已投递' : '立即投递'),
            applyClass: offline || applied ? 'disabled' : '',
            showContinueChat: applied && continueChatId !== '',
            chatId: continueChatId,
            shareTitle: shareTitle,
            shareText: shareText,
            sharePath: sharePath
        });
        this.refreshFavorite();
    },

    // 微信右上角转发 / 按钮 open-type="share" 都会走这里
    onShareAppMessage() {
        return {
            title: this.data.shareTitle || '鸿云人才 · 开源鸿蒙生态职位',
            path: this.data.sharePath || '/pages/index/index'
        };
    },

    // 分享到朋友圈（基础库支持时生效，不支持会被微信忽略）
    onShareTimeline() {
        const job = this.data.job;
        return {
            title: this.data.shareTitle || '鸿云人才 · 开源鸿蒙生态职位',
            query: job && job.id ? 'id=' + job.id + '&t=' + encodeURIComponent(job.title) : ''
        };
    },

    openShare() {
        this.setData({ shareOpen: true });
    },

    closeShare() {
        this.setData({ shareOpen: false });
    },

    noop() {},

    copyShare() {
        if (!wx.setClipboardData) {
            toast.show('请长按文案手动复制');
            return;
        }
        wx.setClipboardData({
            data: this.data.shareText,
            success: () => toast.show('已复制，发给好友吧'),
            fail: () => toast.show('请长按文案手动复制')
        });
    },

    apply() {
        if (!data.isLoggedIn()) {
            toast.show('请先登录');
            wx.navigateTo({ url: '/pages/login/login' });
            return;
        }
        if (data.getRole() === 'recruiter') {
            toast.show('招聘者账号不能投递职位');
            return;
        }
        if (this.data.offline) {
            toast.show('该职位已下架，暂不可投递');
            return;
        }
        if (this.data.applied) {
            toast.show('你已经投递过该职位');
            return;
        }
        const job = this.data.job;
        const application = data.addApplication({
            jobId: job.id,
            jobTitle: job.title,
            company: job.company,
            companyId: job.companyId,
            ownerId: job.ownerId || '',
            salary: job.salary || '',
            appliedAt: this.today()
        });
        data.addSystemMessage('投递成功', '你已投递「' + job.title + '」，简历已随投递附上。企业查阅后会通过消息与你联系，进度可在「我的投递 - 查看进度」里查看。', undefined, {
            jobId: job.id,
            jobTitle: job.title,
            salary: job.salary
        });
        const chat = data.findOrCreateChat(job.companyId || job.company, job.company, job.company.charAt(0), {
            jobTitle: job.title,
            salary: job.salary
        });
        if (!chat) {
            // 企业关闭了「允许求职者主动沟通」，投递仍成功，只是不自动发起会话
            toast.show('投递成功，对方暂未开放主动沟通');
            this.refresh();
            return;
        }
        const greeting = typeof data.renderGreeting === 'function'
            ? data.renderGreeting(data.getGreeting(), job)
            : '您好，我已投递「' + job.title + '」，希望能有机会进一步沟通。';
        data.addChatMessage(chat.id, {
            from: 'me',
            content: greeting
        });
        data.addChatMessage(chat.id, {
            from: 'peer',
            content: '您好，简历已收到，我们会尽快查阅并通过消息回复您。'
        });
        this.setData({
            applied: true,
            applyText: '已投递',
            applyClass: 'disabled',
            showContinueChat: true,
            chatId: chat.id,
            applicationId: application ? application.id : '',
            showApplySuccess: true
        });
        toast.show('投递成功，已发送打招呼语');
    },

    // 投递成功后可直接进入会话，无需回到消息页找人
    continueChat() {
        if (!this.data.chatId) {
            toast.show('会话暂不可用，请稍后重试');
            return;
        }
        wx.navigateTo({ url: '/pages/chat/chat?id=' + this.data.chatId });
    },

    viewApplicationProgress() {
        if (!this.data.applicationId) {
            wx.navigateTo({ url: '/pages/applications/applications' });
            return;
        }
        wx.navigateTo({
            url: '/pages/progress/progress?id=' + this.data.applicationId,
            fail: () => wx.navigateTo({ url: '/pages/applications/applications' })
        });
    },

    closeApplySuccess() {
        this.setData({ showApplySuccess: false });
    },

    refreshFavorite() {
        const favorite = data.isFavorite(this.data.job.id);
        this.setData({
            favorite: favorite,
            favoriteText: favorite ? '已收藏' : '收藏',
            favoriteClass: favorite ? 'active' : ''
        });
    },

    toggleFavorite() {
        if (!data.isLoggedIn()) {
            toast.show('请先登录');
            wx.navigateTo({ url: '/pages/login/login' });
            return;
        }
        if (data.getRole() === 'recruiter') {
            toast.show('招聘者账号不能收藏职位');
            return;
        }
        const next = data.toggleFavorite(this.data.job.id);
        if (next === null) {
            toast.show('操作失败，请重试');
            return;
        }
        this.refreshFavorite();
        toast.show(next ? '已收藏该岗位' : '已取消收藏');
    },

    // 打开微信内置地图查看位置/导航（腾讯底图，合规）
    openMap() {
        if (!this.data.showMap) {
            toast.show('该职位未标注地图坐标');
            return;
        }
        wx.openLocation({
            latitude: this.data.mapLatitude,
            longitude: this.data.mapLongitude,
            name: this.data.job.locationName || this.data.job.company || this.data.job.title,
            address: this.data.job.location || '',
            scale: 16,
            fail() {
                toast.show('打开地图失败，请检查位置权限');
            }
        });
    },

    goCompany() {
        if (!this.data.company) return;
        wx.navigateTo({ url: '/pages/company/company?id=' + this.data.company.id });
    },

    reportJob() {
        const job = this.data.job;
        if (!job) return;
        const targetName = job.title + ' · ' + (job.company || '企业');
        wx.navigateTo({
            url: '/pages/feedback/feedback?type=report&targetType=job&targetId=' + encodeURIComponent(job.id)
                + '&targetName=' + encodeURIComponent(targetName)
        });
    },

    today() {
        const d = new Date();
        const month = d.getMonth() + 1 < 10 ? '0' + (d.getMonth() + 1) : String(d.getMonth() + 1);
        const day = d.getDate() < 10 ? '0' + d.getDate() : String(d.getDate());
        return d.getFullYear() + '-' + month + '-' + day;
    }
});
