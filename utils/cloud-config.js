// 云服务公开配置，来自 workbuddy_cloud_service 的 publicConfig。
// 这些值可随应用源码下发，不含任何权限；权限由服务端按 Origin 与登录态校验。
// enabled: 云端开关。null = 自动（微信开发者工具 develop 环境关闭，避免 SDK 兼容报错；
// 体验版/正式版/WorkBuddy 预览自动开启）。需要强制开/关时改成 true / false 即可。
module.exports = {
    enabled: null,
    endpoint: 'https://mp-api.app.workbuddy.host',
    publishableKey: 'wbpk_ygLpD4v5SRSgXMay54G9ZR_VYS33vEws5Cy69H6mP442mrN7r9sDJKS',
    workBuddyOAuthClientId: 'cb_jq6QyEPkOkJXPcpz0JxS_wbapp_ygLpD4v5SRSgXMay54G9ZR'
};
