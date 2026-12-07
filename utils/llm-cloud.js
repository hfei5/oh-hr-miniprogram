// 大模型专用云客户端。
// 与数据同步用的 utils/cloud.js 分开：开发者工具 / 真机 develop 环境也要能调用 AI，
// 因此这里不套用「develop 关闭云 SDK」的开关；初始化失败时返回明确原因，由页面提示并降级。
const config = require('./cloud-config');

let client = null;
let initError = '';

function getClient() {
    if (client) return client;
    if (initError) return null;
    try {
        const sdk = require('./vendor/workbuddy-cloud-sdk.js');
        const diagnostics = require('./workbuddy-cloud-diagnostics');
        if (!sdk || typeof sdk.createMiniProgramWorkBuddyCloud !== 'function') {
            initError = '云 SDK 模块不可用';
            return null;
        }
        const wxRef = (typeof wx !== 'undefined' && wx) ? wx : null;
        if (!wxRef) {
            initError = '当前不在小程序运行环境';
            return null;
        }
        client = sdk.createMiniProgramWorkBuddyCloud({
            endpoint: config.endpoint,
            publishableKey: config.publishableKey,
            workBuddyOAuthClientId: config.workBuddyOAuthClientId,
            wx: diagnostics.createDiagnosticWx(wxRef)
        });
        return client;
    } catch (error) {
        initError = (error && error.message) || '大模型客户端初始化失败';
        return null;
    }
}

function getInitError() {
    return initError;
}

function isAvailable() {
    const c = getClient();
    return !!c && !!c.llm;
}

module.exports = {
    getClient: getClient,
    getInitError: getInitError,
    isAvailable: isAvailable
};
