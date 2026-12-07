// 两端底部导航统一为四页：
// 求职者：首页 / 找职位 / 消息 / 我的
// 招聘者：工作台 / 职位 / 消息 / 我的
// 「技能选岗」与「找职位」都是按技能筛岗位，功能重复，已从求职者导航移除；
// 技能方向的选择保留在首页推荐区与「我的技能方向」，筛岗位统一在「找职位」页完成。
// 原生 tabBar 无法按身份隐藏条目，setTabBarItem 在预览环境也不生效，
// 因此改为各页面内自绘导航（纯 WXML，预览/真机/正式版表现一致）。
const data = require('./data.js');
const adminGuard = require('./admin-guard.js');

const SEEKER_TABS = [
    { key: 'home', text: '首页', path: '/pages/index/index', icon: 'home' },
    { key: 'jobs', text: '找职位', path: '/pages/jobs/jobs', icon: 'jobs' },
    { key: 'messages', text: '消息', path: '/pages/messages/messages', icon: 'messages' },
    { key: 'profile', text: '我的', path: '/pages/profile/profile', icon: 'profile' }
];

const RECRUITER_TABS = [
    { key: 'home', text: '工作台', path: '/pages/index/index', icon: 'home' },
    { key: 'jobs', text: '职位', path: '/pages/jobs/jobs', icon: 'jobs' },
    { key: 'messages', text: '消息', path: '/pages/messages/messages', icon: 'messages' },
    { key: 'profile', text: '我的', path: '/pages/profile/profile', icon: 'profile' }
];

function currentRole() {
    if (!data.isLoggedIn()) return 'seeker';
    if (data.isCurrentUserAdmin()) return 'admin';
    return data.getRole() === 'recruiter' ? 'recruiter' : 'seeker';
}

function tabsForRole(role) {
    // 管理员没有求职/招聘底部导航，只有举报后台一个页面
    if (role === 'admin') return [];
    return role === 'recruiter' ? RECRUITER_TABS : SEEKER_TABS;
}

// 预计算好每一项：图标路径、高亮类名，WXML 里只用简单变量
function getTabs(activeKey) {
    const role = currentRole();
    const source = tabsForRole(role);
    const result = [];
    for (let i = 0; i < source.length; i += 1) {
        const tab = source[i];
        const active = tab.key === activeKey;
        result.push({
            key: tab.key,
            text: tab.text,
            path: tab.path,
            iconPath: '/assets/tab/' + tab.icon + (active ? '_selected.png' : '_normal.png'),
            textClass: active ? 'on' : ''
        });
    }
    return result;
}

// 导航跳转：reLaunch 可直接跳任意页面，且不依赖原生 tabBar 配置
function go(key) {
    const tabs = tabsForRole(currentRole());
    for (let i = 0; i < tabs.length; i += 1) {
        if (tabs[i].key === key) {
            wx.reLaunch({ url: tabs[i].path });
            return true;
        }
    }
    return false;
}

// 兼容旧调用：不再需要同步原生 tabBar；顺带把管理员拉回专属页面
function sync() {
    adminGuard.enforce();
    return true;
}

module.exports = {
    sync: sync,
    currentRole: currentRole,
    getTabs: getTabs,
    go: go,
    SEEKER_TABS: SEEKER_TABS,
    RECRUITER_TABS: RECRUITER_TABS
};
