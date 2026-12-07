// 模拟「微信开发者工具未构建 npm / SDK 初始化失败」，验证数据层仍可加载且业务正常。
const Module = require('module');
const store = {};

global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: () => {},
    setNavigationBarTitle: () => {},
    login: o => o.success && o.success({ code: 'mock_code' }),
    request: () => ({ abort() {} }),
    getAccountInfoSync: () => ({ miniProgram: { appId: 'touristappid', envVersion: 'develop' } })
};

const originalLoad = Module._load;
Module._load = function (request) {
    if (request.indexOf('vendor/workbuddy-cloud-sdk') >= 0) {
        throw new Error('module not found (simulated)');
    }
    return originalLoad.apply(this, arguments);
};

const data = require('../utils/data.js');
data.ensureSeed();
const jobs = data.getJobs();
if (!Array.isArray(jobs) || jobs.length === 0) throw new Error('seed jobs missing');
data.loginByPhone('13800000001');
if (!data.isLoggedIn()) throw new Error('login failed');
const before = data.getFavoriteCount();
if (data.toggleFavorite('j005') !== true || data.getFavoriteCount() !== before + 1) {
    throw new Error('favorite failed in offline mode');
}
data.addSystemMessage('测试', '内容');

data.syncFromCloud().then(function (result) {
    if (result.changed) throw new Error('offline sync should not change cache');
    console.log('DEGRADE OK: jobs=' + jobs.length + ', favorites=' + data.getFavoriteCount() + ', sync.changed=' + result.changed);
}).catch(function (error) {
    console.error('DEGRADE FAILED:', error.message);
    process.exit(1);
});
