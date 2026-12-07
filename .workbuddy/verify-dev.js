// 模拟微信开发者工具（envVersion=develop）：云端自动关闭，SDK 不应被加载，页面数据照常。
const Module = require('module');
const store = {};
let sdkLoaded = false;

global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: () => {},
    setNavigationBarTitle: () => {},
    login: o => o.success && o.success({ code: 'mock_code' }),
    request: () => ({ abort() {} }),
    getAccountInfoSync: () => ({ miniProgram: { appId: 'wxrealappid', envVersion: 'develop' } })
};

const originalLoad = Module._load;
Module._load = function (request) {
    if (request.indexOf('vendor/workbuddy-cloud-sdk') >= 0) sdkLoaded = true;
    return originalLoad.apply(this, arguments);
};

const cloud = require('../utils/cloud.js');
if (cloud.cloudAvailable !== false) throw new Error('develop 应自动关闭云端');
if (sdkLoaded) throw new Error('develop 不应加载 SDK bundle');

const data = require('../utils/data.js');
data.ensureSeed();
if (data.getJobs().length !== 10) throw new Error('本地职位数据异常');
data.loginByPhone('13800000001');
if (!data.isLoggedIn()) throw new Error('登录失败');
if (data.toggleFavorite('j005') !== true) throw new Error('收藏失败');

data.syncFromCloud().then(function (result) {
    if (result.changed) throw new Error('develop 下不应覆盖本地缓存');
    console.log('DEV MODE OK: sdkLoaded=' + sdkLoaded + ', jobs=10, sync.changed=false');
}).catch(function (error) {
    console.error('DEV MODE FAILED:', error.message);
    process.exit(1);
});
