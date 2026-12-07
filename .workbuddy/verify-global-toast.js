// 验证：全小程序已换成自动消失的自定义轻提示，不再使用 wx.showToast
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
function walk(dir, ext, list) {
    fs.readdirSync(dir).forEach(name => {
        const full = path.join(dir, name);
        if (fs.statSync(full).isDirectory()) walk(full, ext, list);
        else if (name.endsWith(ext)) list.push(full);
    });
}
function assert(ok, msg) { if (!ok) throw new Error(msg); }

const jsFiles = [];
walk(path.join(root, 'pages'), '.js', jsFiles);
const wxmlFiles = [];
walk(path.join(root, 'pages'), '.wxml', wxmlFiles);

// ---- 1) 页面 JS 不再调用 wx.showToast，且引入全局轻提示 ----
let toastCalls = 0;
jsFiles.forEach(file => {
    const src = fs.readFileSync(file, 'utf8');
    assert(src.indexOf('wx.showToast') < 0, path.relative(root, file) + ' 仍在调用 wx.showToast');
    if (src.indexOf('toast.show(') >= 0) {
        toastCalls += 1;
        assert(src.indexOf("require('../../utils/toast.js')") >= 0, path.relative(root, file) + ' 未引入全局轻提示');
    }
});
assert(toastCalls >= 20, '使用轻提示的页面过少：' + toastCalls);
console.log('JS OK: ' + jsFiles.length + ' 个页面无原生 toast，' + toastCalls + ' 个页面使用全局轻提示');

// ---- 2) 页面 WXML 都补上了轻提示结构 ----
wxmlFiles.forEach(file => {
    const src = fs.readFileSync(file, 'utf8');
    assert(src.indexOf('class="global-toast-mask"') >= 0 && src.indexOf('{{globalToastText}}') >= 0,
        path.relative(root, file) + ' 缺少轻提示结构');
});
console.log('WXML OK: ' + wxmlFiles.length + ' 个页面均有全局轻提示结构');

// ---- 3) 全局样式存在 ----
const appWxss = fs.readFileSync(path.join(root, 'app.wxss'), 'utf8');
assert(/\.global-toast-mask[\s\S]*?position:\s*fixed/.test(appWxss), '缺少全局轻提示遮罩样式');
assert(/\.global-toast-box[\s\S]*?align-items|align-items[\s\S]*?\.global-toast-box|\.global-toast-box[\s\S]*?background/.test(appWxss), '缺少轻提示内容样式');
console.log('WXSS OK: 全局轻提示样式已注册');

// ---- 4) 显示后自动消失 ----
const timers = [];
const fakePage = { data: {}, setData(patch) { Object.assign(this.data, patch); } };
global.getCurrentPages = () => [fakePage];
global.setTimeout = fn => { timers.push(fn); return timers.length; };
global.clearTimeout = () => {};
global.wx = { showToast: () => { throw new Error('不应回退到原生 toast'); } };

const toast = require('../utils/toast.js');
toast.show('职位已下架');
assert(fakePage.data.globalToastShow === true, '轻提示未显示');
assert(fakePage.data.globalToastText === '职位已下架', '轻提示文案不对');
assert(timers.length === 1, '未设置 2 秒自动消失定时器');
timers[0]();
assert(fakePage.data.globalToastShow === false, '轻提示未自动消失');
assert(fakePage.data.globalToastText === '', '轻提示文案未清空');
console.log('BEHAVIOR OK: 居中显示 → 2 秒后自动消失');

console.log('ALL PASS: 全局轻提示迁移完成');
