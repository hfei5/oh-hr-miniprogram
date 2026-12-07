// 验证：本地清理过的岗位，即使云端旧快照仍带它们，同步时也不会被合并回来。
const assert = require('assert');
const path = require('path');

const store = {};
global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    getAccountInfoSync: () => ({ miniProgram: { envVersion: 'trial' } })
};
global.getApp = () => ({});
global.getCurrentPages = () => [];
global.Page = () => {};

// 在 data.js 加载前注入 mock cloud-store，让 pull 返回含已清岗位的云端快照
const cloudPath = require.resolve('../utils/cloud-store.js');
require.cache[cloudPath] = {
    id: cloudPath,
    filename: cloudPath,
    loaded: true,
    exports: {
        pull: function () {
            return Promise.resolve({
                jobs: [
                    { id: 'j001', title: '种子岗位', company: '深开鸿', status: 'online' },
                    { id: 'old_1', title: '找怡慧', company: '怡慧姐的公司', status: 'online' },
                    { id: 'old_2', title: '血仆', company: '李大坚有限公司', status: 'online' }
                ],
                companies: null,
                applications: null,
                favorites: null,
                signedIn: false
            });
        },
        pushJob: () => Promise.resolve(false),
        deleteJob: () => Promise.resolve(false),
        pushApplication: () => Promise.resolve(false),
        updateApplication: () => Promise.resolve(false),
        addFavorite: () => Promise.resolve(false),
        getSession: () => Promise.resolve(null)
    }
};

// 预置：黑名单里记着 old_1 / old_2，本地岗位表只有种子
store['hy_jobs_v1'] = [{ id: 'j001', title: '种子岗位', company: '深开鸿' }];
store['hy_purged_job_ids_v1'] = { old_1: true, old_2: true };

const d = require('../utils/data.js');

(async function main() {
    await d.syncFromCloud();
    const jobs = d.getJobs();
    const ids = jobs.map(j => j.id);
    assert(ids.indexOf('old_1') === -1, '黑名单岗位 old_1 被云端快照带回来了');
    assert(ids.indexOf('old_2') === -1, '黑名单岗位 old_2 被云端快照带回来了');
    assert(ids.indexOf('j001') !== -1, '种子岗位被误过滤');
    console.log('CLOUD GUARD OK: 已清岗位未被云端拉回，种子岗位保留');
    console.log('\nALL CLOUD PURGE GUARD CHECKS PASSED');
})().catch(e => { console.error(e); process.exit(1); });
