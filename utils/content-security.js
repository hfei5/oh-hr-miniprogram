// 内容安全：UGC 文本检测。
// 优先调用微信云函数 msgSecCheck（需部署 cloudfunctions/msgSecCheck）；
// 云调用不可用时降级为本地敏感词检测，保证演示环境不中断。
// 原则：本地明确命中才拦截；云端不可用时放行，避免误伤正常内容。

// 招聘场景常见违规词：灰产、诈骗、违禁品、色情赌博等
const LOCAL_BLOCK_WORDS = [
    '刷单', '刷信誉', '刷钻', '刷流量', '代刷', '兼职刷',
    '办证', '办假证', '伪造证件', '代考', '代孕',
    '博彩', '赌博', '赌场', '六合彩', '私彩',
    '色情', '成人影片', '成人网站', '裸聊', '援交',
    '传销', '拉人头', '资金盘', '庞氏',
    '校园贷', '裸贷', '高利贷', '套路贷',
    '买卖枪支', '迷药', '迷奸', '毒品', '冰毒', '海洛因',
    '发票代开', '虚开发票', '洗钱', '跑分', '两卡',
    '诈骗', '钓鱼网站', '木马', '黑客入侵'
];

function safeText(text) {
    return typeof text === 'string' ? text : '';
}

// 本地初筛：返回命中的词，未命中返回空串
function localHit(text) {
    const value = safeText(text);
    for (let i = 0; i < LOCAL_BLOCK_WORDS.length; i += 1) {
        if (value.indexOf(LOCAL_BLOCK_WORDS[i]) >= 0) return LOCAL_BLOCK_WORDS[i];
    }
    return '';
}

function cloudCheck(content, scene) {
    return new Promise(function (resolve) {
        let cloudApi = null;
        try {
            cloudApi = typeof wx !== 'undefined' ? wx.cloud : null;
        } catch (error) {
            cloudApi = null;
        }
        if (!cloudApi || typeof cloudApi.callFunction !== 'function') {
            resolve(null);
            return;
        }
        let settled = false;
        function finish(value) {
            if (settled) return;
            settled = true;
            resolve(value);
        }
        // 云函数冷启动可能较慢，超时后按云端不可用处理
        const timer = setTimeout(function () { finish(null); }, 2500);
        try {
            cloudApi.callFunction({
                name: 'msgSecCheck',
                data: { content: safeText(content).slice(0, 2500), scene: scene || 1 },
                success: function (res) {
                    clearTimeout(timer);
                    finish(res && res.result ? res.result : null);
                },
                fail: function () {
                    clearTimeout(timer);
                    finish(null);
                }
            });
        } catch (error) {
            clearTimeout(timer);
            finish(null);
        }
    });
}

/**
 * 检测文本是否可发布
 * @param {string} text 待检测文本
 * @param {object} options { scene: 1 资料/2 评论/3 论坛/4 社交日志 }
 * @returns {Promise<{pass:boolean, reason:string, source:string}>}
 */
async function check(text, options) {
    const opts = options || {};
    const value = safeText(text).trim();
    if (value === '') return { pass: true, reason: '', source: 'empty' };

    const hit = localHit(value);
    if (hit) {
        return { pass: false, reason: '内容包含违规词「' + hit + '」，请修改后再提交', source: 'local' };
    }

    const result = await cloudCheck(value, opts.scene || 1);
    if (result && typeof result === 'object') {
        if (result.pass === false || result.suggest === 2 || result.suggest === 1) {
            return {
                pass: false,
                reason: result.reason || '内容未通过安全检测，请修改后再提交',
                source: 'cloud'
            };
        }
        return { pass: true, reason: '', source: 'cloud' };
    }
    return { pass: true, reason: '', source: 'local' };
}

// 批量检测，任一不合理即拦截。用于职位发布这类多字段场景。
async function checkAll(list, options) {
    const values = Array.isArray(list) ? list : [];
    for (let i = 0; i < values.length; i += 1) {
        const result = await check(values[i], options);
        if (!result.pass) return result;
    }
    return { pass: true, reason: '', source: 'all' };
}

module.exports = {
    check: check,
    checkAll: checkAll,
    localHit: localHit,
    BLOCK_WORDS: LOCAL_BLOCK_WORDS
};
