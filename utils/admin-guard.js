// 平台管理员只允许停留在举报处置后台。
// 普通账号登录态和历史页面不受影响；管理员误触微信「主页」或页面跳转时统一拉回后台。
const data = require('./data.js');

const ADMIN_ROUTE = 'pages/report-admin/report-admin';
const LOGIN_ROUTE = 'pages/login/login';

function currentRoute() {
    try {
        const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
        if (!pages || pages.length === 0) return '';
        return pages[pages.length - 1].route || '';
    } catch (error) {
        return '';
    }
}

function isAdminAllowedRoute(route) {
    return !route || route === ADMIN_ROUTE || route === LOGIN_ROUTE;
}

// 返回 true 表示已触发跳转，调用方应立即停止当前页面的渲染逻辑
function enforce() {
    if (!data.isLoggedIn() || !data.isCurrentUserAdmin()) return false;
    const route = currentRoute();
    if (isAdminAllowedRoute(route)) return false;
    wx.reLaunch({ url: '/' + ADMIN_ROUTE });
    return true;
}

// 隐藏微信导航栏左上角的「主页」按钮，防止管理员直接回到普通首页
function hideHomeButton() {
    if (typeof wx.hideHomeButton === 'function') wx.hideHomeButton();
}

module.exports = {
    enforce: enforce,
    hideHomeButton: hideHomeButton,
    currentRoute: currentRoute,
    ADMIN_ROUTE: ADMIN_ROUTE,
    LOGIN_ROUTE: LOGIN_ROUTE
};
