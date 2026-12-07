// 补充体检：页面四件套、全部 JS 语法、跳转目标已注册、catchtap 方法齐全
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const root = path.join(__dirname, '..');
const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
const pages = app.pages || [];
const issues = [];

// 1) 每个注册页面四件套齐全
pages.forEach(p => {
    ['.js', '.wxml', '.wxss', '.json'].forEach(ext => {
        if (!fs.existsSync(path.join(root, p + ext))) issues.push('缺少文件: ' + p + ext);
    });
});

// 2) 遍历源码：JS 语法 + 跳转目标
const navRe = /(?:navigateTo|redirectTo|reLaunch|switchTab)\s*\(\s*\{\s*url\s*:\s*['"`]([^'"`]+)['"`]/g;
let jsCount = 0;
function walk(dir) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(entry => {
        if (['node_modules', '.git', '.workbuddy', 'miniprogram_npm'].indexOf(entry.name) >= 0) return;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) { walk(full); return; }
        if (!entry.name.endsWith('.js')) return;
        jsCount += 1;
        const rel = path.relative(root, full).replace(/\\/g, '/');
        try {
            cp.execFileSync(process.execPath, ['--check', full], { stdio: 'pipe' });
        } catch (e) {
            issues.push('JS 语法错误: ' + rel + ' ' + String(e.stderr || '').split('\n')[0]);
        }
        const txt = fs.readFileSync(full, 'utf8');
        let m;
        navRe.lastIndex = 0;
        while ((m = navRe.exec(txt)) !== null) {
            let target = m[1].split('?')[0].split('#')[0];
            if (target.charAt(0) === '/') target = target.slice(1);
            if (target && target.indexOf('http') !== 0 && pages.indexOf(target) < 0) {
                issues.push('跳转目标未注册: ' + rel + ' -> ' + m[1]);
            }
        }
    });
}
walk(root);

// 3) catchtap 绑定的方法必须在页面 JS 中存在
pages.forEach(p => {
    const w = fs.readFileSync(path.join(root, p + '.wxml'), 'utf8');
    const j = fs.readFileSync(path.join(root, p + '.js'), 'utf8');
    const names = [];
    let m;
    const re = /\bcatch(?:tap|input|change|confirm|blur|focus)\s*=\s*"([^"]+)"/g;
    while ((m = re.exec(w)) !== null) names.push(m[1]);
    names.forEach(h => {
        if (!h || h.indexOf(' ') >= 0) return;
        const methodRe = new RegExp('\\b' + h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[:(]');
        if (!methodRe.test(j)) issues.push('catchtap 方法缺失: ' + p + ' -> ' + h);
    });
});

console.log('注册页面: ' + pages.length + '，JS 文件: ' + jsCount);
if (issues.length > 0) {
    issues.forEach(i => console.log('ISSUE ' + i));
    process.exit(1);
}
console.log('EXTRA AUDIT OK: 页面四件套齐全、JS 语法全通过、跳转目标已注册、catchtap 方法齐全');
