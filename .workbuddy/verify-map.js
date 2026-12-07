async function main() {
// 验证：微信原生地图选点（发布/编辑）+ 经纬度存储 + 职位详情地图展示与导航 + 权限声明
const fs = require('fs');
const path = require('path');
const store = {};
const navigations = [];
const locationCalls = [];
let lastPage = null;

global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    navigateTo: o => { navigations.push(o.url); },
    redirectTo: o => { navigations.push(o.url); },
    reLaunch: o => { navigations.push(o.url); },
    navigateBack: () => { navigations.push('BACK'); },
    setNavigationBarTitle: () => {},
    chooseLocation: o => { locationCalls.push(o); o.success({ name: '深开鸿大厦', address: '深圳市南山区科技园南区', latitude: 22.5342, longitude: 113.9512 }); },
    openLocation: o => { locationCalls.push(o); },
    getAccountInfoSync: () => ({ miniProgram: { appId: 'wx8e384c273c1469c6', envVersion: 'develop' } })
};
global.getApp = () => ({});
global.Page = cfg => { lastPage = cfg; };
global.setTimeout = fn => { fn(); return 0; };

function loadPage(rel) {
    delete require.cache[require.resolve(rel)];
    require(rel);
    const cfg = lastPage;
    const page = Object.assign({}, cfg);
    page.data = JSON.parse(JSON.stringify(cfg.data));
    page.setData = function (patch, cb) { Object.assign(page.data, patch); if (cb) cb.call(page); };
    return page;
}
function assert(ok, msg) { if (!ok) throw new Error(msg); }
const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const appJson = JSON.parse(read('app.json'));
const d = require('../utils/data.js');
d.ensureSeed();

// ---- 1) 小程序位置权限声明 ----
assert(appJson.permission && appJson.permission['scope.userLocation'], 'app.json 未声明位置权限');
assert(appJson.permission['scope.userLocation'].desc.indexOf('位置') >= 0, '位置权限用途说明不完整');
assert(Array.isArray(appJson.requiredPrivateInfos) && appJson.requiredPrivateInfos.indexOf('chooseLocation') >= 0, '未声明 chooseLocation 隐私接口');
console.log('PERMISSION OK: scope.userLocation + requiredPrivateInfos.chooseLocation');

// ---- 2) 发布页选点：经纬度与地址回填 ----
d.loginDemo('u_recruiter');
const post = loadPage('../pages/post-job/post-job.js');
post.onLoad();
post.chooseLocation();
assert(locationCalls.length === 1, '选点未调用微信原生地图');
assert(post.data.form.location === '深圳市南山区科技园南区', '选点地址未回填');
assert(post.data.form.locationName === '深开鸿大厦', '选点名称未回填');
assert(post.data.form.latitude === 22.5342 && post.data.form.longitude === 113.9512, '经纬度未回填');
assert(post.data.form.city === '深圳市', '选点未自动补城市');
post.clearLocation();
assert(post.data.form.location === '' && post.data.form.latitude === '', '清除位置失败');
post.chooseLocation();
const postWxml = read('pages/post-job/post-job.wxml');
['bindtap="chooseLocation"', 'bindtap="clearLocation"', '{{form.locationName}}'].forEach(token => {
    assert(postWxml.indexOf(token) >= 0, '发布页地图结构缺少：' + token);
});
console.log('POST PAGE OK: 原生选点 + 地址/经纬度回填 + 城市补全 + 清除');

// ---- 3) 发布后职位保存坐标，编辑页可回显并重新选点 ----
post.setData({
    form: Object.assign({}, post.data.form, {
        title: '地图测试岗位', company: '测试企业', salary: '10-20K', city: '深圳市',
        desc: '地图选点测试', location: '深圳市南山区科技园南区', locationName: '深开鸿大厦',
        latitude: 22.5342, longitude: 113.9512
    })
});
await post.handleSubmit();
const saved = d.getMyJobs().filter(j => j.title === '地图测试岗位')[0];
assert(saved, '职位未发布');
assert(saved.latitude === 22.5342 && saved.longitude === 113.9512, '职位未保存经纬度');
assert(saved.locationName === '深开鸿大厦' && saved.location.indexOf('南山区') >= 0, '职位未保存地点文本');

const edit = loadPage('../pages/edit-job/edit-job.js');
edit.onLoad({ id: saved.id });
assert(edit.data.form.latitude === 22.5342 && edit.data.form.locationName === '深开鸿大厦', '编辑页未回显地图位置');
edit.chooseLocation();
assert(edit.data.form.locationName === '深开鸿大厦', '编辑页重新选点失败');
const editWxml = read('pages/edit-job/edit-job.wxml');
assert(editWxml.indexOf('bindtap="chooseLocation"') >= 0 && editWxml.indexOf('bindtap="clearLocation"') >= 0, '编辑页缺少地图选点结构');
console.log('JOB DATA OK: 坐标入库 + 编辑页回显与重选');

// ---- 4) 职位详情地图展示与导航 ----
const detail = loadPage('../pages/job-detail/job-detail.js');
detail.onLoad({ id: saved.id });
assert(detail.data.hasLocation === true && detail.data.showMap === true, '详情页未展示工作地点地图');
assert(detail.data.mapLatitude === 22.5342 && detail.data.mapLongitude === 113.9512, '地图中心坐标不对');
assert(detail.data.mapMarkers.length === 1 && detail.data.mapMarkers[0].name === '深开鸿大厦', '地图标记点不对');
assert(detail.data.locationText.indexOf('深开鸿大厦') >= 0 && detail.data.locationText.indexOf('南山区') >= 0, '地点文案不对');
detail.openMap();
const opened = locationCalls.filter(c => c.latitude === 22.5342 && c.longitude === 113.9512)[0];
assert(opened && opened.address.indexOf('南山区') >= 0, '导航未打开地图');

// 无坐标的历史职位不应渲染地图，避免空地图
const noMapJob = d.getMyJobs().filter(j => !j.latitude && j.location === undefined)[0];
if (noMapJob) {
    const plainDetail = loadPage('../pages/job-detail/job-detail.js');
    plainDetail.onLoad({ id: noMapJob.id });
    assert(plainDetail.data.showMap === false && plainDetail.data.hasLocation === false, '无坐标职位误显示地图');
    const callsBefore = locationCalls.length;
    plainDetail.openMap();
    assert(locationCalls.length === callsBefore, '无坐标时不应打开地图');
}

const detailWxml = read('pages/job-detail/job-detail.wxml');
['<map class="job-map"', 'markers="{{mapMarkers}}"', 'bindtap="openMap"', 'wx:if="{{hasLocation}}"'].forEach(token => {
    assert(detailWxml.indexOf(token) >= 0, '详情页地图结构缺少：' + token);
});
assert(detailWxml.indexOf('?') < 0, '详情页 WXML 不应含三元表达式');
console.log('DETAIL PAGE OK: 地图 + 标记 + 导航 + 无坐标回退');

console.log('ALL PASS: 地图选点、坐标存储、详情展示与导航完成');

}

main().catch(function (e) {
  console.error("FAIL:", e.message);
  process.exit(1);
});
