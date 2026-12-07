// 微信云函数：内容安全检测（msgSecCheck）
// 部署：微信开发者工具 → 云开发 → 云函数 → 上传并部署「msgSecCheck」
// 说明：调用微信开放接口需要小程序具备对应权限；未部署或未开通时小程序端自动降级为本地敏感词检测。
const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

exports.main = async function (event) {
    const content = typeof event.content === 'string' ? event.content.slice(0, 2500) : '';
    const scene = Number(event.scene) > 0 ? Number(event.scene) : 1;
    if (content.trim() === '') {
        return { pass: true, suggest: 0, label: 0 };
    }
    try {
        const res = await cloud.openapi.security.msgSecCheck({
            content: content,
            version: 2,
            scene: scene
        });
        const suggest = res && typeof res.suggest === 'number' ? res.suggest : 0;
        return {
            pass: suggest === 0,
            suggest: suggest,
            label: res && res.label ? res.label : 0
        };
    } catch (error) {
        // 接口不可用时不阻断业务，由小程序端本地词库兜底
        return { pass: true, suggest: 0, label: 0, error: error && error.message ? error.message : '' };
    }
};
