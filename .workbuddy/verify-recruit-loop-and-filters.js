// 闭环验证：校招/社招入口锁定 + 招聘者发布 -> 投递 -> 聊天发简历 -> 看简历 -> 邀请面试 -> 确认
async function main() {
    const path = require('path');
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
    function tap(page, name, dataset) {
        page[name]({ currentTarget: { dataset: dataset || {} } });
    }

    const d = require('../utils/data.js');
    d.ensureSeed();

    // ---- 1) 数据层：校招/社招筛选互不串岗 ----
    const campusJobs = d.filterJobs({ type: 'campus' });
    const socialJobs = d.filterJobs({ type: 'social' });
    assert(campusJobs.length > 0 && socialJobs.length > 0, '种子岗位应同时包含校招与社招');
    assert(campusJobs.every(j => j.type === 'campus'), '校招筛选混入了社招岗位');
    assert(socialJobs.every(j => j.type === 'social'), '社招筛选混入了校招岗位');
    console.log('FILTER OK: 校招/社招数据层筛选互不串岗');

    // ---- 2) 首页入口：type=campus/social 进入后锁定，不能互相切换 ----
    const beforeSavedType = d.getJobFilter().type || 'all';
    const campusPage = loadPage('../pages/jobs/jobs.js');
    campusPage.onLoad({ type: 'campus' });
    assert(campusPage.data.typeLocked === true && campusPage.data.type === 'campus', '校招入口未锁定类型');
    assert(campusPage.data.types.length === 1 && campusPage.data.types[0].key === 'campus', '校招页仍显示社招切换按钮');
    assert(campusPage.data.jobs.length > 0 && campusPage.data.jobs.every(j => j.type === 'campus'), '校招页岗位不纯');
    tap(campusPage, 'setType', { key: 'social' });
    assert(campusPage.data.type === 'campus', '校招页竟能切到社招');
    tap(campusPage, 'setSkill', { key: 'all' });
    assert(d.getJobFilter().type === beforeSavedType, '锁定模式污染了普通找职位的默认筛选');

    const socialPage = loadPage('../pages/jobs/jobs.js');
    socialPage.onLoad({ type: 'social' });
    assert(socialPage.data.typeLocked === true && socialPage.data.type === 'social', '社招入口未锁定类型');
    assert(socialPage.data.types.length === 1 && socialPage.data.types[0].key === 'social', '社招页仍显示校招切换按钮');
    assert(socialPage.data.jobs.length > 0 && socialPage.data.jobs.every(j => j.type === 'social'), '社招页岗位不纯');
    tap(socialPage, 'setType', { key: 'campus' });
    assert(socialPage.data.type === 'social', '社招页竟能切到校招');
    console.log('ENTRY LOCK OK: 校招只看校招，社招只看社招，且切换被拦截');

    // ---- 3) 招聘者发布岗位：发布页可选择校招/社招 ----
    d.loginDemo('u_recruiter');
    const post = loadPage('../pages/post-job/post-job.js');
    post.onLoad();
    assert(post.data.form.type === 'social', '发布页默认招聘类型不是社会招聘');
    tap(post, 'openOptionSheet', { field: 'type' });
    const typeValues = post.data.sheetOptions.map(o => o.value).join(',');
    assert(typeValues === 'social,campus', '发布页缺少社会招聘/校园招聘选项');
    tap(post, 'chooseOption', { value: 'campus' });
    assert(post.data.form.type === 'campus', '发布页未写入校园招聘类型');
    post.setData({
        form: Object.assign({}, post.data.form, {
            title: '闭环测试校招岗位',
            company: '闭环测试科技',
            salary: '10-15K',
            city: '深圳',
            desc: '负责 OpenHarmony 应用开发，参与校园招聘面试',
            skill: '应用开发'
        })
    });
    await post.handleSubmit();
    const published = d.getVisibleJobs().filter(j => j.title === '闭环测试校招岗位')[0];
    assert(published && published.type === 'campus', '发布岗位未保存为校园招聘类型');
    assert(d.filterJobs({ type: 'campus' }).some(j => j.id === published.id), '新发布校招岗位未进入校招列表');
    assert(!d.filterJobs({ type: 'social' }).some(j => j.id === published.id), '新发布校招岗位误入社招列表');
    console.log('PUBLISH OK: 招聘者发布校招岗位，只进入校招列表');

    // ---- 4) 求职者投递 + 聊天发简历 ----
    d.loginDemo('u_seeker');
    const application = d.addApplication({
        jobId: published.id,
        jobTitle: published.title,
        company: published.company,
        companyId: published.companyId || '',
        ownerId: 'u_recruiter',
        salary: published.salary
    });
    assert(application && d.getMyApplications().some(a => a.id === application.id), '求职者投递记录未生成');

    const chat = d.findOrCreateChat('u_recruiter', published.company, '企', {
        jobTitle: published.title,
        salary: published.salary
    });
    assert(chat, '求职者无法发起聊天');
    assert(d.addChatMessage(chat.id, { from: 'me', content: '你好，我对这个校招岗位很感兴趣' }), '聊天消息发送失败');
    const shared = d.shareResumeInChat(chat.id);
    assert(shared.ok && shared.messageId, '聊天中发送简历失败');
    console.log('APPLY + CHAT OK: 投递成功，聊天中可发送简历卡片');

    // ---- 5) 招聘者查看投递与简历，并发出面试邀请 ----
    d.loginDemo('u_recruiter');
    assert(d.getReceivedApplications().some(a => a.id === application.id), '招聘者未收到投递');
    const resumeView = d.getApplicationResume(application.id);
    assert(resumeView && resumeView.name, '招聘者无法查看投递简历');
    // 演示环境里对方可能已有同一候选人的会话，按 peerId 找，不依赖会话 id
    const recruiterChat = d.getChats().filter(c => c.peerId === 'u_seeker' && c.messages.some(m => m.resumeCard === true))[0];
    assert(recruiterChat, '切换招聘者后看不到求职者发来的会话');
    const card = recruiterChat.messages.filter(m => m.resumeCard === true)[0];
    assert(card, '招聘者会话中缺少简历卡片');
    const chatResume = d.getChatResumeView(recruiterChat.id, card.id);
    assert(chatResume && chatResume.name, '招聘者点简历卡片无法查看完整简历');

    const invited = d.createInterview(application.id, {
        date: '2026-12-05',
        time: '09:30',
        mode: '现场面试',
        place: '闭环测试面试室',
        contact: 'HR 李女士',
        note: '请携带作品集'
    });
    assert(invited.ok && invited.interview, '招聘者邀请面试失败：' + (invited.message || ''));
    const sent = d.getSentInterviews().filter(i => i.id === invited.interview.id)[0];
    assert(sent && sent.place === '闭环测试面试室', '面试地点未保存');
    console.log('RECRUITER OK: 收到投递、查看简历、发出含时间地点的面试邀请');

    // ---- 6) 求职者收到面试，确认参加 ----
    d.loginDemo('u_seeker');
    const mine = d.getMyInterviews().filter(i => i.id === invited.interview.id)[0];
    assert(mine, '求职者未收到面试邀请');
    assert(mine.date === '2026-12-05' && mine.time === '09:30' && mine.place === '闭环测试面试室', '面试时间地点未同步到求职者');
    assert(d.respondInterview(invited.interview.id, 'accepted') === true, '求职者确认面试失败');
    assert(d.getInterview(invited.interview.id).status === 'accepted', '面试状态未更新为已确认');
    console.log('SEEKER OK: 求职者收到面试邀请并确认参加');

    // ---- 7) 我的页：重复的技能方向入口删除，我的面试显示数量/时间地点且可跳转 ----
    const profile = loadPage('../pages/profile/profile.js');
    profile.onShow();
    const menus = profile.data.menuGroups.reduce((all, g) => all.concat(g.items), []);
    assert(menus.filter(i => i.text === '我的技能方向').length === 0, '我的页列表仍有重复的我的技能方向入口');
    assert(profile.data.showSkillStrip === true, '我的技能方向绿色卡片应保留');
    let groupIndex = -1;
    let itemIndex = -1;
    for (let g = 0; g < profile.data.menuGroups.length; g += 1) {
        for (let i = 0; i < profile.data.menuGroups[g].items.length; i += 1) {
            if (profile.data.menuGroups[g].items[i].key === 'interviews') {
                groupIndex = g;
                itemIndex = i;
            }
        }
    }
    const interviewMenu = profile.data.menuGroups[groupIndex].items[itemIndex];
    assert(interviewMenu && interviewMenu.path === '/pages/interviews/interviews', '我的面试未接入面试日程页');
    assert(/我的面试（\d+）/.test(interviewMenu.text), '我的面试未显示数量：' + interviewMenu.text);
    assert(interviewMenu.desc.indexOf('12-05') >= 0 && interviewMenu.desc.indexOf('闭环测试面试室') >= 0,
        '我的面试未显示最近一场时间地点：' + interviewMenu.desc);
    profile.handleMenuTap({ currentTarget: { dataset: { group: groupIndex, index: itemIndex } } });
    assert(nav.some(url => url.indexOf('/pages/interviews/interviews') >= 0), '我的面试点击未跳到面试日程');
    console.log('PROFILE OK: 删除重复技能入口，我的面试显示数量/时间地点并可跳转');

    // ---- 8) 面试地点地图导航：邀请带坐标 -> 面试日程显示导航 -> openLocation ----
    d.loginDemo('u_recruiter');
    const mapInvited = d.createInterview(application.id, {
        date: '2026-12-20',
        time: '14:00',
        mode: '现场面试',
        place: '深圳市南山区科技园',
        locationName: '腾讯滨海大厦',
        latitude: 22.5405,
        longitude: 113.9454
    });
    // 已有待确认邀请时会被拦截，属于正常业务规则；这里用已完成邀请不受影响
    if (!mapInvited.ok && /待确认/.test(mapInvited.message || '')) {
        d.respondInterview(invited.interview.id, 'declined');
        const retried = d.createInterview(application.id, {
            date: '2026-12-20', time: '14:00', mode: '现场面试',
            place: '深圳市南山区科技园', locationName: '腾讯滨海大厦',
            latitude: 22.5405, longitude: 113.9454
        });
        assert(retried.ok, '带坐标的面试邀请失败：' + (retried.message || ''));
        mapInvited.interview = retried.interview;
    }
    assert(mapInvited.ok && mapInvited.interview, '带坐标的面试邀请失败');
    const withMap = d.getInterview(mapInvited.interview.id);
    assert(withMap.latitude === 22.5405 && withMap.longitude === 113.9454, '面试坐标未保存');

    d.loginDemo('u_seeker');
    let openedLocation = null;
    const originalOpenLocation = global.wx.openLocation;
    global.wx.openLocation = o => { openedLocation = o; };
    const interviewPage = loadPage('../pages/interviews/interviews.js');
    interviewPage.onShow();
    const mapItem = interviewPage.data.items.filter(i => i.id === withMap.id)[0];
    assert(mapItem && mapItem.showNavigate === true, '带坐标面试未显示导航入口');
    interviewPage.openMap({ currentTarget: { dataset: { id: withMap.id } } });
    assert(openedLocation && openedLocation.latitude === 22.5405 && openedLocation.longitude === 113.9454,
        '点击导航未打开正确坐标地图');
    global.wx.openLocation = originalOpenLocation;
    console.log('NAV OK: 面试邀请携带坐标，日程页显示导航并打开微信地图');

    console.log('\nALL RECRUIT LOOP CHECKS PASSED');
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
