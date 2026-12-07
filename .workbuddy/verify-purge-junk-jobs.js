// 验证：试用垃圾岗位自动清理 + 本机数据管理页一键清空
const assert = require('assert');

const store = {};
global.wx = {
    getStorageSync: k => store[k] === undefined ? '' : store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete store[k]; },
    showToast: () => {},
    getAccountInfoSync: () => ({ miniProgram: { envVersion: 'develop' } })
};
global.getApp = () => ({});
global.getCurrentPages = () => [];
global.Page = () => {};

const d = require('../utils/data.js');
d.ensureSeed();

// 造几条试用垃圾岗位 + 一条正常岗位（都按「自主发布」发布）
d.loginDemo('u_recruiter');
d.addJob({ id: 'junk_1', title: '1', company: '安阳', salary: '1-1K', city: '安阳', skill: '应用开发', tags: ['应用开发', '自主发布'] });
d.addJob({ id: 'junk_2', title: '斐斐的保', company: '梁颖佳的公司', salary: '0.01-0.02元', city: '深圳', skill: '应用开发', tags: ['应用开发', '自主发布'] });
d.addJob({ id: 'junk_3', title: '奶龙杨思琦', company: '奶龙四起公司', salary: '0.01-1元', city: '深圳', skill: '应用开发', tags: ['应用开发', '自主发布'] });
d.addJob({ id: 'good_1', title: 'OpenHarmony 应用开发工程师', company: '正常科技', salary: '15-25K', city: '深圳', skill: '应用开发', tags: ['ArkTS', '自主发布'] });

assert(d.getJobs().some(j => j.id === 'junk_2'), '垃圾岗位应先存在于本机');
// 标记已由 ensureSeed 写入，先清标记再手动触发一次清理
delete store['hy_junk_job_purged_v1'];
const removed = d.purgeJunkJobs();
assert(removed === 3, '应清理 3 条垃圾岗位，实际 ' + removed);

const after = d.getJobs();
assert(!after.some(j => j.id === 'junk_1' || j.id === 'junk_2' || j.id === 'junk_3'), '垃圾岗位未清除干净');
assert(after.some(j => j.id === 'good_1'), 'v1 不应误删标题/薪资正常的岗位');
assert(d.getJobs().some(j => j.id === 'j001'), '误删了种子岗位');
assert(store['hy_junk_job_purged_v1'] === true, '清理标记未写入');

// 再次调用不应重复清理
assert(d.purgeJunkJobs() === 0, '清理标记失效，出现重复清理');
console.log('PURGE v1 OK: 明显垃圾岗位清理干净，正常/种子岗位保留，标记生效');

// ---- v2：截图里标题/薪资看起来正常、但同为乱填的体验岗位 ----
d.addJob({ id: 'junk_4', title: '找怡慧', company: '怡慧姐的公司', salary: '10-15万', city: '深圳', skill: '测试与质量', tags: ['测试与质量', '自主发布'] });
d.addJob({ id: 'junk_5', title: '血仆', company: '李大坚有限公司', salary: '1-100元', city: '深圳', skill: '应用开发', tags: ['应用开发', '自主发布'] });
d.addJob({ id: 'junk_6', title: '11', company: 'qq', salary: '8-15K', city: '广州', skill: '应用开发', tags: ['应用开发', '自主发布'] });
assert(d.getJobs().some(j => j.id === 'junk_4' && j.isMine === true), 'v2 测试岗位应先存在且带 isMine');
delete store['hy_junk_job_purged_v2'];
const removedV2 = d.purgeExperienceJobs();
assert(removedV2 >= 4, 'v2 应清空全部本机发布岗位（含 good_1/junk_4/5/6），实际 ' + removedV2);
const afterV2 = d.getJobs();
assert(!afterV2.some(j => j.id === 'good_1' || j.id === 'junk_4' || j.id === 'junk_5' || j.id === 'junk_6'), 'v2 未清空本机体验岗位');
// 残留的 isMine 只能是种子岗位（c001 演示投递用），目标体验岗位必须全清
assert(!afterV2.some(j => j.id === 'junk_4' || j.id === 'junk_5' || j.id === 'junk_6'), 'v2 未清空截图中的三个乱填岗位');
assert(afterV2.some(j => j.id === 'j001'), 'v2 误删了种子岗位');
assert(store['hy_junk_job_purged_v2'] === true, 'v2 清理标记未写入');
assert(d.purgeExperienceJobs() === 0, 'v2 清理标记失效，出现重复清理');
// 被清掉的岗位 id 应进入黑名单，防止云端快照把它们又合并回来
const blacklist = store['hy_purged_job_ids_v1'] || {};
assert(blacklist['junk_4'] === true && blacklist['junk_5'] === true && blacklist['junk_6'] === true, '清理过的岗位未进入云端同步黑名单');
console.log('PURGE v2 OK: 标题/薪资正常的乱填体验岗位也清空，种子岗位保留，云端黑名单已记录');

// 一键清空当前账号岗位
const beforeClear = d.getJobs().filter(j => d.isJobOwnedBy(j, d.getCurrentUserId())).length;
assert(beforeClear >= 1, '当前账号应有岗位可清空');
const cleared = d.clearMyJobs();
assert(cleared.ok && cleared.count >= 1, '一键清空失败');
assert(d.getJobs().filter(j => d.isJobOwnedBy(j, d.getCurrentUserId())).length === 0, '一键清空后仍有当前账号岗位');
console.log('CLEAR OK: 一键清空当前账号岗位及关联投递成功');

console.log('\nALL JUNK PURGE CHECKS PASSED');
