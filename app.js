const data = require('./utils/data.js');
const tabbar = require('./utils/tabbar.js');
const adminGuard = require('./utils/admin-guard.js');

App({
    globalData: {
        appName: '鸿云人才',
        cloudSynced: false,
    },

    onLaunch() {
        // 本地种子先落地，保证离线/预览环境立即可用
        data.ensureSeed();
        tabbar.sync();
        // 异步拉云端共享数据；页面在 onShow 重新读取缓存
        data.syncFromCloud().then((result) => {
            this.globalData.cloudSynced = true;
            if (result && result.changed && this.cloudUpdateHandler) {
                this.cloudUpdateHandler();
            }
        }).catch(() => {
            this.globalData.cloudSynced = true;
        });
    },

    onShow() {
        // 管理员从后台切走时拉回专属页面，普通账号不受影响
        adminGuard.enforce();
        // 登录 / 切换账号后刷新底部导航文案
        tabbar.sync();
    },
});
