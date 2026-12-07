// 验证：平台管理员演示账号 + 举报处置后台权限隔离
async function main() {
    const fs = require('fs');
    const store = {};
    const nav = [];

    global.wx = {
        getStorageSync: k => store[k] === undefined ? '' : store[k],
        setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
        removeStorageSync: k => { delete store[k]; },
        showToast: () => {},
        showModal: () => { throw new Error('不应使用 wx.showModal'); },
        navigateTo: o => { nav.push(o.url); if (o.success) o.success(); },
        redirectTo: o => { nav.push(o.url); if (o.success) o.success(); },
        reLaunch: o => { nav.push(o.url); if (o.success) o.success(); },
        navigateBack: () => {},
        setNavigationBarTitle: () => {},
        chooseMedia: () => {},
        getAccountInfoSync: () => ({ miniProgram: { appId: 'wx8e384c273c1469c6', envVersion: 'develop' } })
    };
    global.getApp = () => ({});
    global.getCurrentPages = () => [];
    let lastCfg = null;
    global.Page = cfg => { lastCfg = cfg; };

    function loadPage(rel) {
        delete require.cache[require.resolve(rel)];
        require(rel);
        const cfg = lastCfg;
        const page = Object.assign({}, cfg);
        page.data = JSON.parse(JSON.stringify(cfg.data || {}));
        page.setData = function (patch, cb) {
            Object.assign(page.data, patch);
            if (typeof cb === 'function') cb.call(page);
        };
        return page;
    }
    function assert(ok, msg) { if (!ok) throw new Error('ASSERT FAILED: ' + msg); }

    const d = require('../utils/data.js');
    d.ensureSeed();

    // 1) 管理员账号：身份锁定，普通页面视角不受影响
    assert(d.loginDemo('u_admin'), '管理员演示账号不存在或不可用');
    assert(d.getCurrentAccount().role === 'admin', '管理员账号 role 不是 admin');
    assert(d.getRole() === 'seeker', '管理员的普通页面视角应保持求职者，避免破坏现有功能');
    assert(d.isCurrentUserAdmin() === true, '管理员判定失败');
    d.loginDemo('u_seeker');
    assert(d.isCurrentUserAdmin() === false && d.getRole() === 'seeker', '求职者被误判为管理员');
    d.loginDemo('u_recruiter');
    assert(d.isCurrentUserAdmin() === false && d.getRole() === 'recruiter', '招聘者被误判为管理员');

    // 手机号登录也不能改写管理员身份
    d.loginByPhone('13700000001', 'recruiter');
    assert(d.getCurrentAccount().role === 'admin' && d.isCurrentUserAdmin(), '手机号登录改写了管理员身份');
    // 新注册用户不能自己获得管理员身份
    const fresh = d.loginByPhone('13600009999', 'recruiter');
    assert(fresh && fresh.role === 'recruiter' && !d.isCurrentUserAdmin(), '新注册用户竟获得管理员身份');
    console.log('ADMIN ACCOUNT OK: 管理员账号存在、身份锁定、普通视角不受影响、不可自行注册');

    // 2) 构造一条举报
    d.loginDemo('u_seeker');
    const fb = d.submitFeedback({
        type: 'report',
        category: 'fake_job',
        content: '该企业发布虚假职位信息，请求平台核实处理',
        targetType: 'job',
        targetId: 'j001',
        targetName: '测试职位'
    });
    assert(fb, '举报提交失败');

    // 3) 普通账号直接进后台：无权限，且所有处置动作被拦截
    const blocked = loadPage('../pages/report-admin/report-admin.js');
    blocked.onLoad();
    assert(blocked.data.noPermission === true, '普通账号进入后台应显示无权限');
    assert(blocked.data.items.length === 0, '普通账号不应读取到举报列表');
    blocked.setData({ detail: { id: fb.id }, showDetail: true, reply: '私自处理' });
    blocked.setStatus({ currentTarget: { dataset: { status: 'resolved' } } });
    assert(d.getAllFeedbacks().filter(i => i.id === fb.id)[0].status === 'pending', '普通账号竟能修改举报状态');
    blocked.offlineJob();
    blocked.banUser();
    assert(d.getJob('j001') && d.getJob('j001').status !== 'offline', '普通账号竟能下架职位');
    assert(!d.isAccountBanned('u_recruiter'), '普通账号竟能封禁账号');
    console.log('PERMISSION BLOCK OK: 普通账号无权限，状态/下架/封禁全部被拦截');

    // 4) 管理员进后台：能查看并处置
    d.loginDemo('u_admin');
    const admin = loadPage('../pages/report-admin/report-admin.js');
    admin.onLoad();
    assert(admin.data.noPermission === false, '管理员进入后台不应显示无权限');
    assert(admin.data.items.some(i => i.id === fb.id), '管理员看不到举报记录');
    admin.setData({ detail: { id: fb.id }, reply: '已核实，职位已处理' });
    admin.setStatus({ currentTarget: { dataset: { status: 'resolved' } } });
    const handled = d.getAllFeedbacks().filter(i => i.id === fb.id)[0];
    assert(handled.status === 'resolved' && handled.reply === '已核实，职位已处理', '管理员处置未生效');
    console.log('ADMIN DISPOSE OK: 管理员可查看举报并写入处理结果');

    // 5) 反馈页管理入口：仅管理员可见可点
    const adminFeedback = loadPage('../pages/feedback/feedback.js');
    adminFeedback.onLoad({});
    assert(adminFeedback.data.isAdmin === true, '管理员在反馈页应看到管理入口');
    const navBefore = nav.length;
    adminFeedback.goAdmin();
    assert(nav.length === navBefore + 1 && nav[nav.length - 1] === '/pages/report-admin/report-admin', '管理员点击入口未跳转后台');

    d.loginDemo('u_seeker');
    const seekerFeedback = loadPage('../pages/feedback/feedback.js');
    seekerFeedback.onLoad({});
    assert(seekerFeedback.data.isAdmin === false, '普通用户不应看到管理入口');
    const navBefore2 = nav.length;
    seekerFeedback.goAdmin();
    assert(nav.length === navBefore2, '普通用户竟能进入举报后台');
    const feedbackWxml = fs.readFileSync('pages/feedback/feedback.wxml', 'utf8');
    assert(/admin-entry[^>]*wx:if="\{\{isAdmin\}\}"/.test(feedbackWxml), '管理入口未做显示控制');
    console.log('ENTRY GUARD OK: 管理入口仅管理员可见，普通用户点击被拦截');

    // 6) 后台顶部退出登录按钮
    const adminJs = fs.readFileSync('pages/report-admin/report-admin.js', 'utf8');
    const adminWxml = fs.readFileSync('pages/report-admin/report-admin.wxml', 'utf8');
    assert(/logout\(\)\s*\{/.test(adminJs), '举报后台缺少退出登录方法');
    assert(/bindtap="logout"/.test(adminWxml), '举报后台缺少退出登录按钮');
    assert(/bindtap="goLogin"/.test(adminWxml), '无权限状态缺少切换账号入口');

    d.loginDemo('u_admin');
    const logoutPage = loadPage('../pages/report-admin/report-admin.js');
    logoutPage.onLoad();
    assert(d.isLoggedIn() === true, '退出前应处于登录态');
    const navBefore3 = nav.length;
    logoutPage.logout();
    assert(d.isLoggedIn() === false, '退出登录后登录态未清除');
    assert(nav.length === navBefore3 + 1 && nav[nav.length - 1] === '/pages/login/login', '退出登录未回到登录页');
    console.log('LOGOUT OK: 后台有退出按钮，点击后清除登录态并回到登录页');

    // 7) 管理员一键登录直达举报后台（afterLogin 有 300ms 延时）
    const loginPage = loadPage('../pages/login/login.js');
    loginPage.onLoad({});
    loginPage.demoLogin({ currentTarget: { dataset: { id: 'u_admin' } } });
    await new Promise(resolve => setTimeout(resolve, 450));
    assert(nav.some(u => u === '/pages/report-admin/report-admin'), '管理员登录后未直达举报后台');
    assert(d.isCurrentUserAdmin(), '管理员登录后身份丢失');
    console.log('ADMIN LOGIN OK: 管理员一键登录后直接进入举报处置后台');

    console.log('REPORT ADMIN AUTH OK');
}

main().then(() => console.log('PASS')).catch(e => {
    console.error(e.message || e);
    process.exit(1);
});
