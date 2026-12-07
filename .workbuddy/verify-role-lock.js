// 验证：账号身份锁定 + 消息页「全部已读」按标签作用域
const store = {};
global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: () => {},
    setNavigationBarTitle: () => {},
    getAccountInfoSync: () => ({ miniProgram: { appId: 'wx8e384c273c1469c6', envVersion: 'develop' } })
};

const d = require('../utils/data.js');
d.ensureSeed();

// 1) 首次注册按所选身份确定
let a = d.loginByPhone('13600000001', 'recruiter');
if (!a || a.role !== 'recruiter' || d.getRole() !== 'recruiter') throw new Error('首次注册招聘者失败');

// 2) 退出后同一手机号改选求职者再登录，身份必须不变
d.logout();
a = d.loginByPhone('13600000001', 'seeker');
if (a.role !== 'recruiter' || d.getRole() !== 'recruiter') throw new Error('重新登录时身份被改写了');

// 3) 另一个手机号是新账号，身份独立
d.logout();
const b = d.loginByPhone('13600000002', 'seeker');
if (b.role !== 'seeker' || d.getRole() !== 'seeker') throw new Error('第二个账号身份不正确');

// 4) 演示账号身份固定
d.logout(); d.loginDemo('u_seeker');
if (d.getRole() !== 'seeker') throw new Error('演示求职者身份异常');
d.logout(); d.loginDemo('u_recruiter');
if (d.getRole() !== 'recruiter') throw new Error('演示招聘者身份异常');

// 5) 身份写入口不再对外暴露
if (typeof d.setRole === 'function') throw new Error('setRole 仍暴露，页面仍能改身份');

// 6) 消息分类已读隔离 + 页面「全部已读」的作用域
function seedMessages(suffix) {
    d.addMessage({ id: 'sys_' + suffix, title: '系统', type: 'system', content: 'a', time: '12-02 10:00', unread: true });
    d.addMessage({ id: 'chat_' + suffix, title: '企业', type: 'chat', chatId: 'c_' + suffix, content: 'b', time: '12-02 10:01', unread: true });
}
function unread(id) {
    const list = d.getMessages();
    for (let i = 0; i < list.length; i += 1) if (list[i].id === id) return list[i].unread === true;
    return false;
}
// 模拟 messages.js readAll()：系统标签只清系统，沟通标签只清沟通，全部标签两类都清
function pageReadAll(tab) {
    if (tab !== 'chat') d.readSystemMessages();
    if (tab !== 'system') d.readChatMessages();
}

d.logout(); d.loginByPhone('13600000002', 'seeker');
seedMessages('s1');
pageReadAll('system');
if (unread('sys_s1')) throw new Error('系统标签下系统消息未读未清');
if (!unread('chat_s1')) throw new Error('系统标签下误清了沟通消息');

seedMessages('s2');
pageReadAll('chat');
if (unread('chat_s2')) throw new Error('沟通标签下沟通消息未读未清');
if (!unread('sys_s2')) throw new Error('沟通标签下误清了系统消息');

seedMessages('s3');
pageReadAll('all');
if (unread('sys_s3') || unread('chat_s3')) throw new Error('全部标签下应两类都清');

console.log('ROLE LOCK OK: 首次注册锁定 / 重登录不改 / 账号隔离 / 演示账号固定 / setRole 已移除');
console.log('READ ALL OK: system 只清系统 / chat 只清沟通 / all 两类都清');
