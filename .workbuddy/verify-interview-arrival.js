// 验证：求职者面试日程「确认到达面试地点」真实写入状态，招聘者只读可见并收到通知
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
        openLocation: () => {},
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

    // 1) 静态接入：页面绑定、方法、样式、数据导出齐全
    const wxml = fs.readFileSync('pages/interviews/interviews.wxml', 'utf8');
    const wxss = fs.readFileSync('pages/interviews/interviews.wxss', 'utf8');
    const js = fs.readFileSync('pages/interviews/interviews.js', 'utf8');
    const dataJs = fs.readFileSync('utils/data.js', 'utf8');
    assert(/catchtap="confirmArrival"/.test(wxml), '面试日程未绑定确认到达事件');
    assert(/confirmArrival\(event\)/.test(js), '面试日程缺少 confirmArrival 方法');
    assert(/confirmInterviewArrival:\s*confirmInterviewArrival/.test(dataJs), 'data.js 未导出确认到达方法');
    assert(/\.arrival-row/.test(wxss) && /\.detail-arrival/.test(wxss), '确认到达样式缺失');
    console.log('STATIC OK: 确认到达的页面绑定、方法、样式与数据导出齐全');

    // 2) 构造一场已接受的线下面试
    const job = d.getVisibleJobs()[0];
    assert(job, '需要至少一个可见岗位');
    d.loginDemo('u_seeker');
    const app = d.addApplication({
        jobId: job.id,
        jobTitle: job.title,
        company: job.company,
        companyId: job.companyId || '',
        ownerId: 'u_recruiter',
        salary: job.salary
    });
    assert(app, '求职者投递失败');
    d.loginDemo('u_recruiter');
    const invited = d.createInterview(app.id, {
        date: '2026-12-25',
        time: '15:00',
        mode: '现场面试',
        place: '验证用面试室',
        locationName: '验证用面试室',
        latitude: 22.54,
        longitude: 114.06,
        contact: 'HR',
        note: ''
    });
    assert(invited.ok && invited.interview, '邀请面试失败：' + (invited.message || ''));
    d.loginDemo('u_seeker');
    assert(d.respondInterview(invited.interview.id, 'accepted') === true, '求职者接受面试失败');

    // 3) 求职者端：按钮可见，点击后真实写入，重复点击被拦截
    const seekerPage = loadPage('../pages/interviews/interviews.js');
    seekerPage.onLoad({ id: invited.interview.id });
    seekerPage.onShow();
    let card = seekerPage.data.items.filter(i => i.id === invited.interview.id)[0];
    assert(card && card.showConfirmArrival === true, '求职者已接受的面试未显示确认到达按钮');
    assert(card.arrivalConfirmed === false, '初始不应显示已到达');
    seekerPage.confirmArrival({ currentTarget: { dataset: { id: invited.interview.id } } });
    const record = d.getInterview(invited.interview.id);
    assert(record.arrivalConfirmed === true && record.arrivedAt, '确认到达未写入面试记录');
    assert(d.confirmInterviewArrival(invited.interview.id) === false, '重复确认到达未被拦截');
    console.log('SEEKER OK: 确认到达按钮可见，点击后写入到达时间且不能重复确认');

    // 4) 刷新后求职者显示已到达，不再显示按钮
    seekerPage.onShow();
    card = seekerPage.data.items.filter(i => i.id === invited.interview.id)[0];
    assert(card.arrivalConfirmed === true && /你已确认到达/.test(card.arrivalLabel), '刷新后求职者未显示已到达状态');
    assert(card.showConfirmArrival === false, '已到达仍显示确认按钮');

    // 5) 招聘者端：只读看到候选人已到达，不出现确认按钮，且收到通知
    d.loginDemo('u_recruiter');
    const recruiterPage = loadPage('../pages/interviews/interviews.js');
    recruiterPage.onLoad({});
    recruiterPage.onShow();
    const sent = recruiterPage.data.items.filter(i => i.id === invited.interview.id)[0];
    assert(sent && sent.arrivalConfirmed === true, '招聘者看不到候选人到达状态');
    assert(sent.showConfirmArrival === false, '招聘者不应出现确认到达按钮');
    assert(/候选人已到达/.test(sent.arrivalLabel), '招聘者到达文案错误：' + sent.arrivalLabel);
    const messages = d.getMessages();
    assert(messages.some(m => /已确认到达/.test(m.content || '')), '招聘者未收到到达通知消息');
    console.log('RECRUITER OK: 招聘者只读看到候选人已到达，并收到通知');

    console.log('INTERVIEW ARRIVAL OK');
}

main().then(() => console.log('PASS')).catch(e => {
    console.error(e.message || e);
    process.exit(1);
});
