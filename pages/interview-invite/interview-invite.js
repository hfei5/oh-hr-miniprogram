const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');

function pad(value) {
    return value < 10 ? '0' + value : String(value);
}

function dateString(offset) {
    const d = new Date();
    d.setDate(d.getDate() + (offset || 0));
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

function shortDate(text) {
    const value = String(text || '');
    return value.length >= 10 ? value.slice(5) : value;
}

function makeModes(active) {
    const all = data.INTERVIEW_MODES;
    const list = [];
    for (let i = 0; i < all.length; i += 1) {
        list.push({
            key: all[i],
            text: all[i],
            className: all[i] === active ? 'mode-chip active' : 'mode-chip'
        });
    }
    return list;
}

Page({
    data: {
        appId: '',
        valid: false,
        loggedIn: false,
        errorText: '',
        jobTitle: '',
        company: '',
        salary: '',
        appliedText: '',
        candidateName: '求职者',
        candidateIntent: '',
        candidateContact: '',
        candidateSkills: '',
        showCandidateSkills: false,
        resumePercentText: '',
        startDate: '',
        date: '',
        dateText: '选择面试日期',
        time: '',
        timeText: '选择面试时间',
        modeOptions: [],
        mode: '线上视频',
        place: '',
        locationName: '',
        latitude: 0,
        longitude: 0,
        hasLocation: false,
        contact: '',
        note: '',
        showPreview: false,
        previewText: '',
        previewToggleText: '查看邀请预览'
    },

    onLoad(options) {
        this.setData({
            appId: options && options.appId ? options.appId : '',
            startDate: dateString(0),
            date: dateString(1),
            time: '10:00',
            modeOptions: makeModes('线上视频')
        });
        this.load();
    },

    load() {
        if (!data.isLoggedIn()) {
            this.setData({ valid: false, loggedIn: false, errorText: '请先登录招聘者账号' });
            return;
        }
        if (data.getRole() !== 'recruiter') {
            this.setData({ valid: false, loggedIn: true, errorText: '只有招聘者可以发起面试邀请' });
            return;
        }
        const app = data.getApplication(this.data.appId);
        if (!app) {
            this.setData({ valid: false, loggedIn: true, errorText: '找不到这条投递记录' });
            return;
        }
        // 归属判断：投递记录自带发布者 ownerId（最可靠），同时兼容按职位判断；
        // 两者任一匹配当前招聘者即允许，避免非演示账号在种子岗位上被误拦。
        const uid = data.getCurrentUserId();
        const job = app.jobId ? data.getJob(app.jobId) : null;
        const byApplication = !!app.ownerId && app.ownerId === uid;
        const byJob = !!job && data.isJobOwnedBy(job, uid);
        const noOwnerInfo = !app.ownerId && !job;
        if (!(byApplication || byJob || noOwnerInfo)) {
            this.setData({ valid: false, loggedIn: true, errorText: '只能邀请投递到你职位的候选人' });
            return;
        }
        if (app.status === 'rejected') {
            this.setData({ valid: false, loggedIn: true, errorText: '该投递已标记为不合适，无法邀请面试' });
            return;
        }
        const resume = data.getApplicationResume(this.data.appId);
        const name = resume && resume.name ? resume.name : (app.applicantName || '求职者');
        const skillsText = resume && resume.skills.length > 0 ? resume.skills.join(' · ') : '';
        const account = data.getCurrentAccount();
        this.setData({
            valid: true,
            loggedIn: true,
            errorText: '',
            jobTitle: app.jobTitle || '职位',
            company: app.company || '企业',
            salary: app.salary || '',
            appliedText: '投递于 ' + (app.appliedAt || '—'),
            candidateName: name,
            candidateIntent: resume ? resume.intent : '未填写求职意向',
            candidateContact: resume ? resume.contactText : '',
            candidateSkills: skillsText,
            showCandidateSkills: skillsText !== '',
            resumePercentText: resume ? ('简历完整度 ' + resume.percent + '%') : '',
            contact: account ? account.nickname : ''
        });
        this.setData({ previewText: this.buildPreview() });
    },

    buildPreview() {
        const lines = [
            '【面试邀请】' + this.data.jobTitle,
            this.data.company + ' · ' + this.data.salary,
            '时间：' + shortDate(this.data.date) + ' ' + this.data.time,
            '形式：' + this.data.mode
        ];
        if (this.data.place) lines.push('地点/链接：' + this.data.place + (this.data.hasLocation ? '（已标注地图，可一键导航）' : ''));
        if (this.data.contact) lines.push('联系人：' + this.data.contact);
        if (this.data.note) lines.push('备注：' + this.data.note);
        lines.push('请到「我的 - 面试日程」确认是否参加');
        return lines.join('\n');
    },

    refreshPreview() {
        this.setData({ previewText: this.buildPreview() });
    },

    onDateChange(event) {
        this.setData({ date: event.detail.value }, this.refreshPreview);
    },

    onTimeChange(event) {
        this.setData({ time: event.detail.value }, this.refreshPreview);
    },

    chooseMode(event) {
        const mode = event.currentTarget.dataset.key;
        this.setData({ mode: mode, modeOptions: makeModes(mode) }, this.refreshPreview);
    },

    onPlaceInput(event) {
        this.setData({ place: event.detail.value }, this.refreshPreview);
    },

    // 地图选点（腾讯底图，合规）；选好后地址自动填入，候选人可在面试日程里一键导航到达
    chooseLocation() {
        if (typeof wx.chooseLocation !== 'function') {
            toast.show('请在地址栏手动填写');
            return;
        }
        const self = this;
        wx.chooseLocation({
            success(res) {
                const address = res.address || res.name || '';
                const name = res.name || res.address || '';
                self.setData({
                    place: address,
                    locationName: name,
                    latitude: res.latitude,
                    longitude: res.longitude,
                    hasLocation: true
                }, self.refreshPreview);
                toast.show('已选：' + name);
            },
            fail() {
                toast.show('可手动填写地址，或开启位置权限后重试');
            }
        });
    },

    clearLocation() {
        this.setData({
            place: '', locationName: '', latitude: 0, longitude: 0, hasLocation: false
        }, this.refreshPreview);
    },

    onContactInput(event) {
        this.setData({ contact: event.detail.value }, this.refreshPreview);
    },

    onNoteInput(event) {
        this.setData({ note: event.detail.value }, this.refreshPreview);
    },

    togglePreview() {
        const next = !this.data.showPreview;
        this.setData({ showPreview: next, previewToggleText: next ? '收起邀请预览' : '查看邀请预览' });
    },

    submit() {
        if (!this.data.valid) {
            toast.show(this.data.errorText || '无法发起邀请');
            return;
        }
        if (!this.data.date || !this.data.time) {
            toast.show('请选择面试日期和时间');
            return;
        }
        const result = data.createInterview(this.data.appId, {
            date: this.data.date,
            time: this.data.time,
            mode: this.data.mode,
            place: this.data.place,
            locationName: this.data.locationName,
            latitude: this.data.latitude,
            longitude: this.data.longitude,
            contact: this.data.contact,
            note: this.data.note
        });
        if (!result.ok) {
            toast.show(result.message);
            return;
        }
        toast.show('面试邀请已发送');
        setTimeout(function () {
            wx.redirectTo({ url: '/pages/interviews/interviews?id=' + result.interview.id });
        }, 600);
    },

    goProgress() {
        wx.navigateTo({ url: '/pages/progress/progress?id=' + this.data.appId });
    },

    goBack() {
        wx.navigateBack();
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login' });
    }
});
