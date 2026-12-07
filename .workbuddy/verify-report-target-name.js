// 验证：举报「对象信息」URL 编码不再乱码（表单、历史记录、管理后台）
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
    d.loginDemo('u_seeker');

    // 1) 解码工具：正常编码、畸形片段、普通带 % 文本
    const encoded = encodeURIComponent('重庆渝和软件有限公司 · 招聘虚假岗位');
    assert(d.decodeReportText(encoded) === '重庆渝和软件有限公司 · 招聘虚假岗位', '正常 URL 编码未正确解码');
    assert(d.decodeReportText(encodeURIComponent(encodeURIComponent('鸿小明'))) === '鸿小明', '双重编码未解码');
    assert(d.decodeReportText('100%好评') === '100%好评', '普通带百分号文本被误改');
    let malformed = 'decode-fallback';
    try { malformed = d.decodeReportText('%E6%E6%B6%A6%E5%92%8C%E8%BD%AF%E4%BB%B6'); }
    catch (e) { throw new Error('畸形编码导致异常: ' + e.message); }
    assert(malformed.indexOf('和软') >= 0 || malformed.indexOf('渝') >= 0, '畸形编码未做容错解码');
    console.log('DECODE OK: 正常/双重编码已解码，畸形编码不抛异常');

    // 2) 举报页 onLoad 直接接收编码参数，展示前必须先解码
    const form = loadPage('../pages/feedback/feedback.js');
    form.onLoad({
        type: 'report',
        targetType: 'company',
        targetId: 'c001',
        targetName: encodeURIComponent('重庆渝和软件有限公司')
    });
    assert(form.data.targetName === '重庆渝和软件有限公司', '举报页对象名仍显示 URL 编码: ' + form.data.targetName);
    assert(form.data.showTarget === true, '对象信息卡片未显示');
    assert(form.data.currentType === 'report', '未进入举报表单');
    console.log('FORM OK: 举报页对象信息显示为中文');

    // 3) 提交时落库的是解码后的中文
    form.setData({ content: '该企业发布虚假职位信息，请求平台核实处理', categoryIndex: 1 });
    form.refreshCategories();
    const cat = form.data.categoryOptions[1] || form.data.categoryOptions[0];
    form.setData({ categoryIndex: form.data.categoryOptions.indexOf(cat) });
    await form.submit();
    const mine = d.getFeedbacks();
    assert(mine.length > 0 && mine[0].targetName === '重庆渝和软件有限公司', '落库对象名不是中文: ' + (mine[0] && mine[0].targetName));
    console.log('SUBMIT OK: 举报记录落库对象名为中文');

    // 4) 历史上已存成乱码的记录，读取与后台展示时自动修复
    const legacy = {
        id: 'fb_legacy_001', type: 'report', category: 'fake_job', categoryText: '虚假 / 违规职位',
        content: '历史测试举报内容足够长', images: [], status: 'pending', createdAt: '2026-12-01 10:00',
        userId: 'u_seeker', userPhone: '13800000001', role: 'seeker', reply: '',
        targetType: 'job', targetId: 'j001', targetName: encodeURIComponent('历史乱码测试职位')
    };
    const key = Object.keys(store).filter(k => /feedback/i.test(k) && /u_seeker/i.test(k))[0];
    assert(key, '未找到提交人反馈 storage key');
    const raw = JSON.parse(JSON.stringify(store[key]));
    raw.unshift(legacy);
    store[key] = raw;
    // 平台索引也写入一条历史乱码
    const allKey = Object.keys(store).filter(k => /feedback/i.test(k) && /all/i.test(k))[0];
    assert(allKey, '未找到平台反馈索引 key');
    const allRaw = JSON.parse(JSON.stringify(store[allKey]));
    allRaw.unshift(legacy);
    store[allKey] = allRaw;

    const list = d.getFeedbacks();
    const fixedMine = list.filter(i => i.id === legacy.id)[0];
    assert(fixedMine && fixedMine.targetName === '历史乱码测试职位', '个人历史记录对象名仍是乱码');
    const adminList = d.getAllFeedbacks();
    const fixedAll = adminList.filter(i => i.id === legacy.id)[0];
    assert(fixedAll && fixedAll.targetName === '历史乱码测试职位', '管理后台历史记录对象名仍是乱码');
    // 不污染原始数据：storage 中仍保留原值，读取层统一修复
    assert(JSON.parse(JSON.stringify(store[key])).filter(i => i.id === legacy.id)[0].targetName === legacy.targetName, '读取时不应改写 storage 原始数据');
    console.log('HISTORY OK: 个人记录与管理后台的历史乱码均自动修复');

    // 5) 管理后台页面读取同样拿到中文
    d.loginDemo('u_admin');
    const adminPage = loadPage('../pages/report-admin/report-admin.js');
    adminPage.onLoad();
    const adminItem = adminPage.data.items.filter(i => i.id === legacy.id)[0];
    assert(adminItem && adminItem.targetText && adminItem.targetText.indexOf('%') < 0, '管理后台页面仍展示乱码对象名');

    // 6) WXML 绑定与解码调用静态检查
    const fbJs = fs.readFileSync('pages/feedback/feedback.js', 'utf8');
    const fbWxml = fs.readFileSync('pages/feedback/feedback.wxml', 'utf8');
    assert(/decodeReportText\(opt\.targetName\)/.test(fbJs), '举报页未解码 targetName');
    assert(/class="target-name">\{\{targetName\}\}/.test(fbWxml), '对象信息未绑定 targetName');
    console.log('STATIC OK: 解码调用与 WXML 绑定存在');

    console.log('REPORT TARGET NAME OK');
}

main().catch(e => { console.error(e.message || e); process.exit(1); });
