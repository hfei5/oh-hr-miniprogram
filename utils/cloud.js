// 云端客户端：整个应用只初始化一次，Auth / Database 共用同一实例。
// SDK 使用官方 miniprogram_dist 的本地副本，微信开发者工具导入后无需「构建 npm」；
// 初始化失败时降级为离线客户端，数据层照常走本地缓存，页面不会白屏。
const config = require('./cloud-config');

function offlineResult() {
    return Promise.resolve({
        data: null,
        error: { code: 'CLOUD_UNAVAILABLE', message: '云端 SDK 未就绪，使用本地演示数据' }
    });
}

function offlineQuery() {
    const query = {
        select: function () { return offlineResult(); },
        insert: function () { return query; },
        update: function () { return query; },
        delete: function () { return query; },
        upsert: function () { return query; },
        eq: function () { return query; },
        order: function () { return query; },
        limit: function () { return query; }
    };
    return query;
}

function offlineCloud() {
    return {
        available: false,
        database: { from: offlineQuery },
        auth: {
            getSession: offlineResult,
            signInWithWechat: offlineResult,
            signOut: offlineResult
        }
    };
}

// 微信开发者工具（envVersion=develop）里不加载云 SDK：小程序运行时与 SDK bundle
// 存在差异会抛模块错误，且本地调试只需要本地演示数据。体验版/正式版/预览环境自动开启。
function isCloudEnabled() {
    if (typeof config.enabled === 'boolean') return config.enabled;
    try {
        const info = typeof wx !== 'undefined' && wx.getAccountInfoSync ? wx.getAccountInfoSync() : null;
        const env = info && info.miniProgram ? info.miniProgram.envVersion : '';
        return env !== 'develop';
    } catch (error) {
        return true;
    }
}

function createCloud() {
    if (!isCloudEnabled()) return offlineCloud();
    try {
        const sdk = require('./vendor/workbuddy-cloud-sdk.js');
        const diagnostics = require('./workbuddy-cloud-diagnostics');
        if (sdk && typeof sdk.createMiniProgramWorkBuddyCloud === 'function') {
            return sdk.createMiniProgramWorkBuddyCloud({
                endpoint: config.endpoint,
                publishableKey: config.publishableKey,
                workBuddyOAuthClientId: config.workBuddyOAuthClientId,
                wx: diagnostics.createDiagnosticWx(wx)
            });
        }
    } catch (error) {
        // 预览环境或 SDK 初始化异常：静默降级为本地演示数据
    }
    return offlineCloud();
}

const cloud = createCloud();

module.exports = {
    cloud: cloud,
    cloudAvailable: cloud.available !== false
};
