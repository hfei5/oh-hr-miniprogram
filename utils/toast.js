// 全局轻提示：在页面中央显示，2 秒后自动消失。
// 替代 wx.showToast：部分环境（真机 / 鸿蒙微信）会把原生 toast 渲染成顶部常驻横幅。
// 用法：toast.show('职位已下架')，页面 WXML 需在末尾放 global-toast-mask 结构。

const DURATION = 2000;
let hideTimer = null;
let activePage = null;

function hide() {
    if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
    }
    if (activePage && activePage.setData) {
        activePage.setData({ globalToastShow: false, globalToastText: '' });
    }
    activePage = null;
}

function show(text) {
    const title = typeof text === 'string' ? text : (text && text.title) ? text.title : '';
    if (!title) return;
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
    const page = pages.length > 0 ? pages[pages.length - 1] : null;
    if (!page || !page.setData) {
        // 页面尚未就绪时退回原生提示，避免丢失反馈
        if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
            wx.showToast({ title: String(title), icon: 'none' });
        }
        return;
    }
    hide();
    activePage = page;
    page.setData({ globalToastShow: true, globalToastText: String(title) });
    hideTimer = setTimeout(hide, DURATION);
}

module.exports = {
    show: show,
    hide: hide
};
