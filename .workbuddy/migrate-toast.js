// 一次性迁移脚本：把所有 wx.showToast 换成自定义全局轻提示，并给每个页面 WXML 补上提示结构
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const pagesDir = path.join(root, 'pages');
const requireLine = "const toast = require('../../utils/toast.js');\n";
const wxmlBlock = '\n\n<!-- 全局轻提示：居中显示，2 秒后自动消失 -->\n'
    + '<view class="global-toast-mask" wx:if="{{globalToastShow}}">\n'
    + '    <view class="global-toast-box">{{globalToastText}}</view>\n'
    + '</view>\n';

function walk(dir, ext, list) {
    const names = fs.readdirSync(dir);
    names.forEach(name => {
        const full = path.join(dir, name);
        const stat = fs.statSync(full);
        if (stat.isDirectory()) walk(full, ext, list);
        else if (name.endsWith(ext)) list.push(full);
    });
}

// 从对象字面量中取出 title 的表达式（含三元、字符串拼接、括号）
function extractTitle(body) {
    const m = body.match(/(?:^|[\s{])title\s*:\s*/);
    if (!m) return null;
    let i = m.index + m[0].length;
    const start = i;
    let depth = 0;
    let quote = null;
    for (; i < body.length; i += 1) {
        const ch = body[i];
        if (quote) {
            if (ch === '\\') { i += 1; continue; }
            if (ch === quote) quote = null;
            continue;
        }
        if (ch === "'" || ch === '"' || ch === '`') { quote = ch; continue; }
        if (ch === '(' || ch === '[' || ch === '{') { depth += 1; continue; }
        if (ch === ')' || ch === ']' || ch === '}') {
            if (depth === 0) break;
            depth -= 1;
            continue;
        }
        if (ch === ',' && depth === 0) break;
    }
    const expr = body.slice(start, i).trim();
    return expr || null;
}

let jsCount = 0;
let toastCount = 0;
let wxmlCount = 0;
const skipped = [];

// ---- JS：替换 wx.showToast ----
const jsFiles = [];
walk(pagesDir, '.js', jsFiles);
jsFiles.forEach(file => {
    let src = fs.readFileSync(file, 'utf8');
    if (src.indexOf('wx.showToast') < 0) return;
    const replaced = src.replace(/wx\.showToast\(\s*\{([\s\S]*?)\}\s*\)/g, (full, body) => {
        const expr = extractTitle(body);
        if (!expr) {
            skipped.push(path.relative(root, file) + ' :: ' + full);
            return full;
        }
        toastCount += 1;
        return 'toast.show(' + expr + ')';
    });
    if (replaced === src) return;
    if (replaced.indexOf("require('../../utils/toast.js')") < 0) {
        const lines = replaced.split('\n');
        lines.splice(0, 0, requireLine.trimEnd());
        src = lines.join('\n');
    } else {
        src = replaced;
    }
    // 上面在 splice 时已基于 replaced，这里统一再写回 replaced 版本
    let finalSrc = replaced;
    if (finalSrc.indexOf("require('../../utils/toast.js')") < 0) {
        finalSrc = requireLine + finalSrc;
    }
    fs.writeFileSync(file, finalSrc, 'utf8');
    jsCount += 1;
});

// ---- WXML：追加全局提示结构 ----
const wxmlFiles = [];
walk(pagesDir, '.wxml', wxmlFiles);
wxmlFiles.forEach(file => {
    let src = fs.readFileSync(file, 'utf8');
    if (src.indexOf('global-toast-mask') >= 0) return;
    fs.writeFileSync(file, src.replace(/\s*$/, '') + wxmlBlock, 'utf8');
    wxmlCount += 1;
});

console.log('JS migrated: ' + jsCount + ' files, toast calls: ' + toastCount);
console.log('WXML patched: ' + wxmlCount + ' files');
if (skipped.length) {
    console.log('SKIPPED (manual check needed):');
    skipped.forEach(s => console.log('  ' + s));
}
