const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');

const DEMO_USERS = [
    { id: 'u_seeker', name: '鸿小明', first: '鸿', role: '求职者', desc: '浏览岗位、投递简历、查看进展', color: '#0b6b68' },
    { id: 'u_recruiter', name: '深开鸿 HR', first: '深', role: '招聘者', desc: '发布职位、处理投递、沟通候选人', color: '#157a9c' },
    { id: 'u_admin', name: '平台管理员', first: '管', role: '管理员', desc: '查看并处置举报、客服反馈', color: '#a9662e' }
];

function roleLabel(role) {
    if (role === 'recruiter') return '招聘者';
    if (role === 'admin') return '平台管理员';
    return '求职者';
}

Page({
    data: {
        mode: 'phone',
        role: 'seeker',
        phone: '',
        code: '',
        sending: false,
        countdown: 0,
        demos: DEMO_USERS,
        redirect: '',
        account: null,
        seekerRoleClass: 'active',
        recruiterRoleClass: '',
        phoneTabClass: 'active',
        demoTabClass: '',
        codeBtnClass: '',
        codeBtnText: '获取验证码'
    },

    // 预计算所有派生样式与文案，WXML 只绑定变量（不放三元表达式）
    refreshDerived() {
        const d = this.data;
        const countdown = d.countdown;
        this.setData({
            seekerRoleClass: d.role === 'seeker' ? 'active' : '',
            recruiterRoleClass: d.role === 'recruiter' ? 'active' : '',
            phoneTabClass: d.mode === 'phone' ? 'active' : '',
            demoTabClass: d.mode === 'demo' ? 'active' : '',
            codeBtnClass: countdown > 0 ? 'disabled' : '',
            codeBtnText: countdown > 0 ? (countdown + 's 后重发') : (d.sending ? '发送中' : '获取验证码')
        });
    },

    onLoad(options) {
        const redirect = options && options.redirect ? decodeURIComponent(options.redirect) : '';
        this.setData({ redirect: redirect, account: data.getCurrentAccount() });
        this.refreshDerived();
        if (this.data.countdown > 0) this.startTimer();
    },

    onUnload() {
        if (this.timer) clearInterval(this.timer);
    },

    goAgreement(event) {
        const mode = event.currentTarget.dataset.mode || 'user';
        wx.navigateTo({ url: '/pages/agreement/agreement?mode=' + mode });
    },

    goLocalManager() {
        wx.navigateTo({ url: '/pages/local-data-manager/local-data-manager' });
    },

    setMode(event) {
        this.setData({ mode: event.currentTarget.dataset.mode }, this.refreshDerived);
    },

    setRole(event) {
        this.setData({ role: event.currentTarget.dataset.role }, this.refreshDerived);
    },

    onPhoneInput(event) {
        this.setData({ phone: event.detail.value });
    },

    onCodeInput(event) {
        this.setData({ code: event.detail.value });
    },

    sendCode() {
        const phone = this.data.phone.trim();
        if (!/^1\d{10}$/.test(phone)) {
            toast.show('请输入 11 位手机号');
            return;
        }
        if (this.data.countdown > 0) return;
        this.setData({ sending: true }, this.refreshDerived);
        toast.show('验证码：123456');
        this.setData({ sending: false, countdown: 60 }, this.refreshDerived);
        this.startTimer();
    },

    startTimer() {
        if (this.timer) clearInterval(this.timer);
        this.timer = setInterval(() => {
            const next = this.data.countdown - 1;
            if (next <= 0) {
                clearInterval(this.timer);
                this.setData({ countdown: 0 }, this.refreshDerived);
            } else {
                this.setData({ countdown: next }, this.refreshDerived);
            }
        }, 1000);
    },

    submitPhone() {
        const phone = this.data.phone.trim();
        const code = this.data.code.trim();
        if (!/^1\d{10}$/.test(phone)) {
            toast.show('请输入正确手机号');
            return;
        }
        if (!/^\d{6}$/.test(code)) {
            toast.show('请输入 6 位验证码');
            return;
        }
        const account = data.loginByPhone(phone, this.data.role);
        if (!account) {
            toast.show('登录失败，请重试');
            return;
        }
        this.afterLogin(account, this.roleNotice(account));
    },

    // 已注册账号沿用原身份，登录页选的身份会被忽略，这里给用户一个明确反馈
    roleNotice(account) {
        if (!account || account.role === this.data.role) return '';
        return '该账号已注册为' + roleLabel(account.role) + '，身份不可更改';
    },

    wechatLogin() {
        // 先尝试云端真实微信登录；预览环境无 AppID 时自动降级为本地演示账号
        data.cloudSignInWithWechat().then((result) => {
            const cloudOk = !!(result && result.data && result.data.session);
            const account = data.loginByWechat(this.data.role);
            if (!account) {
                toast.show('登录失败，请重试');
                return;
            }
            if (cloudOk) {
                // 云端登录后立即同步私有数据
                data.syncFromCloud().catch(() => {});
            }
            this.afterLogin(account, this.roleNotice(account));
        }).catch(() => {
            const account = data.loginByWechat(this.data.role);
            if (account) this.afterLogin(account, this.roleNotice(account));
        });
    },

    demoLogin(event) {
        const id = event.currentTarget.dataset.id;
        const account = data.loginDemo(id);
        if (!account) {
            toast.show('演示账号不可用');
            return;
        }
        this.afterLogin(account);
    },

    afterLogin(account, notice) {
        const isAdmin = data.isCurrentUserAdmin();
        const roleText = isAdmin ? '平台管理员' : (data.getRole() === 'recruiter' ? '招聘者' : '求职者');
        const message = notice || ('欢迎，' + roleText + ' ' + account.nickname);
        const redirect = this.data.redirect;
        setTimeout(() => {
            const showMessage = () => {
                // 跳转完成后再提示：toast 挂在当前页面上，跳转前弹会随页面销毁而丢失
                setTimeout(() => toast.show(message), 100);
            };
            // 管理账号专用：登录后直接进入举报处置后台，不必绕经首页/反馈页
            if (isAdmin) {
                wx.reLaunch({ url: '/pages/report-admin/report-admin', success: showMessage });
                return;
            }
            if (redirect) {
                wx.redirectTo({
                    url: redirect,
                    success: showMessage,
                    fail: () => wx.reLaunch({ url: '/pages/index/index', success: showMessage })
                });
            } else {
                wx.reLaunch({ url: '/pages/index/index', success: showMessage });
            }
        }, 300);
    }
});
