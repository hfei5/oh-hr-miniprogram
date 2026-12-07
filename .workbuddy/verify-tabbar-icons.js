// 真机底部 tabbar 图标适中尺寸与清晰度验证
const fs = require('fs');
const assert = require('assert');

function read(p) {
    return fs.readFileSync(p, 'utf8');
}

let pass = 0;
function ok(name) {
    pass += 1;
    console.log('OK ' + name);
}

const appWxss = read('app.wxss');

// 图标尺寸：素材有透明留白，真机反馈 28rpx 太小，放大到 40rpx
function rpx(block, prop) {
    const m = block.match(new RegExp(prop + ':\\s*(\\d+)rpx'));
    return m ? Number(m[1]) : 0;
}
const iconBlock = appWxss.match(/\.cust-tabbar-icon\s*\{[^}]*\}/);
assert(iconBlock, '缺少 .cust-tabbar-icon 样式');
assert(rpx(iconBlock[0], 'width') >= 36 && rpx(iconBlock[0], 'width') <= 80, 'tabbar 图标尺寸不在适中区间');
assert(rpx(iconBlock[0], 'height') >= 36 && rpx(iconBlock[0], 'height') <= 80, 'tabbar 图标高度不在适中区间');
ok('图标尺寸 36~80rpx');

// 文字放大且颜色加深
const textBlock = appWxss.match(/\.cust-tabbar-text\s*\{[^}]*\}/);
assert(textBlock, '缺少 .cust-tabbar-text 样式');
assert(rpx(textBlock[0], 'font-size') >= 22 && rpx(textBlock[0], 'font-size') <= 26, 'tabbar 文字大小不适中');
assert(rpx(textBlock[0], 'margin-top') >= 8, '图标与文字间距过小，文字没有下移');
assert(/color:\s*#5e7471/.test(textBlock[0]), 'tabbar 文字颜色未加深');
ok('文字大小适中、下移且颜色加深');

// 顶部预留 + 图标 + 间距 + 文字必须被白栏完整容纳
const itemBlock = appWxss.match(/\.cust-tabbar-item\s*\{[^}]*\}/);
assert(itemBlock && /justify-content:\s*flex-start/.test(itemBlock[0]), 'tabbar 条目未改为顶部对齐布局');
assert(rpx(itemBlock[0], 'padding-top') >= 16, 'tabbar 图标顶部留白不足');
const barBlock = appWxss.match(/\.cust-tabbar\s*\{[^}]*\}/);
assert(barBlock, '缺少 .cust-tabbar 样式');
assert(rpx(barBlock[0], 'height') >= 120 && rpx(barBlock[0], 'height') <= 156, 'tabbar 栏高未加高到可容纳图标文字');
ok('白栏加高且图标文字上下留白充足');

// 轻量 PNG 解码（RGBA8，无隔行）：返回第一个不透明像素的 RGB
const zlib = require('zlib');
function firstOpaqueColor(file) {
    const buf = fs.readFileSync(file);
    assert(buf.readUInt32BE(0) === 0x89504e47, '非 PNG 文件: ' + file);
    let pos = 8;
    let width = 0;
    let height = 0;
    let colorType = 0;
    const idat = [];
    while (pos + 8 <= buf.length) {
        const len = buf.readUInt32BE(pos);
        const type = buf.toString('ascii', pos + 4, pos + 8);
        const body = buf.slice(pos + 8, pos + 8 + len);
        if (type === 'IHDR') {
            width = body.readUInt32BE(0);
            height = body.readUInt32BE(4);
            colorType = body[9];
        } else if (type === 'IDAT') {
            idat.push(body);
        } else if (type === 'IEND') {
            break;
        }
        pos += 12 + len;
    }
    assert(colorType === 6, '图标应为 RGBA8: ' + file);
    const raw = zlib.inflateSync(Buffer.concat(idat));
    const bpp = 4;
    const stride = width * bpp;
    let prev = Buffer.alloc(stride);
    let p = 0;
    for (let y = 0; y < height; y += 1) {
        const filter = raw[p];
        p += 1;
        const line = Buffer.from(raw.slice(p, p + stride));
        p += stride;
        for (let x = 0; x < stride; x += 1) {
            const a = x >= bpp ? line[x - bpp] : 0;
            const b = prev[x];
            const c = x >= bpp ? prev[x - bpp] : 0;
            if (filter === 1) line[x] = (line[x] + a) & 0xff;
            else if (filter === 2) line[x] = (line[x] + b) & 0xff;
            else if (filter === 3) line[x] = (line[x] + ((a + b) >> 1)) & 0xff;
            else if (filter === 4) {
                const pp = a + b - c;
                const pa = Math.abs(pp - a);
                const pb = Math.abs(pp - b);
                const pc = Math.abs(pp - c);
                line[x] = (line[x] + (pa <= pb && pa <= pc ? a : (pb <= pc ? b : c))) & 0xff;
            }
        }
        for (let x = 0; x < width; x += 1) {
            if (line[x * bpp + 3] > 0) {
                return [line[x * bpp], line[x * bpp + 1], line[x * bpp + 2]];
            }
        }
        prev = line;
    }
    return null;
}

const normalNames = ['home', 'jobs', 'messages', 'profile', 'skills'];
normalNames.forEach(function (name) {
    const c = firstOpaqueColor('assets/tab/' + name + '_normal.png');
    assert(c && c[0] === 94 && c[1] === 116 && c[2] === 113,
        name + '_normal 图标颜色未加深为 #5e7471，实际 ' + JSON.stringify(c));
    const s = firstOpaqueColor('assets/tab/' + name + '_selected.png');
    assert(s && s[0] === 11 && s[1] === 107 && s[2] === 104,
        name + '_selected 高亮色应保持主题绿 #0b6b68，实际 ' + JSON.stringify(s));
});
ok('5 组图标普通态加深、高亮态主题绿');

// 统一在 app.wxss 的 .tab-page 补足底部留白，避免遮挡
const tabPage = appWxss.match(/\.tab-page\s*\{[^}]*\}/);
assert(tabPage, '缺少 .tab-page 样式');
assert(rpx(tabPage[0], 'padding-bottom') >= 180, 'tab 页底部留白不足');
['index', 'jobs', 'messages', 'profile', 'skills', 'pending-applications'].forEach(function (name) {
    const css = read('pages/' + name + '/' + name + '.wxml');
    assert(/class="[^"]*tab-page/.test(css), name + ' 页面未使用 .tab-page 容器');
});
ok('6 个 tab 页底部留白 ≥ 180rpx');

console.log('TABBAR ICONS OK (' + pass + ' checks)');
