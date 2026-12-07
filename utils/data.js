// 鸿云人才 - 数据层
// 本地存储作为缓存保证离线可用，云端数据库负责跨用户共享，双向同步。
// 云端模块是可选的：未构建 npm / 初始化异常时仍能加载数据层，页面保持可用。
let cloudStore;
try {
    cloudStore = require('./cloud-store.js');
} catch (error) {
    const failed = { code: 'CLOUD_UNAVAILABLE', message: '云端模块未就绪' };
    const noop = function () { return Promise.resolve(false); };
    cloudStore = {
        pull: function () {
            return Promise.resolve({ jobs: null, companies: null, applications: null, favorites: null, signedIn: false });
        },
        pushJob: noop,
        deleteJob: noop,
        pushApplication: noop,
        updateApplication: noop,
        addFavorite: noop,
        removeFavorite: noop,
        pushProfile: noop,
        isSignedIn: function () { return Promise.resolve(false); },
        signInWithWechat: function () { return Promise.resolve({ data: null, error: failed }); },
        signOut: function () { return Promise.resolve(false); }
    };
}

const KEY_JOBS = 'hy_jobs_v1';
const KEY_COMPANIES = 'hy_companies_v1';
const KEY_MESSAGES = 'hy_messages_v1';
const KEY_APPLICATIONS = 'hy_applications_v1';
const KEY_PROFILE = 'hy_profile_v1';
const KEY_CHATS = 'hy_chats_v1';
const KEY_ROLE = 'hy_role_v1';
const KEY_ACCOUNTS = 'hy_accounts_v1';
const KEY_CURRENT_USER = 'hy_current_user_v1';
const KEY_MIGRATED = 'hy_migrated_v1';
const KEY_FAVORITES = 'hy_favorites_v1';
const KEY_GREETING = 'hy_greeting_v1';
const KEY_RESUME = 'hy_resume_v1';
const KEY_INTERVIEWS = 'hy_interviews_v1';
const KEY_FEATURE_SEED = 'hy_feature_seed_v2';
const KEY_MY_SKILLS = 'hy_my_skills_v1';
const KEY_NOTIFY = 'hy_notify_settings_v1';
const KEY_CERT = 'hy_cert_v1';
const KEY_COMPANY_PROFILE = 'hy_company_profile_v1';
// 招聘者账号默认对应的企业（seed 中 ownerId 为 u_recruiter 的职位都属于它）
const DEFAULT_COMPANY_ID = 'c001';
const KEY_FEEDBACK = 'hy_feedback_v1';
const KEY_PRIVACY = 'hy_privacy_v1';
// 发布职位草稿：按账号隔离，未发布的表单暂存，下次进入自动回填
const KEY_JOB_DRAFT = 'hy_job_draft_v1';
// 平台侧全量反馈索引：举报处置后台需要跨账号读取，提交时双写
const KEY_FEEDBACK_ALL = 'hy_feedback_all_v1';
// 搜索历史与找职位筛选条件：按账号隔离
const KEY_SEARCH_HISTORY = 'hy_search_history_v1';
const KEY_JOB_FILTER = 'hy_job_filter_v1';
// 种子岗位详细地址升级标记：老用户已缓存的岗位补地址，只跑一次
const KEY_JOB_LOCATION_MIGRATED = 'hy_job_location_migrated_v1';
// 清理试用垃圾岗位标记：只跑一次，避免升级后误删正常发布的新岗位
const KEY_JUNK_JOB_PURGED = 'hy_junk_job_purged_v1';
// 二次清理标记：一次性清空本机发布过的所有体验岗位（含标题/薪资看起来正常的乱填岗位），种子示例岗位保留。
const KEY_JUNK_JOB_PURGED_V2 = 'hy_junk_job_purged_v2';
// 已清理岗位 id 黑名单：防止云端快照把清掉的体验岗位又合并回来（按 id 精确过滤，不误伤新发布岗位）。
const KEY_PURGED_JOB_IDS = 'hy_purged_job_ids_v1';

// 招聘者认证信息：营业执照认证、实名认证、企业资料完整度
const DEFAULT_CERT = {
    companyVerified: false,
    realNameVerified: false,
    personalRecruiter: true,
    companyName: '',
    licenseNo: '',
    realName: '',
    submittedAt: ''
};

// 公司主页资料（招聘者端可编辑）
const DEFAULT_COMPANY_PROFILE = {
    name: '深开鸿',
    logoText: '深',
    logo: '',
    industry: '基础软件 / 开源鸿蒙',
    scale: '500-1000 人',
    address: '广东省深圳市南山区',
    intro: '聚焦 OpenHarmony 生态，提供系统框架、驱动与应用开发的技术平台。',
    photos: [],
    cardName: '',
    cardRole: '招聘负责人',
    contact: ''
};

// 求职者自己选择的技能方向，用于首页推荐与职位匹配；按账号隔离
const MY_SKILL_LIMIT = 6;
const SKILL_DIRECTION_GROUPS = [
    {
        key: 'direction',
        title: '技术方向',
        hint: '决定优先推荐哪一类岗位',
        options: ['系统与框架', '驱动与 BSP', '应用开发', '测试与质量', '生态与工具']
    },
    {
        key: 'stack',
        title: '技能标签',
        hint: '用于匹配职位要求与技能标签',
        options: ['ArkTS', 'C/C++', 'OpenHarmony', 'HarmonyOS', '分布式软总线', 'ArkUI', '元服务', '内核驱动', '自动化测试', 'Flutter', 'React Native']
    }
];

// 消息通知设置：按账号隔离，默认全部开启。关闭某类后不再生成该类消息，避免「设置只是摆设」。
const DEFAULT_NOTIFY = {
    application: true,
    interview: true,
    chat: true,
    system: true,
    recommend: true,
    recruitData: true,
    quiet: false,
    quietStart: '22:00',
    quietEnd: '08:00'
};

// 投递时自动发给企业的第一句话，求职者可在「我的打招呼语」里自定义
const DEFAULT_GREETING = '您好，我对「{职位}」这个岗位很感兴趣，已投递简历，希望能有机会进一步沟通。';
const GREETING_LIMIT = 200;

// 面试邀请状态：招聘者发出 -> 求职者确认 -> 招聘者标记完成
const INTERVIEW_STATUS = {
    pending: '待确认',
    accepted: '已接受',
    declined: '已婉拒',
    completed: '已完成',
    cancelled: '已取消'
};

const INTERVIEW_MODES = ['线上视频', '现场面试', '电话面试'];

// 简历完整度按 8 个维度统计
const RESUME_FIELDS = [
    { key: 'name', label: '姓名' },
    { key: 'intent', label: '求职意向' },
    { key: 'city', label: '意向城市' },
    { key: 'phone', label: '联系电话' },
    { key: 'email', label: '邮箱' },
    { key: 'intro', label: '自我评价' },
    { key: 'skills', label: '技能标签' },
    { key: 'experience', label: '教育/工作/项目经历' }
];

// 演示账号：输入手机号验证码可登录，也可一键体验
const DEMO_ACCOUNTS = [
    { id: 'u_seeker', phone: '13800000001', nickname: '鸿小明', role: 'seeker', source: 'demo' },
    { id: 'u_recruiter', phone: '13900000001', nickname: '深开鸿 HR', role: 'recruiter', source: 'demo' },
    // 平台管理员演示账号：仅用于举报处置后台，普通页面仍按求职者视角展示
    { id: 'u_admin', phone: '13700000001', nickname: '平台管理员', role: 'admin', source: 'demo' }
];

// 投递状态闭环：已投递 -> 已查看 -> 邀请面试 / 不合适
const APP_STATUS = {
    submitted: '已投递 · 等待企业查阅',
    viewed: '已查看 · 企业正在评估',
    interview: '邀请面试 · 请留意消息',
    hired: '已录用 · 恭喜你',
    rejected: '不合适 · 感谢参与'
};

// 招聘者收藏的候选人，按账号隔离
const KEY_FAV_CANDIDATES = 'hy_fav_candidates_v1';

// 注销账号时需要清除的全部按账号隔离的存储键（放在所有 KEY 定义之后）
const SCOPED_KEYS = [
    KEY_PROFILE, KEY_ROLE, KEY_MESSAGES, KEY_CHATS, KEY_FAVORITES,
    KEY_FAV_CANDIDATES, KEY_GREETING, KEY_RESUME, KEY_MY_SKILLS,
    KEY_NOTIFY, KEY_CERT, KEY_COMPANY_PROFILE, KEY_FEEDBACK,
    KEY_JOB_DRAFT, KEY_PRIVACY, KEY_SEARCH_HISTORY, KEY_JOB_FILTER
];

const SEED_JOBS = [
    {
        id: 'j001',
        title: 'OpenHarmony 系统框架工程师',
        companyId: 'c001',
        company: '深开鸿',
        salary: '25-45K',
        city: '深圳',
        type: 'social',
        skill: '系统与框架',
        tags: ['OpenHarmony', 'ArkTS', '系统框架'],
        education: '本科',
        experience: '3-5年',
        headcount: 2,
        desc: '参与 OpenHarmony 系统框架层设计与开发，负责应用框架、窗口管理和多设备协同能力的演进。',
        requirements: '熟悉 C/C++ 或 ArkTS，理解操作系统基本原理，有开源社区贡献经历优先。',
        postedAt: '2026-11-28',
        deadline: '2026-12-31',
        views: 236,
        locationName: '深开鸿·深圳总部',
        location: '广东省深圳市南山区科技园南区科苑南路',
        latitude: 22.5342,
        longitude: 113.9512
    },
    {
        id: 'j002',
        title: 'BSP 驱动开发工程师',
        companyId: 'c002',
        company: '润和软件',
        salary: '20-35K',
        city: '南京',
        type: 'social',
        skill: '驱动与 BSP',
        tags: ['BSP', '内核', '驱动'],
        education: '本科',
        experience: '2-4年',
        headcount: 3,
        desc: '负责 OpenHarmony 在多种芯片平台上的移植适配，完成外设驱动开发与系统稳定性调优。',
        requirements: '熟悉 Linux 内核与设备树，有 ARM 平台驱动开发经验，能阅读英文技术文档。',
        postedAt: '2026-11-26',
        deadline: '2026-12-25',
        views: 189,
        locationName: '润和软件·南京研发中心',
        location: '江苏省南京市雨花台区软件大道168号',
        latitude: 32.0073,
        longitude: 118.7658
    },
    {
        id: 'j003',
        title: 'HarmonyOS 应用开发工程师',
        companyId: 'c003',
        company: '华为终端',
        salary: '30-50K',
        city: '深圳',
        type: 'social',
        skill: '应用开发',
        tags: ['ArkTS', 'Stage模型', '元服务'],
        education: '本科',
        experience: '3年以上',
        headcount: 5,
        desc: '负责鸿蒙原生应用与元服务的架构设计和核心模块开发，打造跨设备一致的用户体验。',
        requirements: '熟练使用 ArkTS 和 ArkUI，熟悉 Stage 模型，有完整应用上架经验优先。',
        postedAt: '2026-11-24',
        deadline: '2026-12-20',
        views: 412,
        locationName: '华为终端·坂田基地',
        location: '广东省深圳市龙岗区坂田华为基地',
        latitude: 22.6395,
        longitude: 114.0597
    },
    {
        id: 'j004',
        title: '校园招聘 | 鸿蒙生态开发工程师',
        companyId: 'c004',
        company: '开放原子开源基金会',
        salary: '15-25K',
        city: '北京',
        type: 'campus',
        skill: '应用开发',
        tags: ['校招', 'OpenHarmony', '开源'],
        education: '应届本科/硕士',
        experience: '经验不限',
        headcount: 8,
        desc: '参与开源鸿蒙生态项目建设，负责开发者工具、示例代码与社区技术内容的开发维护。',
        requirements: '计算机相关专业应届生，有开源项目或技术社区经历，热爱技术写作。',
        postedAt: '2026-11-22',
        deadline: '2026-12-28',
        views: 327,
        locationName: '开放原子开源基金会·北京',
        location: '北京市海淀区中关村软件园',
        latitude: 40.0405,
        longitude: 116.2852
    },
    {
        id: 'j005',
        title: '测试开发工程师（鸿蒙方向）',
        companyId: 'c005',
        company: '软通动力',
        salary: '18-30K',
        city: '武汉',
        type: 'social',
        skill: '测试与质量',
        tags: ['自动化测试', 'HDC', '性能测试'],
        education: '本科',
        experience: '2-4年',
        headcount: 2,
        desc: '搭建 OpenHarmony 应用自动化测试体系，负责兼容性、性能与稳定性专项测试。',
        requirements: '熟悉 Python 或 JavaScript，掌握自动化测试框架，有 HarmonyOS 测试经验优先。',
        postedAt: '2026-11-20',
        deadline: '2026-12-22',
        views: 156,
        locationName: '软通动力·武汉光谷',
        location: '湖北省武汉市东湖高新区光谷大道',
        latitude: 30.4819,
        longitude: 114.4083
    },
    {
        id: 'j006',
        title: '分布式软总线研发工程师',
        companyId: 'c006',
        company: '九联开鸿',
        salary: '28-45K',
        city: '惠州',
        type: 'social',
        skill: '系统与框架',
        tags: ['分布式软总线', 'C++', '设备互联'],
        education: '本科',
        experience: '3-5年',
        headcount: 2,
        desc: '负责分布式软总线的连接、组网与传输能力研发，支撑多设备超级终端场景。',
        requirements: '扎实的 C/C++ 功底，熟悉网络编程与多线程，有分布式系统经验优先。',
        postedAt: '2026-11-18',
        deadline: '2026-12-18',
        views: 203,
        locationName: '九联开鸿·惠州总部',
        location: '广东省惠州市惠城区仲恺高新区',
        latitude: 23.0794,
        longitude: 114.3767
    },
    {
        id: 'j007',
        title: 'ArkTS 应用开发工程师',
        companyId: 'c007',
        company: '中软国际',
        salary: '16-28K',
        city: '长沙',
        type: 'social',
        skill: '应用开发',
        tags: ['ArkTS', 'ArkUI', '原生应用'],
        education: '本科',
        experience: '1-3年',
        headcount: 4,
        desc: '负责鸿蒙原生应用的页面开发与业务模块实现，配合设计团队完成交互体验优化。',
        requirements: '掌握 TypeScript 或 JavaScript，了解声明式 UI，学习能力强。',
        postedAt: '2026-11-16',
        deadline: '2026-12-30',
        views: 268,
        locationName: '中软国际·长沙麓谷',
        location: '湖南省长沙市岳麓区麓谷高新区',
        latitude: 28.1994,
        longitude: 112.9103
    },
    {
        id: 'j008',
        title: '校园招聘 | 驱动内核开发实习生',
        companyId: 'c008',
        company: '诚迈科技',
        salary: '200-300/天',
        city: '南京',
        type: 'campus',
        skill: '驱动与 BSP',
        tags: ['实习', '内核', '校招'],
        education: '在校生',
        experience: '经验不限',
        headcount: 6,
        desc: '参与内核子系统与设备驱动的调试、测试用例编写和文档整理工作。',
        requirements: '计算机或电子相关专业在校生，熟悉 C 语言，每周到岗不少于四天。',
        postedAt: '2026-11-15',
        deadline: '2026-12-15',
        views: 141,
        locationName: '诚迈科技·南京总部',
        location: '江苏省南京市江宁区诚信大道',
        latitude: 31.9576,
        longitude: 118.8421
    },
    {
        id: 'j009',
        title: '鸿蒙生态运营经理',
        companyId: 'c004',
        company: '开放原子开源基金会',
        salary: '18-26K',
        city: '上海',
        type: 'social',
        skill: '生态与工具',
        tags: ['生态运营', '开发者关系', '活动策划'],
        education: '本科',
        experience: '3年以上',
        headcount: 1,
        desc: '负责开源鸿蒙开发者社区运营、技术活动策划与生态合作伙伴对接。',
        requirements: '有技术社区运营经验，能独立组织开发者活动，沟通表达能力优秀。',
        postedAt: '2026-11-12',
        deadline: '2026-12-26',
        views: 98,
        locationName: '开放原子开源基金会·上海',
        location: '上海市浦东新区张江高科技园区',
        latitude: 31.2044,
        longitude: 121.6008
    },
    {
        id: 'j010',
        title: 'OpenHarmony 安全架构师',
        companyId: 'c001',
        company: '深开鸿',
        salary: '40-60K',
        city: '北京',
        type: 'social',
        skill: '驱动与 BSP',
        tags: ['安全架构', '系统安全', 'C++'],
        education: '硕士',
        experience: '5年以上',
        headcount: 1,
        desc: '负责系统安全架构设计、安全能力落地与漏洞治理，构建可信的开源鸿蒙底座。',
        requirements: '熟悉操作系统安全机制与密码学应用，有大型系统安全架构设计经验。',
        postedAt: '2026-11-10',
        deadline: '2026-12-19',
        views: 175,
        locationName: '深开鸿·北京研发中心',
        location: '北京市海淀区上地信息产业基地',
        latitude: 40.0409,
        longitude: 116.2891
    }
];

const SEED_COMPANIES = [
    { id: 'c001', name: '深开鸿', short: '深', industry: '操作系统 / 智能终端', scale: '500-1000人', city: '深圳', desc: '聚焦 OpenHarmony 发行版与行业解决方案，推动开源鸿蒙在千行百业的落地。', source: '企业官网' },
    { id: 'c002', name: '润和软件', short: '润', industry: '软件服务 / 芯片适配', scale: '10000人以上', city: '南京', desc: '国内领先的 OpenHarmony 生态服务商，提供芯片移植、模组与行业发行版方案。', source: '公开年报' },
    { id: 'c003', name: '华为终端', short: '华', industry: '智能终端 / 生态', scale: '10000人以上', city: '深圳', desc: 'HarmonyOS 生态的核心推动者，持续建设原生应用与全场景智慧体验。', source: '企业官网' },
    { id: 'c004', name: '开放原子开源基金会', short: '原', industry: '开源基金会', scale: '公益组织', city: '北京', desc: 'OpenHarmony 等开源项目的托管机构，致力于建设健康的开源软件生态。', source: '基金会官网' },
    { id: 'c005', name: '软通动力', short: '软', industry: '软件与信息技术服务', scale: '10000人以上', city: '北京', desc: '提供端到端的数字化解决方案，在鸿蒙应用开发与测试领域有深厚积累。', source: '公开年报' },
    { id: 'c006', name: '九联开鸿', short: '九', industry: '智能物联 / OTT', scale: '1000-5000人', city: '惠州', desc: '专注智能终端与物联网设备，基于 OpenHarmony 打造全场景互联产品。', source: '企业官网' },
    { id: 'c007', name: '中软国际', short: '中', industry: '软件服务', scale: '10000人以上', city: '北京', desc: '大型软件与信息技术服务企业，为鸿蒙生态提供规模化开发与交付能力。', source: '公开年报' },
    { id: 'c008', name: '诚迈科技', short: '诚', industry: '操作系统 / 智能终端', scale: '5000-10000人', city: '南京', desc: '长期参与操作系统与芯片适配研发，是开源鸿蒙生态的重要参与者。', source: '企业官网' }
];

const SEED_SKILLS = [
    {
        id: 's001',
        name: '系统与框架',
        count: 3,
        color: '#0b6b68',
        icon: '层',
        desc: '系统框架、分布式能力、应用框架层研发',
        clues: ['系统框架开发', '分布式软总线', '窗口与多设备协同']
    },
    {
        id: 's002',
        name: '驱动与 BSP',
        count: 3,
        color: '#157a9c',
        icon: '驱',
        desc: '内核移植、设备驱动、安全架构',
        clues: ['BSP 移植适配', '内核子系统', '安全架构设计']
    },
    {
        id: 's003',
        name: '应用开发',
        count: 3,
        color: '#9a6b32',
        icon: '用',
        desc: 'ArkTS 原生应用、元服务、声明式 UI',
        clues: ['ArkTS 原生应用', '元服务开发', 'ArkUI 界面开发']
    },
    {
        id: 's004',
        name: '测试与质量',
        count: 1,
        color: '#6d5aa8',
        icon: '测',
        desc: '自动化测试、兼容性测试、性能专项',
        clues: ['自动化测试', '兼容性专项', '性能调优']
    },
    {
        id: 's005',
        name: '生态与工具',
        count: 1,
        color: '#3c7d55',
        icon: '生',
        desc: '开发者工具、社区运营、生态合作',
        clues: ['开发者工具链', '社区运营', '生态合作']
    },
    {
        id: 's006',
        name: 'ArkUI 与前端',
        count: 1,
        color: '#b1633c',
        icon: '界',
        desc: '声明式 UI、组件开发与多端界面适配',
        clues: ['ArkUI 组件开发', '声明式 UI', '多端界面适配']
    },
    {
        id: 's007',
        name: 'AI 与算法',
        count: 1,
        color: '#4f6fa8',
        icon: '智',
        desc: '端侧智能、模型推理与算法工程',
        clues: ['端侧 AI 推理', '机器学习算法', '大模型应用']
    },
    {
        id: 's008',
        name: '音视频与图形',
        count: 1,
        color: '#a54c7a',
        icon: '视',
        desc: '音视频编解码、图形渲染与相机能力',
        clues: ['音视频开发', '图形渲染', '图像处理']
    },
    {
        id: 's009',
        name: '物联网与嵌入式',
        count: 1,
        color: '#2f7a6b',
        icon: '物',
        desc: '设备接入、边缘计算与嵌入式开发',
        clues: ['设备接入', '边缘计算', '嵌入式开发']
    },
    {
        id: 's010',
        name: '安全与隐私',
        count: 1,
        color: '#8a5a3b',
        icon: '安',
        desc: '应用安全、权限管控与数据隐私保护',
        clues: ['应用安全', '权限与合规', '数据隐私保护']
    },
    {
        id: 's011',
        name: '后端与云原生',
        count: 1,
        color: '#3f6fa0',
        icon: '云',
        desc: '服务端架构、微服务与云上部署',
        clues: ['服务端架构', '微服务', '云原生部署']
    },
    {
        id: 's012',
        name: '数据与存储',
        count: 1,
        color: '#6a5aa8',
        icon: '数',
        desc: '数据库、数据管道与分布式存储',
        clues: ['数据库开发', '数据管道', '分布式存储']
    },
    {
        id: 's013',
        name: '车机与智能座舱',
        count: 1,
        color: '#3f7c7d',
        icon: '车',
        desc: '车机应用、HMI 与智能座舱生态',
        clues: ['车机应用', 'HMI 开发', '智能座舱']
    },
    {
        id: 's014',
        name: '性能与稳定性',
        count: 1,
        color: '#9c7a3c',
        icon: '稳',
        desc: '启动优化、内存治理与线上稳定性',
        clues: ['性能调优', '内存治理', '稳定性建设']
    },
    {
        id: 's015',
        name: '产品与运营',
        count: 1,
        color: '#7a6c4f',
        icon: '产',
        desc: '产品策划、开发者运营与生态合作',
        clues: ['产品策划', '开发者运营', '生态合作']
    },
    {
        id: 's016',
        name: '其他方向',
        count: 1,
        color: '#71848a',
        icon: '其',
        desc: '未归类的技术岗位与新兴方向',
        clues: ['新兴技术', '综合岗位']
    }
];

const SEED_RECRUITER_MESSAGES = [
    {
        id: 'rmseed_iv001',
        title: '面试邀请已发送',
        tag: '面试',
        type: 'system',
        content: '你已向 鸿小明 发出「OpenHarmony 安全架构师」的面试邀请（12-06 14:30 · 线上视频），等待对方确认。',
        time: '12-02 10:20',
        unread: true
    },
    {
        id: 'rm001',
        title: '收到新投递',
        tag: '投递',
        type: 'system',
        content: '鸿小明 投递了你发布的「OpenHarmony 系统框架工程师」，请及时查阅处理。',
        time: '11-29 14:20',
        unread: true
    },
    {
        id: 'rm002',
        title: '招聘数据提醒',
        tag: '系统',
        type: 'system',
        content: '完善企业资料并积极处理投递，能提升求职者对你的信任度。',
        time: '11-28 09:30',
        unread: false
    }
];

const SEED_RECRUITER_CHATS = [
    {
        id: 'rchat_u_seeker',
        peerId: 'u_seeker',
        peerName: '鸿小明',
        peerShort: '鸿',
        unread: 1,
        updatedAt: '11-29 14:20',
        messages: [
            { id: 'rcm001', from: 'peer', content: '您好，我投递了贵司的系统框架工程师岗位，期待您的回复。', time: '11-29 14:12' }
        ]
    }
];

// 投递记录全局保存（带投递者账号），招聘者按自己发布的职位过滤
const SEED_APPLICATIONS = [
    {
        id: 'aseed002',
        applicantId: 'u_seeker',
        applicantName: '鸿小明',
        jobId: 'j010',
        jobTitle: 'OpenHarmony 安全架构师',
        company: '深开鸿',
        companyId: 'c001',
        ownerId: 'u_recruiter',
        salary: '40-60K',
        appliedAt: '11-30',
        status: 'interview',
        handledAt: '12-02 10:20',
        history: [
            { status: 'submitted', time: '11-30', note: '简历已投递，等待企业查阅' },
            { status: 'viewed', time: '12-01 09:40', note: '企业已查看你的简历' },
            { status: 'interview', time: '12-02 10:20', note: '深开鸿 发出面试邀请：12-06 14:30 · 线上视频', interviewId: 'ivseed001' }
        ]
    },
    {
        id: 'aseed001',
        applicantId: 'u_seeker',
        applicantName: '鸿小明',
        jobId: 'j001',
        jobTitle: 'OpenHarmony 系统框架工程师',
        company: '深开鸿',
        companyId: 'c001',
        ownerId: 'u_recruiter',
        salary: '25-45K',
        appliedAt: '11-29',
        status: 'submitted',
        history: [
            { status: 'submitted', time: '11-29', note: '简历已投递，等待企业查阅' }
        ]
    }
];

// 招聘者候选人演示数据：多位不同候选人、覆盖各种处理状态，打开候选人管理就有内容
const SEED_TALENT_RESUMES = [
    {
        id: 'u_talent_chen',
        name: '陈思远',
        intent: 'ArkTS 应用开发工程师',
        city: '深圳',
        phone: '13900000011',
        email: 'chensiyuan@example.com',
        education: [
            { id: 'tedu01', school: '电子科技大学', major: '软件工程', degree: '本科', period: '2019-2023' }
        ],
        works: [
            { id: 'twork01', company: '某互联网公司', role: '前端开发工程师', period: '2023-至今', desc: '负责 HarmonyOS 元服务页面开发与性能优化。' }
        ],
        projects: [],
        skills: ['ArkTS', 'ArkUI', 'HarmonyOS'],
        intro: '两年 Web 与鸿蒙应用开发经验，熟悉 ArkTS 声明式开发。',
        updatedAt: '12-01 10:00'
    },
    {
        id: 'u_talent_lin',
        name: '林若涵',
        intent: 'OpenHarmony 驱动开发工程师',
        city: '上海',
        phone: '13900000012',
        email: 'linruohan@example.com',
        education: [
            { id: 'tedu02', school: '上海交通大学', major: '电子信息', degree: '硕士', period: '2018-2021' }
        ],
        works: [
            { id: 'twork02', company: '某芯片厂商', role: '内核驱动工程师', period: '2021-至今', desc: '负责 HDF 驱动框架适配与外设驱动开发。' }
        ],
        projects: [],
        skills: ['C/C++', 'OpenHarmony', '内核驱动'],
        intro: '专注 OpenHarmony 内核与驱动方向，有完整设备适配经验。',
        updatedAt: '11-30 16:30'
    },
    {
        id: 'u_talent_zhou',
        name: '周启明',
        intent: '分布式软总线研发工程师',
        city: '杭州',
        phone: '13900000013',
        email: 'zhouqiming@example.com',
        education: [
            { id: 'tedu03', school: '浙江大学', major: '计算机科学与技术', degree: '本科', period: '2017-2021' }
        ],
        works: [
            { id: 'twork03', company: '某通信设备商', role: '系统开发工程师', period: '2021-至今', desc: '参与分布式软总线设备发现与组网能力开发。' }
        ],
        projects: [],
        skills: ['分布式软总线', 'C/C++', 'OpenHarmony'],
        intro: '多年系统开发经验，熟悉跨设备协同与安全通信。',
        updatedAt: '11-28 09:20'
    },
    {
        id: 'u_talent_wu',
        name: '吴佳宁',
        intent: '测试开发工程师（鸿蒙方向）',
        city: '深圳',
        phone: '13900000014',
        email: 'wujianing@example.com',
        education: [
            { id: 'tedu04', school: '华南理工大学', major: '自动化', degree: '本科', period: '2019-2023' }
        ],
        works: [
            { id: 'twork04', company: '某终端厂商', role: '测试开发工程师', period: '2023-至今', desc: '负责鸿蒙应用自动化测试框架与稳定性专项。' }
        ],
        projects: [],
        skills: ['自动化测试', 'ArkTS', 'HarmonyOS'],
        intro: '擅长自动化测试与质量体系建设，熟悉鸿蒙生态。',
        updatedAt: '11-27 14:10'
    },
    {
        id: 'u_talent_he',
        name: '何沐阳',
        intent: 'HarmonyOS 应用开发工程师',
        city: '广州',
        phone: '13900000015',
        email: 'hemuyang@example.com',
        education: [
            { id: 'tedu05', school: '中山大学', major: '计算机科学与技术', degree: '本科', period: '2018-2022' }
        ],
        works: [
            { id: 'twork05', company: '某互联网公司', role: 'HarmonyOS 开发工程师', period: '2022-至今', desc: '负责鸿蒙原生应用与元服务开发。' }
        ],
        projects: [],
        skills: ['HarmonyOS', 'ArkTS', '元服务'],
        intro: '专注鸿蒙原生应用开发，已完成多个元服务上线。',
        updatedAt: '11-24 11:00'
    }
];

const SEED_TALENT_APPLICATIONS = [
    {
        id: 'aseed_talent_01',
        applicantId: 'u_talent_chen',
        applicantName: '陈思远',
        jobId: 'j001',
        jobTitle: 'OpenHarmony 系统框架工程师',
        company: '深开鸿',
        companyId: 'c001',
        ownerId: 'u_recruiter',
        salary: '25-45K',
        appliedAt: '12-02',
        status: 'submitted',
        history: [
            { status: 'submitted', time: '12-02', note: '简历已投递，等待企业查阅' }
        ]
    },
    {
        id: 'aseed_talent_02',
        applicantId: 'u_talent_lin',
        applicantName: '林若涵',
        jobId: 'j010',
        jobTitle: 'OpenHarmony 安全架构师',
        company: '深开鸿',
        companyId: 'c001',
        ownerId: 'u_recruiter',
        salary: '40-60K',
        appliedAt: '12-01',
        status: 'viewed',
        handledAt: '12-01 16:20',
        history: [
            { status: 'submitted', time: '12-01', note: '简历已投递，等待企业查阅' },
            { status: 'viewed', time: '12-01 16:20', note: '企业已查看你的简历' }
        ]
    },
    {
        id: 'aseed_talent_03',
        applicantId: 'u_talent_zhou',
        applicantName: '周启明',
        jobId: 'j001',
        jobTitle: 'OpenHarmony 系统框架工程师',
        company: '深开鸿',
        companyId: 'c001',
        ownerId: 'u_recruiter',
        salary: '25-45K',
        appliedAt: '11-29',
        status: 'interview',
        handledAt: '11-30 10:00',
        history: [
            { status: 'submitted', time: '11-29', note: '简历已投递，等待企业查阅' },
            { status: 'viewed', time: '11-29 15:00', note: '企业已查看你的简历' },
            { status: 'interview', time: '11-30 10:00', note: '企业发出面试邀请' }
        ]
    },
    {
        id: 'aseed_talent_04',
        applicantId: 'u_talent_wu',
        applicantName: '吴佳宁',
        jobId: 'j010',
        jobTitle: 'OpenHarmony 安全架构师',
        company: '深开鸿',
        companyId: 'c001',
        ownerId: 'u_recruiter',
        salary: '40-60K',
        appliedAt: '11-26',
        status: 'rejected',
        handledAt: '11-27 11:00',
        history: [
            { status: 'submitted', time: '11-26', note: '简历已投递，等待企业查阅' },
            { status: 'viewed', time: '11-26 17:00', note: '企业已查看你的简历' },
            { status: 'rejected', time: '11-27 11:00', note: '候选人与岗位方向不太匹配' }
        ]
    },
    {
        id: 'aseed_talent_05',
        applicantId: 'u_talent_he',
        applicantName: '何沐阳',
        jobId: 'j001',
        jobTitle: 'OpenHarmony 系统框架工程师',
        company: '深开鸿',
        companyId: 'c001',
        ownerId: 'u_recruiter',
        salary: '25-45K',
        appliedAt: '11-22',
        status: 'hired',
        handledAt: '11-25 15:30',
        history: [
            { status: 'submitted', time: '11-22', note: '简历已投递，等待企业查阅' },
            { status: 'viewed', time: '11-23 10:00', note: '企业已查看你的简历' },
            { status: 'interview', time: '11-24 09:00', note: '企业发出面试邀请' },
            { status: 'hired', time: '11-25 15:30', note: '恭喜，你已被录用' }
        ]
    }
];

// 演示面试邀请：招聘者已发出，求职者可在「面试日程」里确认
const SEED_INTERVIEWS = [
    {
        id: 'ivseed001',
        applicationId: 'aseed002',
        jobId: 'j010',
        jobTitle: 'OpenHarmony 安全架构师',
        company: '深开鸿',
        salary: '40-60K',
        applicantId: 'u_seeker',
        applicantName: '鸿小明',
        recruiterId: 'u_recruiter',
        recruiterName: '深开鸿 HR',
        date: '2026-12-06',
        time: '14:30',
        mode: '线上视频',
        place: '腾讯会议 · 会议号 882 336 105',
        contact: 'HR 李女士',
        note: '请提前准备系统安全相关项目经历，面试约 45 分钟。',
        status: 'pending',
        createdAt: '12-02 10:20',
        respondedAt: ''
    }
];

// 演示求职者简历：让招聘者能在投递进度里直接看到简历内容
const SEED_RESUME = {
    name: '鸿小明',
    intent: 'OpenHarmony 系统开发工程师',
    city: '深圳',
    phone: '13800000001',
    email: 'hongxiaoming@example.com',
    education: [
        { id: 'edu001', school: '华南理工大学', major: '计算机科学与技术', degree: '本科', period: '2018-2022' }
    ],
    works: [
        { id: 'work001', company: '某智能终端厂商', role: '系统开发工程师', period: '2022-至今', desc: '负责设备侧系统能力适配与跨设备协同模块开发。' }
    ],
    projects: [
        { id: 'proj001', name: '开源鸿蒙设备互联样例', role: '核心开发', period: '2025', desc: '基于分布式软总线实现多设备发现与连接示例，已在社区开源。' }
    ],
    skills: ['OpenHarmony', 'ArkTS', 'C++', '分布式软总线'],
    intro: '专注开源鸿蒙系统方向，熟悉 ArkTS 与系统框架，期待参与有挑战的生态项目。',
    updatedAt: '12-01 09:30'
};

const SEED_MESSAGES = [
    {
        id: 'mseed_iv001',
        title: '面试邀请',
        tag: '面试',
        type: 'interview',
        content: '深开鸿 邀请你参加「OpenHarmony 安全架构师」面试：12-06 14:30 · 线上视频。请到「我的 - 面试日程」确认是否参加。',
        time: '12-02 10:20',
        unread: true,
        interviewId: 'ivseed001',
        jobId: 'j010',
        jobTitle: 'OpenHarmony 安全架构师',
        salary: '40-60K'
    },
    {
        id: 'm001',
        title: '投递通知',
        tag: '系统',
        type: 'system',
        content: '你投递的「OpenHarmony 系统框架工程师」已被企业查看，请留意企业消息。',
        time: '11-29 14:20',
        unread: true
    },
    {
        id: 'm002',
        title: '校园招聘专区',
        tag: '通知',
        type: 'system',
        content: '本周新增 8 个校招岗位，覆盖系统、驱动、应用开发等方向，欢迎查看。',
        time: '11-28 09:30',
        unread: true
    },
    {
        id: 'm003',
        title: '鸿云人才小助手',
        tag: '系统',
        type: 'system',
        content: '完善你的技能标签，可以获得更精准的岗位推荐。',
        time: '11-25 18:06',
        unread: false
    },
    {
        id: 'm004',
        title: '深开鸿',
        tag: '企业',
        type: 'chat',
        chatId: 'chat_c001',
        content: '您好，简历已收到，我们会在三个工作日内反馈，请保持联系。',
        time: '11-29 14:20',
        unread: true
    },
    {
        id: 'm005',
        title: '开放原子开源基金会',
        tag: '企业',
        type: 'chat',
        chatId: 'chat_c004',
        content: '欢迎参加本周的开源鸿蒙开发者线上沙龙，具体议程已发在社区。',
        time: '11-28 10:05',
        unread: false
    }
];

const SEED_CHATS = [
    {
        id: 'chat_c001',
        peerId: 'c001',
        peerName: '深开鸿',
        peerShort: '深',
        unread: 1,
        updatedAt: '11-29 14:20',
        messages: [
            { id: 'cm001', from: 'me', content: '您好，我对贵司的「OpenHarmony 系统框架工程师」岗位很感兴趣，这是我的求职意向。', time: '11-29 14:12' },
            { id: 'cm002', from: 'peer', content: '您好，简历已收到，我们会在三个工作日内反馈，请保持联系。', time: '11-29 14:20' }
        ]
    },
    {
        id: 'chat_c004',
        peerId: 'c004',
        peerName: '开放原子开源基金会',
        peerShort: '原',
        unread: 0,
        updatedAt: '11-28 10:05',
        messages: [
            { id: 'cm003', from: 'peer', content: '你好，看到你关注开源鸿蒙生态，欢迎参加本周的开发者线上沙龙。', time: '11-28 10:02' },
            { id: 'cm004', from: 'me', content: '好的，我会准时参加，谢谢！', time: '11-28 10:05' }
        ]
    }
];

function read(key, fallback) {
    try {
        const value = wx.getStorageSync(key);
        if (value === '' || value === null || value === undefined) {
            return fallback;
        }
        return value;
    } catch (error) {
        return fallback;
    }
}

function write(key, value) {
    try {
        wx.setStorageSync(key, value);
        return true;
    } catch (error) {
        return false;
    }
}

// ========== 账号体系 ==========

function getAccounts() {
    const list = read(KEY_ACCOUNTS, null);
    return Array.isArray(list) ? list : [];
}

function saveAccounts(list) {
    return write(KEY_ACCOUNTS, list);
}

function getCurrentUserId() {
    return read(KEY_CURRENT_USER, '');
}

function isLoggedIn() {
    return getCurrentUserId() !== '';
}

function getCurrentAccount() {
    const id = getCurrentUserId();
    const accounts = getAccounts();
    for (let i = 0; i < accounts.length; i += 1) {
        if (accounts[i].id === id) return accounts[i];
    }
    return null;
}

function getAccountById(id) {
    if (!id) return null;
    const accounts = getAccounts();
    for (let i = 0; i < accounts.length; i += 1) {
        if (accounts[i].id === id) return accounts[i];
    }
    return null;
}

// 平台管理员判定：账号 role 是唯一来源，普通注册流程不会产生 admin
function isCurrentUserAdmin() {
    const account = getCurrentAccount();
    return !!account && account.role === 'admin';
}

// 个人数据按账号隔离：同一个 key 后面拼账号 id
function scoped(key, uid) {
    const id = uid || getCurrentUserId();
    return key + '_' + (id || 'guest');
}

function setCurrentUser(id) {
    return write(KEY_CURRENT_USER, id);
}

function makeAccount(phone, source, role) {
    const account = {
        id: 'u' + Date.now() + Math.floor(Math.random() * 1000),
        phone: phone,
        nickname: source === 'wechat' ? '微信用户' : '鸿云用户',
        role: role === 'recruiter' ? 'recruiter' : 'seeker',
        source: source || 'phone'
    };
    const accounts = getAccounts();
    accounts.push(account);
    saveAccounts(accounts);
    seedUserData(account.id, account.role);
    return account;
}

// 身份在首次注册时确定，之后无论登录页选了什么都沿用原身份，不允许随意切换。
// 登录时只把账号身份同步到当前登录态（scoped KEY_ROLE），不改写账号本身。
function applyRole(account, role) {
    const locked = account.role === 'recruiter' || account.role === 'seeker' || account.role === 'admin' ? account.role : null;
    if (locked) {
        // 管理员账号不能被登录页的「求职者/招聘者」选择改写；
        // 登录态角色仍写 seeker，让普通页面照常可用，管理员身份只由账号 role 判定。
        setRole(locked === 'admin' ? 'seeker' : locked);
        account.role = locked;
        return account;
    }
    // 兼容早期没有 role 字段的账号：按本次选择初始化一次，之后同样锁定。
    const finalRole = role === 'recruiter' ? 'recruiter' : 'seeker';
    const accounts = getAccounts();
    for (let i = 0; i < accounts.length; i += 1) {
        if (accounts[i].id === account.id) accounts[i].role = finalRole;
    }
    saveAccounts(accounts);
    setRole(finalRole);
    account.role = finalRole;
    return account;
}

function loginByPhone(phone, role) {
    const value = (phone || '').trim();
    if (!/^1\d{10}$/.test(value)) return null;
    const accounts = getAccounts();
    for (let i = 0; i < accounts.length; i += 1) {
        if (accounts[i].phone === value) {
            if (accounts[i].banned === true) return null;
            setCurrentUser(accounts[i].id);
            return applyRole(accounts[i], role);
        }
    }
    const account = makeAccount(value, 'phone', role);
    setCurrentUser(account.id);
    return account;
}

function loginByWechat(role) {
    const accounts = getAccounts();
    for (let i = 0; i < accounts.length; i += 1) {
        if (accounts[i].source === 'wechat') {
            if (accounts[i].banned === true) return null;
            setCurrentUser(accounts[i].id);
            return applyRole(accounts[i], role);
        }
    }
    const account = makeAccount('wx-' + Date.now(), 'wechat', role);
    setCurrentUser(account.id);
    return account;
}

function loginDemo(id) {
    const accounts = getAccounts();
    for (let i = 0; i < accounts.length; i += 1) {
        if (accounts[i].id === id) {
            if (accounts[i].banned === true) return null;
            setCurrentUser(accounts[i].id);
            // 与手机号/微信登录保持一致：把账号锁定身份同步到当前登录态，
            // 否则先登录求职者再切招聘者演示账号时，角色会残留为求职者。
            return applyRole(accounts[i], accounts[i].role);
        }
    }
    return null;
}

function logout() {
    return setCurrentUser('');
}

// 注销账号：清除该账号的全部个人数据、其发布的职位与投递，并退出登录。
// 操作不可逆，页面层需二次确认后再调用。
function deleteAccount() {
    const uid = getCurrentUserId();
    if (!uid) return false;

    for (let i = 0; i < SCOPED_KEYS.length; i += 1) {
        try {
            wx.removeStorageSync(scoped(SCOPED_KEYS[i], uid));
        } catch (error) {
            // 单个 key 清理失败不影响其他数据
        }
    }

    const jobs = getJobs();
    const restJobs = [];
    for (let i = 0; i < jobs.length; i += 1) {
        if (jobs[i].ownerId !== uid) restJobs.push(jobs[i]);
    }
    write(KEY_JOBS, restJobs);

    const applications = getApplications();
    const restApplications = [];
    for (let i = 0; i < applications.length; i += 1) {
        if (applications[i].applicantId !== uid) restApplications.push(applications[i]);
    }
    write(KEY_APPLICATIONS, restApplications);

    const allFeedback = read(KEY_FEEDBACK_ALL, []);
    if (Array.isArray(allFeedback)) {
        const restFeedback = [];
        for (let i = 0; i < allFeedback.length; i += 1) {
            if (allFeedback[i].userId !== uid) restFeedback.push(allFeedback[i]);
        }
        write(KEY_FEEDBACK_ALL, restFeedback);
    }

    const accounts = getAccounts();
    const restAccounts = [];
    for (let i = 0; i < accounts.length; i += 1) {
        if (accounts[i].id !== uid) restAccounts.push(accounts[i]);
    }
    saveAccounts(restAccounts);
    setCurrentUser('');
    return true;
}

function requireLogin(redirect) {
    if (isLoggedIn()) return true;
    const url = '/pages/login/login' + (redirect ? '?redirect=' + encodeURIComponent(redirect) : '');
    wx.navigateTo({ url: url });
    return false;
}

function seedUserData(uid, role) {
    if (read(scoped(KEY_PROFILE, uid), null) === null) {
        write(scoped(KEY_PROFILE, uid), { nickname: '', intro: '', avatarPath: '', skills: [] });
    }
    if (read(scoped(KEY_ROLE, uid), null) === null) {
        write(scoped(KEY_ROLE, uid), role === 'recruiter' ? 'recruiter' : 'seeker');
    }
    if (read(scoped(KEY_MESSAGES, uid), null) === null) {
        write(scoped(KEY_MESSAGES, uid), role === 'recruiter' ? SEED_RECRUITER_MESSAGES : SEED_MESSAGES);
    }
    if (read(scoped(KEY_CHATS, uid), null) === null) {
        write(scoped(KEY_CHATS, uid), role === 'recruiter' ? SEED_RECRUITER_CHATS : SEED_CHATS);
    }
    if (read(scoped(KEY_FAVORITES, uid), null) === null) {
        // 演示求职者预置两条收藏，方便直接看到效果
        write(scoped(KEY_FAVORITES, uid), role === 'seeker' ? ['j001', 'j003'] : []);
    }
    if (read(scoped(KEY_MY_SKILLS, uid), null) === null) {
        // 兼容老版本：编辑资料里已经选过的技能自动带入新的「我的技能方向」
        const savedProfile = read(scoped(KEY_PROFILE, uid), null);
        const legacySkills = savedProfile && Array.isArray(savedProfile.skills) ? savedProfile.skills : [];
        const preset = role === 'seeker' && uid === 'u_seeker' && legacySkills.length === 0
            ? ['系统与框架', 'ArkTS']
            : legacySkills;
        write(scoped(KEY_MY_SKILLS, uid), preset);
    }
    if (read(scoped(KEY_NOTIFY, uid), null) === null) {
        write(scoped(KEY_NOTIFY, uid), Object.assign({}, DEFAULT_NOTIFY));
    }
    if (role === 'recruiter') {
        if (read(scoped(KEY_CERT, uid), null) === null) {
            // 演示招聘者：已实名、未做营业执照认证，个人招聘者身份标注开启
            write(scoped(KEY_CERT, uid), {
                companyVerified: false,
                realNameVerified: true,
                personalRecruiter: true,
                companyName: '深开鸿',
                licenseNo: '',
                realName: '王招聘',
                submittedAt: ''
            });
        }
        if (read(scoped(KEY_COMPANY_PROFILE, uid), null) === null) {
            write(scoped(KEY_COMPANY_PROFILE, uid), Object.assign({}, DEFAULT_COMPANY_PROFILE));
        }
    }
}

function migrateLegacy() {
    const uid = 'u_seeker';
    // 旧版本个人数据归入演示求职者账号
    const pairs = [
        [KEY_PROFILE, scoped(KEY_PROFILE, uid)],
        [KEY_ROLE, scoped(KEY_ROLE, uid)],
        [KEY_MESSAGES, scoped(KEY_MESSAGES, uid)],
        [KEY_CHATS, scoped(KEY_CHATS, uid)]
    ];
    for (let i = 0; i < pairs.length; i += 1) {
        const legacy = read(pairs[i][0], null);
        if (legacy !== null && read(pairs[i][1], null) === null) write(pairs[i][1], legacy);
    }
    const apps = read(KEY_APPLICATIONS, null);
    if (Array.isArray(apps)) {
        for (let i = 0; i < apps.length; i += 1) {
            if (!apps[i].applicantId) apps[i].applicantId = uid;
            if (!apps[i].status) apps[i].status = 'submitted';
            if (!apps[i].id) apps[i].id = 'a' + i + Date.now();
        }
        write(KEY_APPLICATIONS, apps);
    }
    const jobs = read(KEY_JOBS, null);
    if (Array.isArray(jobs)) {
        for (let i = 0; i < jobs.length; i += 1) {
            if (jobs[i].isMine && !jobs[i].ownerId) jobs[i].ownerId = uid;
        }
        write(KEY_JOBS, jobs);
    }
    write(KEY_MIGRATED, true);
}

// 老设备升级：给已缓存的种子岗位补上详细地址与地图坐标。
// 只补「没有地址」的种子岗位，不覆盖招聘者自己发布/编辑过的地址；一次性标记避免重复写入。
function migrateSeedJobLocations() {
    if (read(KEY_JOB_LOCATION_MIGRATED, null) !== null) return;
    const jobs = read(KEY_JOBS, null);
    if (Array.isArray(jobs)) {
        const seedMap = {};
        for (let i = 0; i < SEED_JOBS.length; i += 1) {
            seedMap[SEED_JOBS[i].id] = SEED_JOBS[i];
        }
        let changed = false;
        for (let i = 0; i < jobs.length; i += 1) {
            const job = jobs[i];
            const seed = job && job.id ? seedMap[job.id] : null;
            // 只补种子岗位中完全没有坐标和文字地址的；已有地址（含用户编辑）一律保留
            if (seed && !job.latitude && !job.longitude && !job.location) {
                job.locationName = seed.locationName;
                job.location = seed.location;
                job.latitude = seed.latitude;
                job.longitude = seed.longitude;
                changed = true;
            }
        }
        if (changed) write(KEY_JOBS, jobs);
    }
    write(KEY_JOB_LOCATION_MIGRATED, true);
}

function ensureSeed() {
    if (read(KEY_JOBS, null) === null) {
        // 演示招聘账号默认拥有深开鸿的两个职位，便于演示「收到的投递」
        const jobs = SEED_JOBS.map(function (job) {
            if (job.companyId === 'c001') {
                job.ownerId = 'u_recruiter';
                job.isMine = true;
            }
            return job;
        });
        write(KEY_JOBS, jobs);
    }
    if (read(KEY_COMPANIES, null) === null) write(KEY_COMPANIES, SEED_COMPANIES);
    if (read(KEY_ACCOUNTS, null) === null) {
        write(KEY_ACCOUNTS, DEMO_ACCOUNTS.map(function (acc) { return Object.assign({}, acc); }));
    } else {
        // 老设备升级：按 id 补齐缺失的演示账号（尤其平台管理员），不覆盖用户已有账号数据。
        // 否则旧设备已有两个演示账号时，新加的管理员账号永远不会写入，登录页点它会提示不可用。
        const currentAccounts = getAccounts();
        const ids = [];
        for (let i = 0; i < currentAccounts.length; i += 1) ids.push(currentAccounts[i].id);
        const missing = [];
        for (let i = 0; i < DEMO_ACCOUNTS.length; i += 1) {
            if (ids.indexOf(DEMO_ACCOUNTS[i].id) < 0) missing.push(Object.assign({}, DEMO_ACCOUNTS[i]));
        }
        if (missing.length > 0) write(KEY_ACCOUNTS, currentAccounts.concat(missing));
    }
    if (read(KEY_APPLICATIONS, null) === null) {
        write(KEY_APPLICATIONS, SEED_APPLICATIONS.concat(SEED_TALENT_APPLICATIONS));
    }
    if (read(KEY_INTERVIEWS, null) === null) write(KEY_INTERVIEWS, SEED_INTERVIEWS);
    if (read(KEY_MIGRATED, null) === null) migrateLegacy();
    migrateSeedJobLocations();
    const accounts = getAccounts();
    for (let i = 0; i < accounts.length; i += 1) {
        seedUserData(accounts[i].id, accounts[i].role);
    }
    ensureFeatureSeed();
    purgeJunkJobs();
    purgeExperienceJobs();
}

// 识别体验时乱填的垃圾岗位：仅针对「自主发布」且命中异常特征（标题纯数字 / 薪资 0.01 元级 / 薪资形如 1-1K）。
// 带标记只执行一次，升级后自动清理老设备上的试用数据，不误伤正常发布的岗位。
function isJunkJob(job) {
    if (!job) return false;
    const tags = Array.isArray(job.tags) ? job.tags : [];
    const selfPosted = tags.indexOf('自主发布') >= 0 || !!job.ownerId;
    if (!selfPosted) return false;
    const title = String(job.title || '').trim();
    const salary = String(job.salary || '');
    if (/^\d+$/.test(title)) return true;
    if (/0\.0\d/.test(salary)) return true;
    if (/^0\.?0*\d?\s*[-~至]\s*\d+\s*元?$/.test(salary) && parseFloat(salary) < 1) return true;
    return false;
}

// 把清掉的岗位 id 记入黑名单，云端同步时据此过滤，避免被重新合并回来。
function markPurgedJobIds(ids) {
    const keys = Object.keys(ids);
    if (keys.length === 0) return;
    const blacklist = read(KEY_PURGED_JOB_IDS, {});
    const list = (blacklist && typeof blacklist === 'object') ? blacklist : {};
    for (let i = 0; i < keys.length; i += 1) list[keys[i]] = true;
    write(KEY_PURGED_JOB_IDS, list);
}

function purgeJunkJobs() {
    if (read(KEY_JUNK_JOB_PURGED, null) !== null) return 0;
    const jobs = getJobs();
    const junkIds = {};
    const left = [];
    for (let i = 0; i < jobs.length; i += 1) {
        if (isJunkJob(jobs[i])) junkIds[jobs[i].id] = true;
        else left.push(jobs[i]);
    }
    const count = Object.keys(junkIds).length;
    if (count > 0) {
        write(KEY_JOBS, left);
        markPurgedJobIds(junkIds);
        // 同步清掉关联投递，避免留下打不开的记录
        const applications = getApplications();
        const leftApps = [];
        for (let i = 0; i < applications.length; i += 1) {
            if (!junkIds[applications[i].jobId]) leftApps.push(applications[i]);
        }
        write(KEY_APPLICATIONS, leftApps);
    }
    write(KEY_JUNK_JOB_PURGED, true);
    return count;
}

// 二次清理：一次性清空本机发布过的全部体验岗位。
// v1 只认「标题纯数字 / 0.01 元级薪资」，漏掉了标题像真的、薪资正常的乱填岗位（如「找怡慧」「血仆」）。
// 这些岗位都带 isMine=true（本机自主发布），种子示例岗位没有该字段，据此可精确区分、不误伤。
// 带独立标记只执行一次；以后正常发布的新岗位不受影响。
function purgeExperienceJobs() {
    if (read(KEY_JUNK_JOB_PURGED_V2, null) !== null) return 0;
    // 种子岗位中 c001 的两条为演示「收到的投递」也带了 isMine=true，必须用种子 id 白名单排除。
    const seedIds = {};
    for (let i = 0; i < SEED_JOBS.length; i += 1) seedIds[SEED_JOBS[i].id] = true;
    const jobs = getJobs();
    const ids = {};
    const left = [];
    for (let i = 0; i < jobs.length; i += 1) {
        const job = jobs[i];
        if (job && job.isMine === true && !seedIds[job.id]) ids[job.id] = true;
        else left.push(job);
    }
    const count = Object.keys(ids).length;
    if (count > 0) {
        write(KEY_JOBS, left);
        markPurgedJobIds(ids);
        const applications = getApplications();
        const leftApps = [];
        for (let i = 0; i < applications.length; i += 1) {
            if (!ids[applications[i].jobId]) leftApps.push(applications[i]);
        }
        write(KEY_APPLICATIONS, leftApps);
    }
    write(KEY_JUNK_JOB_PURGED_V2, true);
    return count;
}

// 手动批量清空：删除当前账号发布的全部岗位及关联投递（本机数据管理页调用）
function clearMyJobs() {
    if (!isLoggedIn()) return { ok: false, reason: 'not_logged_in' };
    let env = 'develop';
    try {
        const info = wx.getAccountInfoSync();
        env = info && info.miniProgram ? info.miniProgram.envVersion : 'develop';
    } catch (error) {
        env = 'develop';
    }
    if (env === 'release') return { ok: false, reason: 'not_allowed' };
    const uid = getCurrentUserId();
    const jobs = getJobs();
    const ids = {};
    const left = [];
    for (let i = 0; i < jobs.length; i += 1) {
        if (isJobOwnedBy(jobs[i], uid)) ids[jobs[i].id] = true;
        else left.push(jobs[i]);
    }
    const count = Object.keys(ids).length;
    if (count === 0) return { ok: true, count: 0 };
    write(KEY_JOBS, left);
    const applications = getApplications();
    const leftApps = [];
    for (let i = 0; i < applications.length; i += 1) {
        if (!ids[applications[i].jobId]) leftApps.push(applications[i]);
    }
    write(KEY_APPLICATIONS, leftApps);
    return { ok: true, count: count };
}

// 老设备升级：补齐演示投递、演示面试邀请与演示简历，保证新功能一打开就有内容。
// 用一次性标记控制，避免每次启动重复插入。
function ensureFeatureSeed() {
    if (read(KEY_FEATURE_SEED, null) !== null) return;
    const demoUid = 'u_seeker';

    if (read(scoped(KEY_RESUME, demoUid), null) === null) {
        write(scoped(KEY_RESUME, demoUid), SEED_RESUME);
    }
    // 多位候选人简历：招聘者候选人页一打开就能看到完整的简历摘要
    for (let i = 0; i < SEED_TALENT_RESUMES.length; i += 1) {
        const talent = SEED_TALENT_RESUMES[i];
        if (read(scoped(KEY_RESUME, talent.id), null) === null) {
            write(scoped(KEY_RESUME, talent.id), talent);
        }
    }

    const applications = read(KEY_APPLICATIONS, []);
    let hasDemoApp = false;
    for (let i = 0; i < applications.length; i += 1) {
        if (applications[i].id === 'aseed002') hasDemoApp = true;
    }
    if (!hasDemoApp) {
        applications.unshift(clonePlain(SEED_APPLICATIONS[0]));
    }
    // 老设备补齐候选人投递，避免候选人页只有一堆 0
    for (let i = 0; i < SEED_TALENT_APPLICATIONS.length; i += 1) {
        const talentApp = SEED_TALENT_APPLICATIONS[i];
        let exists = false;
        for (let k = 0; k < applications.length; k += 1) {
            if (applications[k].id === talentApp.id) exists = true;
        }
        if (!exists) applications.push(clonePlain(talentApp));
    }
    write(KEY_APPLICATIONS, applications);

    const interviews = read(KEY_INTERVIEWS, []);
    let hasDemoInterview = false;
    for (let i = 0; i < interviews.length; i += 1) {
        if (interviews[i].id === 'ivseed001') hasDemoInterview = true;
    }
    if (!hasDemoInterview) {
        interviews.unshift(clonePlain(SEED_INTERVIEWS[0]));
        write(KEY_INTERVIEWS, interviews);
    }

    const seekerMessages = read(scoped(KEY_MESSAGES, demoUid), []);
    let hasDemoMessage = false;
    for (let i = 0; i < seekerMessages.length; i += 1) {
        if (seekerMessages[i].id === 'mseed_iv001') hasDemoMessage = true;
    }
    if (!hasDemoMessage) {
        seekerMessages.unshift({
            id: 'mseed_iv001',
            title: '面试邀请',
            tag: '面试',
            type: 'interview',
            content: '深开鸿 邀请你参加「OpenHarmony 安全架构师」面试：12-06 14:30 · 线上视频。请到「我的 - 面试日程」确认是否参加。',
            time: '12-02 10:20',
            unread: true,
            interviewId: 'ivseed001',
            jobId: 'j010',
            jobTitle: 'OpenHarmony 安全架构师',
            salary: '40-60K'
        });
        write(scoped(KEY_MESSAGES, demoUid), seekerMessages);
    }
    write(KEY_FEATURE_SEED, true);
}

function clonePlain(value) {
    return JSON.parse(JSON.stringify(value));
}

// 把云端快照合并进本地缓存：云端为准，但保留本地尚未上传的记录。
function applyCloudSnapshot(snapshot) {
    if (!snapshot) return false;
    let changed = false;
    if (Array.isArray(snapshot.jobs) && snapshot.jobs.length > 0) {
        // 过滤掉已被本地清理过的岗位，防止云端旧快照把它们又合并回来。
        const blacklist = read(KEY_PURGED_JOB_IDS, {});
        const remoteJobs = (blacklist && typeof blacklist === 'object')
            ? snapshot.jobs.filter(function (j) { return !j || !blacklist[j.id]; })
            : snapshot.jobs;
        const merged = mergeById(read(KEY_JOBS, []), remoteJobs);
        write(KEY_JOBS, merged);
        changed = true;
    }
    if (Array.isArray(snapshot.companies) && snapshot.companies.length > 0) {
        write(KEY_COMPANIES, snapshot.companies);
        changed = true;
    }
    if (Array.isArray(snapshot.applications) && snapshot.applications.length > 0) {
        const merged = mergeById(read(KEY_APPLICATIONS, []), snapshot.applications);
        write(KEY_APPLICATIONS, merged);
        changed = true;
    }
    if (Array.isArray(snapshot.favorites)) {
        // 云端收藏为空时不覆盖本地，避免未登录状态误清空
        if (snapshot.favorites.length > 0 || snapshot.signedIn) {
            write(scoped(KEY_FAVORITES), snapshot.favorites);
            changed = true;
        }
    }
    return changed;
}

function mergeById(local, remote) {
    const map = {};
    const result = [];
    let i;
    for (i = 0; i < local.length; i += 1) map[local[i].id] = local[i];
    for (i = 0; i < remote.length; i += 1) map[remote[i].id] = remote[i];
    for (const key in map) {
        if (Object.prototype.hasOwnProperty.call(map, key)) result.push(map[key]);
    }
    return result;
}

// 启动时调用：本地种子先落地，再异步拉云端覆盖，页面通过 onShow 重新读取缓存。
function syncFromCloud() {
    return cloudStore.pull().then(function (snapshot) {
        const changed = applyCloudSnapshot(snapshot);
        return { changed: changed, snapshot: snapshot };
    }).catch(function () {
        return { changed: false, snapshot: null };
    });
}

function getJobs() {
    return read(KEY_JOBS, []);
}

// 公开职位：已下架的职位不再出现在首页、搜索、找职位、技能选岗与企业页
function getVisibleJobs() {
    const jobs = getJobs();
    const visible = [];
    for (let i = 0; i < jobs.length; i += 1) {
        if (jobs[i].status !== 'offline') visible.push(jobs[i]);
    }
    return visible;
}

// 职位归属统一判断：新发布的职位按 ownerId；演示种子职位按 isMine。
// 之前列表/收到投递用 isMine，操作却只比 ownerId，导致演示账号点「标记已查看」报操作失败。
function isJobOwnedBy(job, uid) {
    if (!job || !uid) return false;
    if (job.ownerId === uid) return true;
    // 演示种子 Jobs 固定挂在 u_recruiter 名下；其他招聘者账号在演示环境也可代管，
    // 但求职者账号绝不能借 isMine 越权修改职位。
    return job.isMine === true && job.ownerId === 'u_recruiter' && getRole() === 'recruiter';
}

// 招聘者自己的职位（含已下架），用于职位管理
function getMyJobs() {
    const uid = getCurrentUserId();
    const jobs = getJobs();
    const mine = [];
    for (let i = 0; i < jobs.length; i += 1) {
        if (isJobOwnedBy(jobs[i], uid)) mine.push(jobs[i]);
    }
    return mine;
}

function getJobApplicantCount(jobId) {
    const applications = getApplications();
    let count = 0;
    for (let i = 0; i < applications.length; i += 1) {
        if (applications[i].jobId === jobId) count += 1;
    }
    return count;
}

// 只有职位发布人能编辑
function updateJob(id, patch) {
    const jobs = getJobs();
    const uid = getCurrentUserId();
    let target = null;
    for (let i = 0; i < jobs.length; i += 1) {
        if (jobs[i].id === id) target = jobs[i];
    }
    if (!isJobOwnedBy(target, uid)) return false;
    const allowed = ['title', 'company', 'salary', 'city', 'skill', 'desc', 'type', 'education', 'experience', 'tags',
        'headcount', 'deadline', 'settlement', 'contact', 'contactWay', 'welfare', 'location', 'category',
        'locationName', 'latitude', 'longitude'];
    const input = patch || {};
    for (let i = 0; i < allowed.length; i += 1) {
        const key = allowed[i];
        if (input[key] !== undefined) target[key] = input[key];
    }
    if (Array.isArray(input.tags) && input.tags.length === 0) {
        target.tags = [target.skill || '自主发布'];
    }
    target.updatedAt = formatNow();
    return write(KEY_JOBS, jobs);
}

// 下架 / 重新上架。下架是可逆操作，职位与投递记录都保留
function setJobStatus(id, status) {
    if (status !== 'online' && status !== 'offline') return false;
    const jobs = getJobs();
    const uid = getCurrentUserId();
    let target = null;
    for (let i = 0; i < jobs.length; i += 1) {
        if (jobs[i].id === id) target = jobs[i];
    }
    if (!isJobOwnedBy(target, uid)) return false;
    target.status = status;
    target.statusAt = formatNow();
    return write(KEY_JOBS, jobs);
}

// 删除职位：仅发布人可删；已有投递的职位不允许直接删，先下架避免投递记录失去关联。
// 返回 { ok, reason }，页面据此给出准确提示。
function deleteJob(id) {
    const jobs = getJobs();
    const uid = getCurrentUserId();
    let target = null;
    for (let i = 0; i < jobs.length; i += 1) {
        if (jobs[i].id === id) target = jobs[i];
    }
    if (!isJobOwnedBy(target, uid)) return { ok: false, reason: 'not_owner' };
    const applications = getApplications();
    for (let i = 0; i < applications.length; i += 1) {
        if (applications[i].jobId === id) return { ok: false, reason: 'has_applications' };
    }
    const left = [];
    for (let i = 0; i < jobs.length; i += 1) {
        if (jobs[i].id !== id) left.push(jobs[i]);
    }
    if (!write(KEY_JOBS, left)) return { ok: false, reason: 'write_failed' };
    // 云端删除是尽力而为：未登录 / 预览环境失败也不影响本地删除结果
    if (target.cloudId) cloudStore.deleteJob(target.cloudId);
    else cloudStore.deleteJob(id);
    return { ok: true, reason: '' };
}

// 平台侧下架职位：举报处置后台使用，不受职位归属限制
// 本机演示数据管理：忘记账号时可在登录页清理自己发布的岗位。
// 仅开发/体验版可用，正式版（release）直接拒绝，避免成为越权删除漏洞。
function adminDeleteJob(id) {
    if (!id) return { ok: false, reason: 'invalid' };
    let env = 'develop';
    try {
        const info = wx.getAccountInfoSync();
        env = info && info.miniProgram ? info.miniProgram.envVersion : 'develop';
    } catch (error) {
        env = 'develop';
    }
    if (env === 'release') return { ok: false, reason: 'not_allowed' };

    const jobs = getJobs();
    let target = null;
    for (let i = 0; i < jobs.length; i += 1) {
        if (jobs[i].id === id) target = jobs[i];
    }
    if (!target) return { ok: false, reason: 'not_found' };

    const left = [];
    for (let i = 0; i < jobs.length; i += 1) {
        if (jobs[i].id !== id) left.push(jobs[i]);
    }
    if (!write(KEY_JOBS, left)) return { ok: false, reason: 'write_failed' };

    // 同步清掉这条职位下的投递，避免留下打不开的投递记录
    const applications = getApplications();
    const leftApps = [];
    for (let i = 0; i < applications.length; i += 1) {
        if (applications[i].jobId !== id) leftApps.push(applications[i]);
    }
    write(KEY_APPLICATIONS, leftApps);

    if (target.cloudId) cloudStore.deleteJob(target.cloudId);
    else cloudStore.deleteJob(id);
    return { ok: true, reason: '' };
}

function adminSetJobStatus(id, status) {
    if (!id) return false;
    const jobs = getJobs();
    for (let i = 0; i < jobs.length; i += 1) {
        if (jobs[i].id === id) {
            jobs[i].status = status;
            jobs[i].statusAt = formatNow();
            return write(KEY_JOBS, jobs);
        }
    }
    return false;
}

function getJobStatusText(job) {
    return job && job.status === 'offline' ? '已下架' : '在招中';
}

function getJob(id) {
    const jobs = getJobs();
    for (let i = 0; i < jobs.length; i += 1) {
        if (jobs[i].id === id) return jobs[i];
    }
    return null;
}

function addJob(job) {
    const jobs = getJobs();
    job.ownerId = getCurrentUserId();
    job.isMine = true;
    if (!job.status) job.status = 'online';
    jobs.unshift(job);
    const saved = write(KEY_JOBS, jobs);
    if (saved) cloudStore.pushJob(job);
    return saved;
}

// ===== 岗位收藏（按账号隔离）=====
// 招聘者收藏候选人（按账号隔离，存 applicantId）
function getFavoriteCandidateIds() {
    const ids = read(scoped(KEY_FAV_CANDIDATES), []);
    return Array.isArray(ids) ? ids : [];
}

function isFavoriteJob(applicantId) {
    return getFavoriteCandidateIds().indexOf(applicantId) >= 0;
}

function toggleCandidateFavorite(applicantId) {
    if (!applicantId || !isLoggedIn()) return null;
    const ids = getFavoriteCandidateIds();
    const index = ids.indexOf(applicantId);
    if (index >= 0) ids.splice(index, 1);
    else ids.push(applicantId);
    write(scoped(KEY_FAV_CANDIDATES), ids);
    return index < 0;
}

function getFavoriteIds() {
    const ids = read(scoped(KEY_FAVORITES), []);
    return Array.isArray(ids) ? ids : [];
}

function isFavorite(jobId) {
    const ids = getFavoriteIds();
    return ids.indexOf(jobId) >= 0;
}

// 返回切换后的状态：true=已收藏，false=已取消
function toggleFavorite(jobId) {
    if (!jobId || !isLoggedIn()) return null;
    const ids = getFavoriteIds();
    const index = ids.indexOf(jobId);
    if (index >= 0) {
        ids.splice(index, 1);
        write(scoped(KEY_FAVORITES), ids);
        cloudStore.removeFavorite(jobId);
        return false;
    }
    ids.unshift(jobId);
    write(scoped(KEY_FAVORITES), ids);
    cloudStore.addFavorite(jobId);
    return true;
}

function getFavoriteJobs() {
    const ids = getFavoriteIds();
    const jobs = getJobs();
    const list = [];
    for (let i = 0; i < ids.length; i += 1) {
        for (let k = 0; k < jobs.length; k += 1) {
            if (jobs[k].id === ids[i]) {
                list.push(jobs[k]);
                break;
            }
        }
    }
    return list;
}

function getFavoriteCount() {
    return getFavoriteIds().length;
}

function getCompanies() {
    return read(KEY_COMPANIES, []);
}

function getCompany(id) {
    const companies = getCompanies();
    for (let i = 0; i < companies.length; i += 1) {
        if (companies[i].id === id) return companies[i];
    }
    return null;
}

// 统一的公司 logo 展示数据：有图片用图片，否则回退文字缩写（页面 JS 预计算，WXML 不写判断）
function getCompanyLogoView(company) {
    const source = company || {};
    const logo = typeof source.logo === 'string' ? source.logo : '';
    const text = source.logoText || source.short || (source.name ? source.name.charAt(0) : '企');
    return {
        logoUrl: logo,
        logoText: text,
        hasLogo: logo !== ''
    };
}

// 批量给公司列表预计算 logo 展示字段（WXML 不写判断）
function decorateCompanies(list) {
    const result = [];
    const source = Array.isArray(list) ? list : [];
    for (let i = 0; i < source.length; i += 1) {
        const view = getCompanyLogoView(source[i]);
        result.push(Object.assign({}, source[i], {
            logoUrl: view.logoUrl,
            logoText: view.logoText,
            hasLogo: view.hasLogo
        }));
    }
    return result;
}

// ========== 招聘者认证 / 公司主页 ==========
function getCert() {
    const cert = read(scoped(KEY_CERT), null);
    return cert && typeof cert === 'object' ? Object.assign({}, DEFAULT_CERT, cert) : Object.assign({}, DEFAULT_CERT);
}

function saveCert(patch) {
    const cert = getCert();
    const input = patch || {};
    const keys = ['companyVerified', 'realNameVerified', 'personalRecruiter', 'companyName', 'licenseNo', 'realName', 'submittedAt'];
    for (let i = 0; i < keys.length; i += 1) {
        if (input[keys[i]] !== undefined) cert[keys[i]] = input[keys[i]];
    }
    return write(scoped(KEY_CERT), cert);
}

function getCompanyProfile() {
    const profile = read(scoped(KEY_COMPANY_PROFILE), null);
    return profile && typeof profile === 'object'
        ? Object.assign({}, DEFAULT_COMPANY_PROFILE, profile)
        : Object.assign({}, DEFAULT_COMPANY_PROFILE);
}

// 把招聘者上传的公司 logo 同步到全局企业目录，让求职者端（职位详情 / 企业页 / 列表）也能看到
function syncCompanyLogoToDirectory(profile) {
    const companies = getCompanies();
    for (let i = 0; i < companies.length; i += 1) {
        if (companies[i].id === DEFAULT_COMPANY_ID) {
            companies[i].logo = profile.logo || '';
            companies[i].logoText = profile.logoText || companies[i].short || '';
            write(KEY_COMPANIES, companies);
            return true;
        }
    }
    return false;
}

function saveCompanyProfile(patch) {
    const profile = getCompanyProfile();
    const input = patch || {};
    const keys = ['name', 'logoText', 'logo', 'industry', 'scale', 'address', 'intro', 'photos', 'cardName', 'cardRole', 'contact'];
    for (let i = 0; i < keys.length; i += 1) {
        if (input[keys[i]] !== undefined) profile[keys[i]] = input[keys[i]];
    }
    const saved = write(scoped(KEY_COMPANY_PROFILE), profile);
    if (saved) syncCompanyLogoToDirectory(profile);
    return saved;
}

// 刷新职位：只更新刷新时间与曝光，保持列表原有顺序。
// 之前会把目标职位移到数组首位，导致招聘者点「刷新」后岗位上下跳动。
function refreshJob(id) {
    const jobs = getJobs();
    const uid = getCurrentUserId();
    let target = null;
    for (let i = 0; i < jobs.length; i += 1) {
        if (jobs[i].id === id) target = jobs[i];
    }
    if (!isJobOwnedBy(target, uid)) return { ok: false, reason: 'not_owner' };
    target.refreshedAt = formatNow();
    target.exposure = (target.exposure || target.views || 0) + 20;
    write(KEY_JOBS, jobs);
    return { ok: true };
}

// 复制职位：生成一份「草稿」，不改变原职位
function copyJob(id) {
    const jobs = getJobs();
    const uid = getCurrentUserId();
    let source = null;
    for (let i = 0; i < jobs.length; i += 1) {
        if (jobs[i].id === id) source = jobs[i];
    }
    if (!isJobOwnedBy(source, uid)) return null;
    const copy = Object.assign({}, source);
    copy.id = 'j' + Date.now() + Math.floor(Math.random() * 1000);
    copy.title = source.title + '（副本）';
    copy.status = 'draft';
    copy.exposure = 0;
    copy.views = 0;
    copy.postedAt = '';
    copy.refreshedAt = '';
    copy.createdAt = formatNow();
    jobs.unshift(copy);
    write(KEY_JOBS, jobs);
    return copy;
}

// 职位数据看板：曝光、浏览、沟通、投递
function getJobStats(jobId) {
    const job = getJob(jobId);
    const exposure = job ? (job.exposure !== undefined ? job.exposure : (job.views || 0) + 120) : 0;
    const views = job ? (job.views || 0) : 0;
    const applications = getJobApplicantCount(jobId);
    const chats = getChats().filter(function (chat) {
        return chat && chat.jobTitle && job && chat.jobTitle === job.title;
    }).length;
    return {
        exposure: exposure,
        views: views,
        chats: chats,
        applications: applications
    };
}

// 招聘漏斗汇总（工作台 / 数据统计页复用）
function getRecruitFunnel() {
    const myJobs = getMyJobs();
    let exposure = 0;
    let views = 0;
    let applications = 0;
    let interviews = 0;
    let hired = 0;
    for (let i = 0; i < myJobs.length; i += 1) {
        const s = getJobStats(myJobs[i].id);
        exposure += s.exposure;
        views += s.views;
        applications += s.applications;
    }
    const sent = getSentInterviews();
    interviews = sent.length;
    for (let i = 0; i < sent.length; i += 1) {
        if (sent[i].status === 'accepted' || sent[i].status === 'completed') hired += 1;
    }
    const received = getReceivedApplications();
    for (let i = 0; i < received.length; i += 1) {
        if (received[i].status === 'hired') hired += 1;
    }
    return {
        exposure: exposure,
        views: views,
        chats: getChats().length,
        applications: applications,
        interviews: interviews,
        hired: hired
    };
}

function getSkills() {
    // 返回副本，并让线索数随当前在招职位增长；不改动种子常量本身
    const jobs = typeof getVisibleJobs === 'function' ? getVisibleJobs() : [];
    const result = [];
    for (let i = 0; i < SEED_SKILLS.length; i += 1) {
        const item = Object.assign({}, SEED_SKILLS[i]);
        let count = 0;
        for (let j = 0; j < jobs.length; j += 1) {
            if (jobs[j].skill === item.name) count += 1;
        }
        item.count = Math.max(item.count || 0, count);
        result.push(item);
    }
    return result;
}

// ========== 消息通知设置（按账号隔离，真实作用于消息生成）==========

function getNotificationSettingsFor(uid) {
    const saved = read(scoped(KEY_NOTIFY, uid), {});
    const settings = Object.assign({}, DEFAULT_NOTIFY);
    if (saved && typeof saved === 'object') {
        const keys = Object.keys(DEFAULT_NOTIFY);
        for (let i = 0; i < keys.length; i += 1) {
            const key = keys[i];
            if (typeof saved[key] === typeof DEFAULT_NOTIFY[key]) settings[key] = saved[key];
        }
    }
    return settings;
}

function getNotificationSettings() {
    return getNotificationSettingsFor(getCurrentUserId());
}

function saveNotificationSettings(patch) {
    const current = getNotificationSettings();
    const next = Object.assign({}, current);
    const input = patch || {};
    const boolKeys = ['application', 'interview', 'chat', 'system', 'recommend', 'recruitData', 'quiet'];
    for (let i = 0; i < boolKeys.length; i += 1) {
        const key = boolKeys[i];
        if (typeof input[key] === 'boolean') next[key] = input[key];
    }
    const timeKeys = ['quietStart', 'quietEnd'];
    for (let i = 0; i < timeKeys.length; i += 1) {
        const key = timeKeys[i];
        if (typeof input[key] === 'string' && /^\d{2}:\d{2}$/.test(input[key])) next[key] = input[key];
    }
    return write(scoped(KEY_NOTIFY), next);
}

function isNotifyEnabled(kind, uid) {
    const settings = getNotificationSettingsFor(uid || getCurrentUserId());
    return settings[kind] !== false;
}

// ========== 隐私设置（按账号隔离，真实作用于简历展示）==========
// 求职者隐私：
// contactVisible：投递简历时是否向企业展示手机号/邮箱
// attachmentVisible：是否允许企业在投递进度里查看简历附件
// allowChat：是否允许企业通过「打招呼」主动发起沟通
// showJobIntent：是否向企业展示求职意向
// 招聘者隐私（同样按账号隔离存储）：
// recruiterAllowChat：是否允许求职者主动发起沟通
// recruiterContactVisible：是否向求职者展示招聘者联系方式
// recruiterCompanyVisible：公司资料是否对外展示
const DEFAULT_PRIVACY = {
    contactVisible: true,
    attachmentVisible: true,
    allowChat: true,
    showJobIntent: true,
    recruiterAllowChat: true,
    recruiterContactVisible: true,
    recruiterCompanyVisible: true
};

function getPrivacySettingsFor(uid) {
    const saved = read(scoped(KEY_PRIVACY, uid), {});
    const settings = Object.assign({}, DEFAULT_PRIVACY);
    if (saved && typeof saved === 'object') {
        const keys = Object.keys(DEFAULT_PRIVACY);
        for (let i = 0; i < keys.length; i += 1) {
            const key = keys[i];
            if (typeof saved[key] === 'boolean') settings[key] = saved[key];
        }
    }
    return settings;
}

function getPrivacySettings() {
    return getPrivacySettingsFor(getCurrentUserId());
}

function savePrivacySettings(patch) {
    const current = getPrivacySettings();
    const next = Object.assign({}, current);
    const input = patch || {};
    const keys = Object.keys(DEFAULT_PRIVACY);
    for (let i = 0; i < keys.length; i += 1) {
        if (typeof input[keys[i]] === 'boolean') next[keys[i]] = input[keys[i]];
    }
    return write(scoped(KEY_PRIVACY), next);
}

function isPrivacyEnabled(kind, uid) {
    const settings = getPrivacySettingsFor(uid || getCurrentUserId());
    return settings[kind] !== false;
}

// 企业能否主动向该求职者发起沟通
function canChatWith(uid) {
    return isPrivacyEnabled('allowChat', uid);
}

// 求职者能否主动向该招聘者发起沟通（由招聘者的隐私设置决定）
function canRecruiterBeChatted(uid) {
    return isPrivacyEnabled('recruiterAllowChat', uid);
}

// 招聘者资料/联系方式是否对外可见
function isRecruiterContactVisible(uid) {
    return isPrivacyEnabled('recruiterContactVisible', uid);
}

function isRecruiterCompanyVisible(uid) {
    return isPrivacyEnabled('recruiterCompanyVisible', uid);
}

// 找到某公司岗位的发布者（招聘者 uid）列表。求职者端据此读取对应招聘者的隐私设置。
function getRecruiterIdsForCompany(companyId) {
    if (!companyId) return [];
    const jobs = getJobs();
    const ids = [];
    for (let i = 0; i < jobs.length; i += 1) {
        const job = jobs[i];
        if (job && job.companyId === companyId && job.ownerId && ids.indexOf(job.ownerId) < 0) {
            ids.push(job.ownerId);
        }
    }
    return ids;
}

// 求职者端：某公司是否允许主动联系。只要有一个在招发布者允许即可（种子演示账号为 u_recruiter）。
function canContactCompany(companyId) {
    const ids = getRecruiterIdsForCompany(companyId);
    if (ids.length === 0) return true; // 无归属招聘者的共享企业目录，默认开放
    for (let i = 0; i < ids.length; i += 1) {
        if (isRecruiterContactVisible(ids[i])) return true;
    }
    return false;
}

// 求职者端：某公司资料是否对外展示。
function isCompanyProfileVisible(companyId) {
    const ids = getRecruiterIdsForCompany(companyId);
    if (ids.length === 0) return true;
    for (let i = 0; i < ids.length; i += 1) {
        if (isRecruiterCompanyVisible(ids[i])) return true;
    }
    return false;
}

// 根据消息内容判断通知类别，设置页的开关与这里的类别一一对应
function notifyKindOf(message) {
    if (!message) return 'system';
    if (message.type === 'chat') return 'chat';
    const text = [message.title, message.tag, message.content].join(' ');
    if (message.type === 'interview' || text.indexOf('面试') >= 0) return 'interview';
    // 招聘数据提醒必须先于「投递」判断，否则会被误判成投递进展
    if (text.indexOf('招聘数据') >= 0 || text.indexOf('职位曝光') >= 0 || text.indexOf('曝光量') >= 0) return 'recruitData';
    if (text.indexOf('推荐') >= 0 && text.indexOf('投递') < 0) return 'recommend';
    if (text.indexOf('投递') >= 0 || text.indexOf('进展') >= 0 || text.indexOf('简历') >= 0) return 'application';
    return 'system';
}

// 从文本中提取「」或【】内的名称，用于给消息补全关联职位/企业
function extractQuotedNames(text) {
    const result = [];
    const source = text || '';
    const re = /[「【]([^」】]{1,40})[」】]/g;
    let match = re.exec(source);
    while (match !== null && result.length < 8) {
        if (result.indexOf(match[1]) < 0) result.push(match[1]);
        match = re.exec(source);
    }
    return result;
}

function addUnique(list, value) {
    if (value && list.indexOf(value) < 0) list.push(value);
}

// 推断消息关联的职位标题与企业名。很多消息正文里写了职位名但没有 jobTitle 字段，
// 这里统一补全，让「关联职位 / 关联企业」筛选对每一条消息都生效。
function inferMessageRefs(message) {
    const msg = message || {};
    const jobTitles = [];
    const companyNames = [];
    const text = [msg.title, msg.tag, msg.content].join(' ');
    const quoted = extractQuotedNames(text);
    addUnique(jobTitles, msg.jobTitle);
    addUnique(companyNames, msg.company);

    const jobs = getVisibleJobs();
    let i = 0;
    let j = 0;
    for (i = 0; i < jobs.length; i += 1) {
        const job = jobs[i];
        if (msg.jobId === job.id) addUnique(jobTitles, job.title);
        if (text.indexOf(job.title) >= 0) addUnique(jobTitles, job.title);
        for (j = 0; j < quoted.length; j += 1) {
            const q = quoted[j];
            if (q === job.title || job.title.indexOf(q) >= 0 || q.indexOf(job.title) >= 0) {
                addUnique(jobTitles, job.title);
            }
        }
    }

    const companies = getCompanies();
    for (i = 0; i < companies.length; i += 1) {
        const company = companies[i];
        if (company.name && (text.indexOf(company.name) >= 0 || quoted.indexOf(company.name) >= 0)) {
            addUnique(companyNames, company.name);
        }
    }
    // 聊天消息的对端名字本身就是沟通对象，作为企业/对象筛选依据
    if (msg.type === 'chat' && msg.title) addUnique(companyNames, msg.title);
    // 招聘者的投递/面试通知正文里带候选人姓名，也能作为对象筛选依据
    const objects = getObjectFilterOptions(getRole());
    for (i = 0; i < objects.length; i += 1) {
        if (objects[i] && text.indexOf(objects[i]) >= 0) addUnique(companyNames, objects[i]);
    }
    return { jobTitles: jobTitles, companyNames: companyNames };
}

// 消息筛选的职位选项：求职者看全平台职位 + 自己投递过的职位，招聘者看自己发布的职位
function getJobFilterOptions(role) {
    const source = role === 'recruiter' ? getMyJobs() : getVisibleJobs();
    const titles = [];
    let i = 0;
    for (i = 0; i < source.length; i += 1) {
        addUnique(titles, source[i].title);
    }
    if (role !== 'recruiter') {
        const apps = getMyApplications();
        for (i = 0; i < apps.length; i += 1) {
            addUnique(titles, apps[i].jobTitle);
        }
    }
    return titles;
}

// 消息筛选的企业/沟通对象选项
// 企业目录 + 岗位里填写的公司名：招聘者新发布的岗位可能带目录外公司，
// 也要能立刻在消息筛选里选到，否则筛选面板会滞后于岗位数据。
function getCompanyFilterOptions() {
    const names = [];
    const companies = getCompanies();
    for (let i = 0; i < companies.length; i += 1) {
        addUnique(names, companies[i].name);
    }
    const jobs = getJobs();
    for (let i = 0; i < jobs.length; i += 1) {
        addUnique(names, jobs[i].company);
    }
    return names;
}

// 沟通对象选项：企业 + 聊天对端 + 招聘者的候选人，让两端都能按人/企业筛消息
function getObjectFilterOptions(role) {
    const names = getCompanyFilterOptions();
    const chats = getChats();
    let i = 0;
    for (i = 0; i < chats.length; i += 1) {
        addUnique(names, chats[i].peerName);
    }
    if (role === 'recruiter') {
        const apps = getReceivedApplications();
        for (i = 0; i < apps.length; i += 1) {
            addUnique(names, apps[i].applicantName);
        }
    }
    return names;
}

function padTime(value) {
    return value < 10 ? '0' + value : String(value);
}

function inQuietTime(settings) {
    if (!settings.quiet) return false;
    const start = settings.quietStart;
    const end = settings.quietEnd;
    if (start === end) return false;
    const d = new Date();
    const now = padTime(d.getHours()) + ':' + padTime(d.getMinutes());
    if (start < end) return now >= start && now < end;
    return now >= start || now < end;
}

// 返回 null 表示该类通知被关闭、不写入消息；否则返回处理后的消息（免打扰时静默不红点）
function applyNotifyPolicy(uid, message) {
    const settings = getNotificationSettingsFor(uid);
    const kind = notifyKindOf(message);
    if (settings[kind] === false) return null;
    if (inQuietTime(settings)) {
        message.unread = false;
        message.silent = true;
    }
    return message;
}

function getMessages() {
    return read(scoped(KEY_MESSAGES), []);
}

function addMessage(message) {
    const delivered = applyNotifyPolicy(getCurrentUserId(), message);
    if (!delivered) return true;
    const messages = getMessages();
    messages.unshift(delivered);
    return write(scoped(KEY_MESSAGES), messages);
}

function addMessageTo(uid, message) {
    const delivered = applyNotifyPolicy(uid, message);
    if (!delivered) return true;
    const key = scoped(KEY_MESSAGES, uid);
    const messages = read(key, []);
    messages.unshift(delivered);
    return write(key, messages);
}

function readMessages() {
    const messages = getMessages();
    for (let i = 0; i < messages.length; i += 1) {
        messages[i].unread = false;
    }
    write(scoped(KEY_MESSAGES), messages);
    return messages;
}

// 只把系统通知标已读，不影响沟通消息
function readSystemMessages() {
    const messages = getMessages();
    for (let i = 0; i < messages.length; i += 1) {
        if (messages[i].type !== 'chat') messages[i].unread = false;
    }
    write(scoped(KEY_MESSAGES), messages);
    return messages;
}

// 只把沟通消息及对应会话标已读，不影响系统通知
function readChatMessages() {
    const chats = getChats();
    for (let i = 0; i < chats.length; i += 1) chats[i].unread = 0;
    saveChats(chats);
    const messages = getMessages();
    for (let i = 0; i < messages.length; i += 1) {
        if (messages[i].type === 'chat') messages[i].unread = false;
    }
    write(scoped(KEY_MESSAGES), messages);
    return messages;
}

function readMessage(id) {
    const messages = getMessages();
    for (let i = 0; i < messages.length; i += 1) {
        if (messages[i].id === id) messages[i].unread = false;
    }
    write(scoped(KEY_MESSAGES), messages);
    return messages;
}

function formatNow() {
    const d = new Date();
    const month = d.getMonth() + 1 < 10 ? '0' + (d.getMonth() + 1) : String(d.getMonth() + 1);
    const day = d.getDate() < 10 ? '0' + d.getDate() : String(d.getDate());
    const hour = d.getHours() < 10 ? '0' + d.getHours() : String(d.getHours());
    const minute = d.getMinutes() < 10 ? '0' + d.getMinutes() : String(d.getMinutes());
    return month + '-' + day + ' ' + hour + ':' + minute;
}

function getRole() {
    // 账号注册时身份已锁定，账号自身的 role 是唯一可信来源。
    // 演示/切换账号时 scoped(KEY_ROLE) 可能残留旧身份，先按账号判定，
    // 避免"先登录求职者再切招聘者，界面仍是求职者"的问题。
    const current = getCurrentAccount();
    if (current && (current.role === 'recruiter' || current.role === 'seeker')) {
        return current.role;
    }
    const role = read(scoped(KEY_ROLE), 'seeker');
    return role === 'recruiter' ? 'recruiter' : 'seeker';
}

function setRole(role) {
    return write(scoped(KEY_ROLE), role === 'recruiter' ? 'recruiter' : 'seeker');
}

function getChats() {
    return read(scoped(KEY_CHATS), []);
}

function getChat(id) {
    const chats = getChats();
    for (let i = 0; i < chats.length; i += 1) {
        if (chats[i].id === id) return chats[i];
    }
    return null;
}

function saveChats(chats) {
    return write(scoped(KEY_CHATS), chats);
}

// 演示环境用本机 Storage 模拟 IM：给会话双方各写一份镜像，
// 这样切换账号后对方也能看到同一段聊天与简历卡片。真机正式版应换成真实 IM。
function mirrorChatToPeer(chat, peerId, ownerId, lastItem) {
    if (!chat || !peerId || !ownerId || peerId === ownerId) return;
    const ownerAccount = getAccountById(ownerId);
    const displayName = ownerAccount && ownerAccount.nickname
        ? ownerAccount.nickname
        : (chat.meName || chat.peerName || '联系人');
    const displayShort = displayName.charAt(0) || '联';

    const rawChats = read(scoped(KEY_CHATS, peerId), []);
    const peerChats = Array.isArray(rawChats) ? rawChats : [];
    let peerChat = null;
    for (let i = 0; i < peerChats.length; i += 1) {
        if (peerChats[i].id === chat.id || peerChats[i].peerId === ownerId) {
            peerChat = peerChats[i];
            break;
        }
    }
    if (!peerChat) {
        peerChat = {
            id: chat.id,
            peerId: ownerId,
            peerName: displayName,
            peerShort: displayShort,
            unread: 0,
            updatedAt: chat.updatedAt,
            jobTitle: chat.jobTitle || '',
            salary: chat.salary || '',
            messages: []
        };
        peerChats.unshift(peerChat);
    }
    const mirrored = [];
    const source = Array.isArray(chat.messages) ? chat.messages : [];
    for (let i = 0; i < source.length; i += 1) {
        const item = JSON.parse(JSON.stringify(source[i]));
        item.from = item.from === 'me' ? 'peer' : 'me';
        mirrored.push(item);
    }
    peerChat.messages = mirrored;
    peerChat.updatedAt = chat.updatedAt;
    peerChat.jobTitle = chat.jobTitle || '';
    peerChat.salary = chat.salary || '';
    peerChat.peerName = displayName;
    peerChat.peerShort = displayShort;
    if (lastItem && lastItem.from === 'me') {
        peerChat.unread = (Number(peerChat.unread) || 0) + 1;
    }
    write(scoped(KEY_CHATS, peerId), peerChats);

    const rawMessages = read(scoped(KEY_MESSAGES, peerId), []);
    const peerMessages = Array.isArray(rawMessages) ? rawMessages : [];
    let inbox = null;
    for (let i = 0; i < peerMessages.length; i += 1) {
        if (peerMessages[i].chatId === chat.id) {
            inbox = peerMessages[i];
            break;
        }
    }
    if (!inbox) {
        inbox = {
            id: 'm' + Date.now() + Math.floor(Math.random() * 1000),
            title: displayName,
            tag: ownerAccount && ownerAccount.role === 'recruiter' ? '企业' : '候选人',
            type: 'chat',
            chatId: chat.id,
            jobTitle: chat.jobTitle || '',
            salary: chat.salary || '',
            unread: false
        };
        peerMessages.unshift(inbox);
    }
    if (lastItem) {
        inbox.content = lastItem.content || '';
        inbox.time = lastItem.time || chat.updatedAt;
        const delivered = applyNotifyPolicy(peerId, Object.assign({}, inbox, {
            type: 'chat',
            unread: lastItem.from === 'me'
        }));
        inbox.unread = delivered ? !!delivered.unread : false;
        inbox.silent = delivered ? !!delivered.silent : false;
    }
    write(scoped(KEY_MESSAGES, peerId), peerMessages);
}

function findOrCreateChat(peerId, peerName, peerShort, jobInfo) {
    // 求职者主动联系招聘者时，尊重对方的隐私设置：关闭了「允许求职者主动沟通」则不创建会话。
    // 直接传账号 id 时按账号判断；传 company id（企业页/职位详情）时按该公司关联招聘者判断。
    const me = getCurrentAccount();
    if (me && me.role === 'seeker') {
        const peer = getAccountById(peerId);
        if (peer && peer.role === 'recruiter') {
            if (!canRecruiterBeChatted(peerId)) return null;
        } else {
            // peerId 是企业 id：找该公司岗位的发布者，全部关闭「允许主动沟通」才拦截
            const recruiterIds = getRecruiterIdsForCompany(peerId);
            if (recruiterIds.length > 0) {
                let anyAllowed = false;
                for (let i = 0; i < recruiterIds.length; i += 1) {
                    if (canRecruiterBeChatted(recruiterIds[i])) { anyAllowed = true; break; }
                }
                if (!anyAllowed) return null;
            }
        }
    }
    const chats = getChats();
    for (let i = 0; i < chats.length; i += 1) {
        if (chats[i].peerId === peerId) {
            if (jobInfo && jobInfo.jobTitle && !chats[i].jobTitle) {
                chats[i].jobTitle = jobInfo.jobTitle;
                chats[i].salary = jobInfo.salary || '';
                saveChats(chats);
            }
            return chats[i];
        }
    }
    const chat = {
        id: 'chat_' + Date.now(),
        peerId: peerId,
        peerName: peerName,
        peerShort: peerShort || '企',
        meId: getCurrentUserId(),
        meName: me && me.nickname ? me.nickname : '',
        meShort: me && me.nickname ? me.nickname.charAt(0) : '我',
        unread: 0,
        updatedAt: formatNow(),
        jobTitle: jobInfo && jobInfo.jobTitle ? jobInfo.jobTitle : '',
        salary: jobInfo && jobInfo.salary ? jobInfo.salary : '',
        messages: []
    };
    chats.unshift(chat);
    saveChats(chats);
    mirrorChatToPeer(chat, peerId, getCurrentUserId(), null);
    return chat;
}

function addChatMessage(chatId, message) {
    const chats = getChats();
    let chat = null;
    for (let i = 0; i < chats.length; i += 1) {
        if (chats[i].id === chatId) chat = chats[i];
    }
    if (!chat) return false;

    const item = {
        id: 'cm' + Date.now() + Math.floor(Math.random() * 1000),
        from: message.from === 'peer' ? 'peer' : 'me',
        content: message.content,
        time: formatNow()
    };
    // 允许的卡片字段才写入消息，避免外部调用污染会话结构
    if (message.resumeCard === true && message.resumeSnapshot && typeof message.resumeSnapshot === 'object') {
        item.resumeCard = true;
        item.resumeSnapshot = message.resumeSnapshot;
        item.resumeCardMeta = message.resumeCardMeta || '';
        item.resumeOwnerId = message.resumeOwnerId || getCurrentUserId();
    }
    // 招聘者主动索要简历：求职者可在消息卡片里一键发送
    if (message.resumeRequest === true) item.resumeRequest = true;
    chat.messages.push(item);
    chat.updatedAt = item.time;
    if (item.from === 'peer') chat.unread += 1;
    saveChats(chats);
    mirrorChatToPeer(chat, chat.peerId, getCurrentUserId(), item);

    const messages = getMessages();
    let inbox = null;
    for (let i = 0; i < messages.length; i += 1) {
        if (messages[i].chatId === chatId) inbox = messages[i];
    }
    if (!inbox) {
        inbox = {
            id: 'm' + Date.now(),
            title: chat.peerName,
            tag: '企业',
            type: 'chat',
            chatId: chatId,
            jobTitle: chat.jobTitle || '',
            salary: chat.salary || '',
            unread: false
        };
        messages.unshift(inbox);
    }
    inbox.content = item.content;
    inbox.time = item.time;
    // 沟通通知关闭或处于免打扰时段时，会话仍在，但不再产生未读提醒
    const settings = getNotificationSettings();
    const silent = settings.chat === false || inQuietTime(settings);
    inbox.unread = silent ? false : chat.unread > 0;
    inbox.silent = silent;
    write(scoped(KEY_MESSAGES), messages);
    return item.id;
}

function readChat(chatId) {
    const chats = getChats();
    for (let i = 0; i < chats.length; i += 1) {
        if (chats[i].id === chatId) chats[i].unread = 0;
    }
    saveChats(chats);
    const messages = getMessages();
    for (let i = 0; i < messages.length; i += 1) {
        if (messages[i].chatId === chatId) messages[i].unread = false;
    }
    write(scoped(KEY_MESSAGES), messages);
    return getChat(chatId);
}

function addSystemMessage(title, content, uid, extra) {
    const message = {
        id: 'm' + Date.now() + Math.floor(Math.random() * 1000),
        title: title || '系统通知',
        tag: '系统',
        type: 'system',
        content: content,
        time: formatNow(),
        unread: true
    };
    if (extra && typeof extra === 'object') {
        message.jobId = extra.jobId || '';
        message.jobTitle = extra.jobTitle || '';
        message.salary = extra.salary || '';
    }
    if (uid) return addMessageTo(uid, message);
    return addMessage(message);
}

// ========== 投递与状态闭环 ==========

function getApplications() {
    return read(KEY_APPLICATIONS, []);
}

function getMyApplications() {
    const uid = getCurrentUserId();
    const all = getApplications();
    const mine = [];
    for (let i = 0; i < all.length; i += 1) {
        if (all[i].applicantId === uid) mine.push(all[i]);
    }
    return mine;
}

function getReceivedApplications() {
    const uid = getCurrentUserId();
    const jobs = getJobs();
    const myJobIds = {};
    for (let i = 0; i < jobs.length; i += 1) {
        if (isJobOwnedBy(jobs[i], uid)) myJobIds[jobs[i].id] = true;
    }
    const all = getApplications();
    const received = [];
    for (let i = 0; i < all.length; i += 1) {
        if (myJobIds[all[i].jobId]) received.push(all[i]);
    }
    return received;
}

// 按候选人找最近一份投递：聊天页「查看简历」用，避免拿错会话对象或随便取第一条
function getReceivedApplicationByApplicant(applicantId) {
    if (!applicantId) return null;
    const list = getReceivedApplications();
    for (let i = 0; i < list.length; i += 1) {
        if (list[i].applicantId === applicantId) return list[i];
    }
    return null;
}

// 发布职位草稿：允许只填一半保存，不校验必填项
function saveJobDraft(form) {
    if (!isLoggedIn()) return false;
    return write(scoped(KEY_JOB_DRAFT), {
        form: form && typeof form === 'object' ? form : {},
        savedAt: formatNow()
    });
}

function getJobDraft() {
    return read(scoped(KEY_JOB_DRAFT), null);
}

function clearJobDraft() {
    return write(scoped(KEY_JOB_DRAFT), null);
}

function addApplication(application) {
    const applications = getApplications();
    const account = getCurrentAccount();
    const appliedAt = application.appliedAt || formatNow().slice(0, 5);
    const item = {
        id: 'a' + Date.now() + Math.floor(Math.random() * 1000),
        applicantId: getCurrentUserId(),
        applicantName: account ? account.nickname : '求职者',
        status: 'submitted',
        appliedAt: appliedAt,
        history: [
            { status: 'submitted', time: appliedAt, note: '简历已投递，等待企业查阅' }
        ],
        resumeSnapshot: buildResumeSnapshot()
    };
    const keys = ['jobId', 'jobTitle', 'company', 'companyId', 'ownerId', 'salary'];
    for (let i = 0; i < keys.length; i += 1) {
        item[keys[i]] = application[keys[i]] || '';
    }
    if (!item.ownerId) {
        for (let i = 0; i < SEED_JOBS.length; i += 1) {
            if (SEED_JOBS[i].id === item.jobId && SEED_JOBS[i].ownerId) item.ownerId = SEED_JOBS[i].ownerId;
        }
    }
    applications.unshift(item);
    write(KEY_APPLICATIONS, applications);
    cloudStore.pushApplication(item);

    // 通知发布职位的招聘者
    if (item.ownerId) {
        addMessageTo(item.ownerId, {
            id: 'm' + Date.now(),
            title: '收到新投递',
            tag: '投递',
            type: 'system',
            content: item.applicantName + ' 投递了你发布的「' + item.jobTitle + '」，请及时查阅处理。',
            time: formatNow(),
            unread: true,
            jobId: item.jobId,
            jobTitle: item.jobTitle,
            salary: item.salary
        });
    }
    return item;
}

function hasApplied(jobId) {
    const uid = getCurrentUserId();
    const applications = getApplications();
    for (let i = 0; i < applications.length; i += 1) {
        if (applications[i].jobId === jobId && applications[i].applicantId === uid) return true;
    }
    return false;
}

function updateApplicationStatus(appId, status) {
    const allowed = ['viewed', 'interview', 'rejected', 'hired'];
    if (allowed.indexOf(status) < 0) return false;
    const applications = getApplications();
    let target = null;
    for (let i = 0; i < applications.length; i += 1) {
        if (applications[i].id === appId) target = applications[i];
    }
    if (!target) return false;
    // 只有发布该职位的人能改状态
    const uid = getCurrentUserId();
    const jobs = getJobs();
    let job = null;
    for (let i = 0; i < jobs.length; i += 1) {
        if (jobs[i].id === target.jobId) job = jobs[i];
    }
    if (!isJobOwnedBy(job, uid)) return false;

    target.status = status;
    target.handledAt = formatNow();
    const note = status === 'viewed' ? '企业已查看你的简历'
        : (status === 'interview' ? '企业邀请你参加面试'
            : (status === 'hired' ? '企业已确认录用' : '企业反馈：暂不合适'));
    appendHistory(target, status, note);
    write(KEY_APPLICATIONS, applications);

    const text = status === 'viewed' ? '已查看你的简历'
        : (status === 'interview' ? '邀请你参加面试'
            : (status === 'hired' ? '已确认录用你' : '暂时认为岗位不太合适'));
    let jobSalary = '';
    for (let i = 0; i < jobs.length; i += 1) {
        if (jobs[i].id === target.jobId) jobSalary = jobs[i].salary || '';
    }
    cloudStore.updateApplication(target.cloudId, status, jobSalary);
    const jobExtra = { jobId: target.jobId, jobTitle: target.jobTitle, salary: jobSalary };
    addMessageTo(target.applicantId, {
        id: 'm' + Date.now(),
        title: '投递进展更新',
        tag: '投递',
        type: 'system',
        content: '「' + target.jobTitle + '」' + text + '，请留意企业消息。',
        time: formatNow(),
        unread: true,
        jobId: jobExtra.jobId,
        jobTitle: jobExtra.jobTitle,
        salary: jobExtra.salary
    });
    if (status === 'interview') {
        addSystemMessage('面试邀请', '「' + target.jobTitle + '」的企业邀请你面试，请及时与企业沟通确认时间。', target.applicantId, jobExtra);
    }
    return true;
}

// 撤销录用：误触录用后可回退到录用前状态（有面试记录回面试，否则回到已查看）
function revertApplicationHire(appId) {
    const applications = getApplications();
    let target = null;
    for (let i = 0; i < applications.length; i += 1) {
        if (applications[i].id === appId) target = applications[i];
    }
    if (!target || target.status !== 'hired') return false;
    const uid = getCurrentUserId();
    const jobs = getJobs();
    let owned = false;
    let jobSalary = '';
    for (let i = 0; i < jobs.length; i += 1) {
        if (jobs[i].id === target.jobId) {
            owned = isJobOwnedBy(jobs[i], uid);
            jobSalary = jobs[i].salary || '';
        }
    }
    if (!owned) return false;

    const history = getApplicationHistory(appId);
    let fallback = 'viewed';
    for (let i = 0; i < history.length; i += 1) {
        if (history[i].status === 'interview') { fallback = 'interview'; break; }
    }
    target.status = fallback;
    target.handledAt = formatNow();
    appendHistory(target, fallback, '企业撤销了录用决定，投递已恢复处理中');
    write(KEY_APPLICATIONS, applications);
    cloudStore.updateApplication(target.cloudId, fallback, jobSalary);
    addMessageTo(target.applicantId, {
        id: 'm' + Date.now(),
        title: '投递进展更新',
        tag: '投递',
        type: 'system',
        content: '「' + target.jobTitle + '」企业撤销了录用决定，你的投递已恢复处理中，请留意企业消息。',
        time: formatNow(),
        unread: true,
        jobId: target.jobId,
        jobTitle: target.jobTitle,
        salary: jobSalary
    });
    return true;
}

function getProfile() {
    const profile = read(scoped(KEY_PROFILE), { nickname: '', intro: '', avatarPath: '', skills: [] });
    if (!profile || typeof profile !== 'object') {
        return { nickname: '', intro: '', avatarPath: '', skills: [] };
    }
    return {
        nickname: typeof profile.nickname === 'string' ? profile.nickname : '',
        intro: typeof profile.intro === 'string' ? profile.intro : '',
        avatarPath: typeof profile.avatarPath === 'string' ? profile.avatarPath : '',
        skills: Array.isArray(profile.skills) ? profile.skills : []
    };
}

function saveProfile(profile) {
    const saved = write(scoped(KEY_PROFILE), profile);
    cloudStore.pushProfile(profile, getRole());
    const account = getCurrentAccount();
    if (saved && account && typeof profile.nickname === 'string' && profile.nickname.trim() !== '') {
        const accounts = getAccounts();
        for (let i = 0; i < accounts.length; i += 1) {
            if (accounts[i].id === account.id) accounts[i].nickname = profile.nickname.trim();
        }
        saveAccounts(accounts);
    }
    return saved;
}

// ========== 我的技能方向（求职者自主选择，按账号隔离）==========

function getSkillGroups() {
    return SKILL_DIRECTION_GROUPS;
}

function getAllSkillOptions() {
    const all = [];
    for (let i = 0; i < SKILL_DIRECTION_GROUPS.length; i += 1) {
        const options = SKILL_DIRECTION_GROUPS[i].options;
        for (let k = 0; k < options.length; k += 1) all.push(options[k]);
    }
    return all;
}

function getMySkills() {
    const saved = read(scoped(KEY_MY_SKILLS), null);
    if (Array.isArray(saved)) {
        const list = [];
        for (let i = 0; i < saved.length; i += 1) {
            if (typeof saved[i] === 'string' && saved[i].trim() !== '') list.push(saved[i]);
        }
        return list;
    }
    return getProfile().skills.slice();
}

function saveMySkills(list) {
    if (!Array.isArray(list)) return false;
    const picked = [];
    for (let i = 0; i < list.length; i += 1) {
        const name = typeof list[i] === 'string' ? list[i].trim() : '';
        if (name === '' || picked.indexOf(name) >= 0) continue;
        if (getAllSkillOptions().indexOf(name) < 0) continue;
        picked.push(name);
        if (picked.length >= MY_SKILL_LIMIT) break;
    }
    const saved = write(scoped(KEY_MY_SKILLS), picked);
    if (saved) {
        // 与「编辑个人资料」里的技能标签保持同一份数据，避免两处互相覆盖
        const profile = getProfile();
        profile.skills = picked;
        saveProfile(profile);
    }
    return saved;
}

function getMySkillText() {
    const list = getMySkills();
    return list.length > 0 ? list.join(' · ') : '未选择';
}

// 按已选方向给公开职位打分，返回最匹配的职位（首页推荐区使用）
function getMySkillRecommendations(limit) {
    const selected = getMySkills();
    if (selected.length === 0) return [];
    const jobs = getVisibleJobs();
    const scored = [];
    for (let i = 0; i < jobs.length; i += 1) {
        const job = jobs[i];
        const tags = Array.isArray(job.tags) ? job.tags : [];
        const text = [job.title, job.skill, job.desc].concat(tags).join(' ');
        let score = 0;
        for (let k = 0; k < selected.length; k += 1) {
            if (text.indexOf(selected[k]) >= 0) score += 1;
        }
        if (score === 0) continue;
        scored.push({
            id: job.id,
            title: job.title,
            metaText: job.company + ' · ' + job.city + ' · ' + job.experience,
            salary: job.salary,
            matchText: '匹配 ' + score + ' 个方向',
            score: score
        });
    }
    scored.sort(function (a, b) { return b.score - a.score; });
    const max = typeof limit === 'number' && limit > 0 ? limit : 3;
    return scored.slice(0, max);
}

function getDefaultGreeting() {
    return DEFAULT_GREETING;
}

function getGreeting() {
    const saved = read(scoped(KEY_GREETING), '');
    if (typeof saved !== 'string' || saved.trim() === '') return DEFAULT_GREETING;
    return saved;
}

function saveGreeting(text) {
    const value = typeof text === 'string' ? text.trim().slice(0, GREETING_LIMIT) : '';
    if (value === '') return false;
    return write(scoped(KEY_GREETING), value);
}

// 把模板里的变量替换成当前职位与账号信息
function renderGreeting(template, job) {
    const source = typeof template === 'string' && template.trim() !== '' ? template : DEFAULT_GREETING;
    const info = job || {};
    const profile = getProfile();
    const account = getCurrentAccount();
    const myName = (profile.nickname && profile.nickname.trim())
        || (account && account.nickname)
        || '求职者';
    let text = source;
    text = text.split('{职位}').join(info.title || '该职位');
    text = text.split('{公司}').join(info.company || '贵公司');
    text = text.split('{薪资}').join(info.salary || '');
    text = text.split('{我}').join(myName);
    return text;
}

// ========== 简历中心 ==========

function emptyResume() {
    return {
        name: '', intent: '', city: '', phone: '', email: '', intro: '', updatedAt: '',
        education: [], works: [], projects: [], skills: [], attachments: []
    };
}

// 简历附件：只保存本地持久化路径与元信息，不把文件内容写进 Storage
const RESUME_ATTACH_LIMIT = 5;
const RESUME_ATTACH_MAX_SIZE = 20 * 1024 * 1024;

function normalizeAttachment(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const path = typeof raw.path === 'string' ? raw.path : '';
    if (path === '') return null;
    const name = typeof raw.name === 'string' && raw.name.trim() !== '' ? raw.name.trim() : '简历附件';
    let ext = typeof raw.ext === 'string' ? raw.ext : '';
    if (ext === '') {
        const dot = name.lastIndexOf('.');
        ext = dot > 0 ? name.slice(dot + 1) : '';
    }
    return {
        id: typeof raw.id === 'string' ? raw.id : ('f' + Date.now() + Math.floor(Math.random() * 1000)),
        name: name,
        path: path,
        ext: ext,
        size: typeof raw.size === 'number' && raw.size >= 0 ? raw.size : 0,
        uploadedAt: typeof raw.uploadedAt === 'string' ? raw.uploadedAt : ''
    };
}

function normalizeEntry(entry, fields) {
    const result = { id: entry && entry.id ? String(entry.id) : 'e' + Date.now() + Math.floor(Math.random() * 1000) };
    for (let i = 0; i < fields.length; i += 1) {
        const key = fields[i];
        result[key] = entry && typeof entry[key] === 'string' ? entry[key] : '';
    }
    return result;
}

function normalizeResume(raw) {
    const result = emptyResume();
    if (!raw || typeof raw !== 'object') return result;
    const strings = ['name', 'intent', 'city', 'phone', 'email', 'intro', 'updatedAt'];
    for (let i = 0; i < strings.length; i += 1) {
        if (typeof raw[strings[i]] === 'string') result[strings[i]] = raw[strings[i]];
    }
    const groups = [
        { key: 'education', fields: ['school', 'major', 'degree', 'period'] },
        { key: 'works', fields: ['company', 'role', 'period', 'desc'] },
        { key: 'projects', fields: ['name', 'role', 'period', 'desc'] }
    ];
    for (let i = 0; i < groups.length; i += 1) {
        const source = raw[groups[i].key];
        if (!Array.isArray(source)) continue;
        const list = [];
        for (let k = 0; k < source.length && list.length < 20; k += 1) {
            list.push(normalizeEntry(source[k], groups[i].fields));
        }
        result[groups[i].key] = list;
    }
    if (Array.isArray(raw.skills)) {
        const skills = [];
        for (let i = 0; i < raw.skills.length && skills.length < 30; i += 1) {
            if (typeof raw.skills[i] === 'string' && raw.skills[i].trim() !== '') skills.push(raw.skills[i].trim());
        }
        result.skills = skills;
    }
    if (Array.isArray(raw.attachments)) {
        const attachments = [];
        for (let i = 0; i < raw.attachments.length && attachments.length < RESUME_ATTACH_LIMIT; i += 1) {
            const item = normalizeAttachment(raw.attachments[i]);
            if (item) attachments.push(item);
        }
        result.attachments = attachments;
    }
    return result;
}

// 传 uid 可读取指定账号的简历（招聘者查看候选人简历）
function getResume(uid) {
    return normalizeResume(read(scoped(KEY_RESUME, uid), null));
}

function getResumeByUser(uid) {
    return getResume(uid);
}

function saveResume(resume) {
    if (!isLoggedIn()) return false;
    const value = normalizeResume(resume);
    value.updatedAt = formatNow();
    return write(scoped(KEY_RESUME), value);
}

function getResumeCompleteness(resume) {
    const value = normalizeResume(resume);
    const done = {
        name: value.name.trim() !== '',
        intent: value.intent.trim() !== '',
        city: value.city.trim() !== '',
        phone: value.phone.trim() !== '',
        email: value.email.trim() !== '',
        intro: value.intro.trim() !== '',
        skills: value.skills.length > 0,
        experience: value.education.length + value.works.length + value.projects.length > 0
    };
    const fields = [];
    let filled = 0;
    for (let i = 0; i < RESUME_FIELDS.length; i += 1) {
        const field = RESUME_FIELDS[i];
        if (done[field.key]) filled += 1;
        fields.push({ key: field.key, label: field.label, done: done[field.key] });
    }
    return {
        percent: Math.round(filled / RESUME_FIELDS.length * 100),
        filled: filled,
        total: RESUME_FIELDS.length,
        fields: fields
    };
}

// 投递时把简历快照挂到投递记录上，招聘者无需跨设备也能看到
function buildResumeSnapshot() {
    const resume = getResume();
    const profile = getProfile();
    const account = getCurrentAccount();
    return {
        name: resume.name || profile.nickname || (account ? account.nickname : ''),
        intent: resume.intent,
        city: resume.city,
        phone: resume.phone,
        email: resume.email,
        intro: resume.intro || profile.intro || '',
        skills: resume.skills.length > 0 ? resume.skills.slice() : (profile.skills || []).slice(),
        education: resume.education.slice(0, 3),
        works: resume.works.slice(0, 4),
        projects: resume.projects.slice(0, 4),
        attachments: resume.attachments.slice()
    };
}

// ========== 投递进度时间轴 ==========

function findApplication(appId) {
    const applications = getApplications();
    for (let i = 0; i < applications.length; i += 1) {
        if (applications[i].id === appId) return applications[i];
    }
    return null;
}

function getApplication(appId) {
    return findApplication(appId);
}

function findJobOwner(jobId) {
    const jobs = getJobs();
    for (let i = 0; i < jobs.length; i += 1) {
        if (jobs[i].id === jobId) return jobs[i].ownerId || '';
    }
    return '';
}

function getApplicationHistory(appId) {
    const app = findApplication(appId);
    if (!app) return [];
    if (Array.isArray(app.history) && app.history.length > 0) return app.history.slice();
    // 兼容老数据：按当前状态补一条最小时间轴
    const list = [{ status: 'submitted', time: app.appliedAt || '', note: '简历已投递，等待企业查阅' }];
    if (app.status && app.status !== 'submitted') {
        list.push({ status: app.status, time: app.handledAt || '', note: '企业已更新投递状态' });
    }
    return list;
}

function appendHistory(app, status, note, extra) {
    if (!Array.isArray(app.history)) app.history = [];
    const item = { status: status, time: formatNow(), note: note || '' };
    if (extra && extra.interviewId) item.interviewId = extra.interviewId;
    app.history.push(item);
    return item;
}

function saveApplications(applications) {
    return write(KEY_APPLICATIONS, applications);
}

function findInterviewIdByApp(appId) {
    const interviews = getInterviews();
    for (let i = 0; i < interviews.length; i += 1) {
        if (interviews[i].applicationId === appId && interviews[i].status !== 'cancelled') return interviews[i].id;
    }
    return '';
}

function historyTime(history, status) {
    for (let i = 0; i < history.length; i += 1) {
        if (history[i].status === status) return history[i].time || '';
    }
    return '';
}

function hasHistory(history, status) {
    for (let i = 0; i < history.length; i += 1) {
        if (history[i].status === status) return true;
    }
    return false;
}

// 返回页面可直接渲染的时间轴节点，所有分支都在 JS 里算好
function getApplicationTimeline(appId) {
    const app = findApplication(appId);
    if (!app) return [];
    const history = getApplicationHistory(appId);
    const status = app.status || 'submitted';
    const rejected = status === 'rejected' || hasHistory(history, 'rejected');
    const invited = status === 'interview' || hasHistory(history, 'interview');
    const viewed = status !== 'submitted' || hasHistory(history, 'viewed');
    const interviewId = findInterviewIdByApp(app.id);
    let interviewDesc = '等待企业反馈，进入面试后会在这里提醒';
    if (invited) interviewDesc = '企业已发出面试邀请，请在「面试日程」确认';
    if (rejected && !invited) interviewDesc = '本次投递未进入面试环节';
    let resultDesc = '企业处理投递后会同步结果';
    if (rejected) resultDesc = '企业反馈：暂不合适，可继续投递其他职位';
    else if (invited) resultDesc = '面试进行中，结果将由企业与你沟通';
    return [
        {
            key: 'submitted', title: '简历已投递', desc: '简历已送达企业，等待 HR 查阅',
            time: app.appliedAt || historyTime(history, 'submitted'), state: 'done', showInterview: false
        },
        {
            key: 'viewed', title: '企业已查看', desc: 'HR 正在评估你的简历与匹配度',
            time: historyTime(history, 'viewed'), state: viewed ? 'done' : 'todo', showInterview: false
        },
        {
            key: 'interview', title: '面试邀请', desc: interviewDesc,
            time: historyTime(history, 'interview'), state: invited ? 'done' : (rejected ? 'skipped' : 'todo'),
            showInterview: invited && interviewId !== '', interviewId: interviewId
        },
        {
            key: 'result', title: '结果反馈', desc: resultDesc,
            time: historyTime(history, 'rejected') || historyTime(history, 'completed'),
            state: rejected ? 'done' : (invited ? 'current' : 'todo'), showInterview: false
        }
    ];
}

// 统一的简历视图构造：投递简历与聊天分享简历共用，按查看者身份应用对方的隐私设置
function buildResumeView(source, ownerId, fallbackName) {
    const resume = normalizeResume(source);
    const completeness = getResumeCompleteness(resume);
    const viewerIsRecruiter = getCurrentAccount() && getCurrentAccount().role === 'recruiter';
    const privacy = getPrivacySettingsFor(ownerId || '');
    let phone = resume.phone;
    let email = resume.email;
    let attachments = resume.attachments.slice();
    let intent = resume.intent;
    if (viewerIsRecruiter) {
        if (!privacy.contactVisible) { phone = ''; email = ''; }
        if (!privacy.attachmentVisible) attachments = [];
        if (!privacy.showJobIntent) intent = '';
    }
    const hasContent = resume.name !== '' || intent !== '' || resume.intro !== ''
        || resume.skills.length > 0 || resume.education.length + resume.works.length + resume.projects.length > 0
        || attachments.length > 0;
    return {
        name: resume.name || fallbackName || '求职者',
        intent: intent || '未填写求职意向',
        city: resume.city,
        phone: phone,
        email: email,
        intro: resume.intro,
        skills: resume.skills,
        education: resume.education,
        works: resume.works,
        projects: resume.projects,
        attachments: attachments,
        percent: completeness.percent,
        hasContent: hasContent,
        contactText: [resume.city, phone, email].filter(function (part) { return part !== ''; }).join(' · ')
    };
}

function getApplicationResume(appId) {
    const app = findApplication(appId);
    if (!app) return null;
    const source = app.resumeSnapshot && typeof app.resumeSnapshot === 'object'
        ? app.resumeSnapshot
        : getResumeByUser(app.applicantId);
    return buildResumeView(source, app.applicantId || '', app.applicantName || '求职者');
}

// 求职者在聊天里把简历发给招聘者：简历快照随消息保存，对方点卡片即可查看完整内容
function shareResumeInChat(chatId) {
    if (!isLoggedIn() || !getChat(chatId)) return { ok: false, reason: 'invalid' };
    if (getRole() !== 'seeker') return { ok: false, reason: 'role' };
    const completeness = getResumeCompleteness(getResume());
    if (completeness.filled === 0) return { ok: false, reason: 'empty' };
    const snapshot = buildResumeSnapshot();
    const skills = snapshot.skills.slice(0, 3).join(' · ');
    const content = '【我的简历】' + (snapshot.name || '求职者') + ' · '
        + (snapshot.intent || '求职意向待完善') + (skills ? ' · ' + skills : '');
    const messageId = addChatMessage(chatId, {
        from: 'me',
        content: content,
        resumeCard: true,
        resumeSnapshot: snapshot,
        resumeCardMeta: '完整度 ' + completeness.percent + '% · ' + completeness.filled + ' 项已完善',
        resumeOwnerId: getCurrentUserId()
    });
    if (!messageId) return { ok: false, reason: 'invalid' };
    return { ok: true, messageId: messageId, content: content };
}

function getChatResumeView(chatId, messageId) {
    const chat = getChat(chatId);
    if (!chat || !Array.isArray(chat.messages)) return null;
    for (let i = 0; i < chat.messages.length; i += 1) {
        const msg = chat.messages[i];
        if (msg.id === messageId && msg.resumeCard === true && msg.resumeSnapshot) {
            return buildResumeView(msg.resumeSnapshot, msg.resumeOwnerId || '', '求职者');
        }
    }
    return null;
}

// ========== 客服反馈 / 违规举报 ==========
// 反馈与举报记录按账号隔离，状态由平台处理（演示环境内自动置为待处理）。
const FEEDBACK_CATEGORIES = [
    { key: 'account', type: 'feedback', text: '账号与登录' },
    { key: 'job', type: 'feedback', text: '职位信息' },
    { key: 'application', type: 'feedback', text: '投递与面试' },
    { key: 'message', type: 'feedback', text: '消息与通知' },
    { key: 'suggest', type: 'feedback', text: '功能建议' },
    { key: 'other', type: 'feedback', text: '其他问题' },
    { key: 'fake_job', type: 'report', text: '虚假 / 违规职位' },
    { key: 'illegal_hire', type: 'report', text: '违规招聘行为' },
    { key: 'harass', type: 'report', text: '骚扰 / 辱骂' },
    { key: 'fraud', type: 'report', text: '诈骗 / 收费' },
    { key: 'identity', type: 'report', text: '冒用身份 / 虚假资料' },
    { key: 'report_other', type: 'report', text: '其他违规' }
];

const FEEDBACK_STATUS = {
    pending: '待处理',
    processing: '处理中',
    resolved: '已回复',
    rejected: '已驳回'
};

function getFeedbackCategories(type) {
    const list = [];
    for (let i = 0; i < FEEDBACK_CATEGORIES.length; i += 1) {
        if (!type || FEEDBACK_CATEGORIES[i].type === type) list.push(FEEDBACK_CATEGORIES[i]);
    }
    return list;
}

function getFeedbackCategoryText(key) {
    for (let i = 0; i < FEEDBACK_CATEGORIES.length; i += 1) {
        if (FEEDBACK_CATEGORIES[i].key === key) return FEEDBACK_CATEGORIES[i].text;
    }
    return '其他';
}

function getFeedbackStatusText(status) {
    return FEEDBACK_STATUS[status] || '待处理';
}

// 举报对象名从 URL 参数传入时经过 encodeURIComponent，这里安全解码；兼容历史上已写入的乱码。
// 遇到不完整的 %XX 片段时逐字节组尝试，绝不抛异常，也不把正常带 % 的文本改坏。
function decodeReportText(value) {
    if (typeof value !== 'string' || value === '') return '';
    if (value.indexOf('%') < 0) return value;
    let current = value;
    for (let pass = 0; pass < 2; pass += 1) {
        let decoded = '';
        let i = 0;
        try {
            decoded = decodeURIComponent(current);
            i = current.length;
        } catch (e) {
            while (i < current.length) {
                if (current.charAt(i) !== '%' || !/^[0-9a-fA-F]{2}$/.test(current.substr(i + 1, 2))) {
                    decoded += current.charAt(i);
                    i += 1;
                    continue;
                }
                let end = i;
                while (end < current.length && current.charAt(end) === '%' && /^[0-9a-fA-F]{2}$/.test(current.substr(end + 1, 2))) {
                    end += 3;
                }
                let cursor = i;
                while (cursor < end) {
                    let done = false;
                    for (let len = Math.min(4, Math.floor((end - cursor) / 3)); len >= 1; len -= 1) {
                        try {
                            decoded += decodeURIComponent(current.slice(cursor, cursor + len * 3));
                            cursor += len * 3;
                            done = true;
                            break;
                        } catch (err) { /* 缩短字节组再试 */ }
                    }
                    if (!done) {
                        decoded += current.slice(cursor, cursor + 3);
                        cursor += 3;
                    }
                }
                i = end;
            }
        }
        if (decoded === current || decoded.indexOf('%') < 0) return decoded;
        current = decoded;
    }
    return current;
}

// 修正历史记录里已存成 URL 编码的对象名（不改原数组，避免污染 storage 中的原始数据）
function normalizeFeedback(item) {
    if (!item || typeof item.targetName !== 'string' || item.targetName.indexOf('%') < 0) return item;
    const decoded = decodeReportText(item.targetName);
    if (decoded === item.targetName) return item;
    return Object.assign({}, item, { targetName: decoded });
}

function getFeedbacks(uid) {
    const list = read(scoped(KEY_FEEDBACK, uid), null);
    if (!Array.isArray(list)) return [];
    const result = [];
    for (let i = 0; i < list.length; i += 1) result.push(normalizeFeedback(list[i]));
    return result;
}

// 提交反馈/举报；返回新建记录，参数不合法返回 null
function submitFeedback(input) {
    if (!isLoggedIn()) return null;
    const value = input && typeof input === 'object' ? input : {};
    const type = value.type === 'report' ? 'report' : 'feedback';
    const category = typeof value.category === 'string' ? value.category : '';
    const content = typeof value.content === 'string' ? value.content.trim() : '';
    if (category === '' || content.length < 5 || content.length > 500) return null;
    let categoryValid = false;
    for (let i = 0; i < FEEDBACK_CATEGORIES.length; i += 1) {
        if (FEEDBACK_CATEGORIES[i].key === category && FEEDBACK_CATEGORIES[i].type === type) categoryValid = true;
    }
    if (!categoryValid) return null;
    const images = [];
    if (Array.isArray(value.images)) {
        for (let i = 0; i < value.images.length && images.length < 3; i += 1) {
            if (typeof value.images[i] === 'string' && value.images[i] !== '') images.push(value.images[i]);
        }
    }
    const account = getCurrentAccount();
    const record = {
        id: 'fb' + Date.now() + Math.floor(Math.random() * 1000),
        type: type,
        category: category,
        categoryText: getFeedbackCategoryText(category),
        targetType: typeof value.targetType === 'string' ? value.targetType : '',
        targetId: typeof value.targetId === 'string' ? value.targetId : '',
        targetName: decodeReportText(value.targetName),
        content: content,
        images: images,
        status: 'pending',
        createdAt: formatNow(),
        userId: getCurrentUserId(),
        userPhone: account ? account.phone : '',
        role: account && account.role === 'recruiter' ? 'recruiter' : 'seeker',
        reply: ''
    };
    const list = getFeedbacks();
    list.unshift(record);
    write(scoped(KEY_FEEDBACK), list);
    // 平台侧全量索引：举报处置后台跨账号读取
    const all = read(KEY_FEEDBACK_ALL, null);
    const allList = Array.isArray(all) ? all : [];
    allList.unshift(record);
    write(KEY_FEEDBACK_ALL, allList);
    return record;
}

// 平台侧读取全部反馈/举报；旧数据按账号聚合兜底
function getAllFeedbacks() {
    const all = read(KEY_FEEDBACK_ALL, null);
    if (Array.isArray(all)) {
        const normalized = [];
        for (let i = 0; i < all.length; i += 1) normalized.push(normalizeFeedback(all[i]));
        return normalized;
    }
    const result = [];
    const accounts = getAccounts();
    for (let i = 0; i < accounts.length; i += 1) {
        const per = getFeedbacks(accounts[i].id);
        for (let j = 0; j < per.length; j += 1) result.push(per[j]);
    }
    return result;
}

// 处置反馈：同步更新平台索引与提交人的个人记录
function updateFeedback(id, patch) {
    if (!id || !patch || typeof patch !== 'object') return false;
    const all = getAllFeedbacks();
    let target = null;
    for (let i = 0; i < all.length; i += 1) {
        if (all[i].id === id) target = all[i];
    }
    if (!target) return false;
    const allowed = ['status', 'reply', 'handledAt', 'handlerNote'];
    for (let i = 0; i < allowed.length; i += 1) {
        if (typeof patch[allowed[i]] !== 'undefined') target[allowed[i]] = patch[allowed[i]];
    }
    write(KEY_FEEDBACK_ALL, all);
    if (target.userId) {
        const per = getFeedbacks(target.userId);
        for (let i = 0; i < per.length; i += 1) {
            if (per[i].id === id) {
                per[i] = Object.assign({}, target);
                write(scoped(KEY_FEEDBACK, target.userId), per);
                break;
            }
        }
    }
    return true;
}

function isAccountBanned(userId) {
    if (!userId) return false;
    const accounts = getAccounts();
    for (let i = 0; i < accounts.length; i += 1) {
        if (accounts[i].id === userId) return accounts[i].banned === true;
    }
    return false;
}

function setAccountBanned(userId, banned) {
    if (!userId) return false;
    const accounts = getAccounts();
    for (let i = 0; i < accounts.length; i += 1) {
        if (accounts[i].id === userId) {
            accounts[i].banned = banned === true;
            return saveAccounts(accounts);
        }
    }
    return false;
}

// ========== 搜索历史与筛选条件（按账号隔离） ==========

const HOT_SEARCH_KEYWORDS = ['鸿蒙', 'OpenHarmony', 'ArkTS', '校招', '驱动', '系统框架'];

function getHotKeywords() {
    return HOT_SEARCH_KEYWORDS.slice();
}

function getSearchHistory() {
    const list = read(scoped(KEY_SEARCH_HISTORY), null);
    return Array.isArray(list) ? list : [];
}

function addSearchHistory(keyword) {
    const value = typeof keyword === 'string' ? keyword.trim() : '';
    if (value === '') return false;
    const list = getSearchHistory();
    const next = [value];
    for (let i = 0; i < list.length && next.length < 10; i += 1) {
        if (list[i] !== value && next.indexOf(list[i]) < 0) next.push(list[i]);
    }
    return write(scoped(KEY_SEARCH_HISTORY), next);
}

function clearSearchHistory() {
    return write(scoped(KEY_SEARCH_HISTORY), []);
}

function getJobFilter() {
    const saved = read(scoped(KEY_JOB_FILTER), null);
    if (!saved || typeof saved !== 'object') return { type: 'all', skill: 'all', keyword: '' };
    return {
        type: typeof saved.type === 'string' ? saved.type : 'all',
        skill: typeof saved.skill === 'string' ? saved.skill : 'all',
        keyword: typeof saved.keyword === 'string' ? saved.keyword : ''
    };
}

function saveJobFilter(filter) {
    if (!filter || typeof filter !== 'object') return false;
    return write(scoped(KEY_JOB_FILTER), {
        type: filter.type || 'all',
        skill: filter.skill || 'all',
        keyword: filter.keyword || ''
    });
}

// ========== 面试日程：招聘者发起，求职者确认 ==========

function getInterviews() {
    const list = read(KEY_INTERVIEWS, []);
    return Array.isArray(list) ? list : [];
}

function getMyInterviews() {
    const uid = getCurrentUserId();
    const list = getInterviews();
    const result = [];
    for (let i = 0; i < list.length; i += 1) {
        if (list[i].applicantId === uid) result.push(list[i]);
    }
    return result;
}

function getSentInterviews() {
    const uid = getCurrentUserId();
    const list = getInterviews();
    const result = [];
    for (let i = 0; i < list.length; i += 1) {
        if (list[i].recruiterId === uid) result.push(list[i]);
    }
    return result;
}

function getInterview(id) {
    const list = getInterviews();
    for (let i = 0; i < list.length; i += 1) {
        if (list[i].id === id) return list[i];
    }
    return null;
}

function getPendingInterviewCount() {
    const list = getMyInterviews();
    let count = 0;
    for (let i = 0; i < list.length; i += 1) {
        if (list[i].status === 'pending') count += 1;
    }
    return count;
}

function createInterview(appId, form) {
    if (!isLoggedIn()) return { ok: false, message: '请先登录' };
    const uid = getCurrentUserId();
    const applications = getApplications();
    let app = null;
    for (let i = 0; i < applications.length; i += 1) {
        if (applications[i].id === appId) app = applications[i];
    }
    if (!app) return { ok: false, message: '投递记录不存在' };
    const job = getJob(app.jobId);
    const mine = isJobOwnedBy(job, uid) || app.ownerId === uid;
    const hasOwner = !!(app.ownerId || findJobOwner(app.jobId));
    if (hasOwner && !mine) return { ok: false, message: '只能邀请投递到你职位的候选人' };
    if (app.status === 'rejected') return { ok: false, message: '该投递已标记为不合适' };
    const info = form || {};
    const date = String(info.date || '').trim();
    const time = String(info.time || '').trim();
    if (date === '' || time === '') return { ok: false, message: '请选择面试日期和时间' };
    const interviews = getInterviews();
    for (let i = 0; i < interviews.length; i += 1) {
        if (interviews[i].applicationId === appId && interviews[i].status === 'pending') {
            return { ok: false, message: '已有待确认的面试邀请' };
        }
    }
    const account = getCurrentAccount();
    const item = {
        id: 'iv' + Date.now() + Math.floor(Math.random() * 1000),
        applicationId: app.id,
        jobId: app.jobId || '',
        jobTitle: app.jobTitle || '',
        company: app.company || '',
        salary: app.salary || '',
        applicantId: app.applicantId || '',
        applicantName: app.applicantName || '求职者',
        recruiterId: uid,
        recruiterName: account ? account.nickname : '企业 HR',
        date: date,
        time: time,
        mode: String(info.mode || INTERVIEW_MODES[0]),
        place: String(info.place || '').trim(),
        locationName: String(info.locationName || '').trim(),
        latitude: Number(info.latitude) || 0,
        longitude: Number(info.longitude) || 0,
        contact: String(info.contact || '').trim(),
        note: String(info.note || '').trim(),
        status: 'pending',
        createdAt: formatNow(),
        respondedAt: ''
    };
    interviews.unshift(item);
    write(KEY_INTERVIEWS, interviews);

    app.status = 'interview';
    app.handledAt = formatNow();
    const shortDate = date.slice(5);
    appendHistory(app, 'interview', item.company + ' 发出面试邀请：' + shortDate + ' ' + time + ' · ' + item.mode, { interviewId: item.id });
    saveApplications(applications);

    const whenText = shortDate + ' ' + time + ' · ' + item.mode;
    addMessageTo(app.applicantId, {
        id: 'm' + Date.now() + Math.floor(Math.random() * 1000),
        title: '面试邀请',
        tag: '面试',
        type: 'interview',
        content: item.company + ' 邀请你参加「' + item.jobTitle + '」面试：' + whenText + '。请到「我的 - 面试日程」确认是否参加。',
        time: formatNow(),
        unread: true,
        interviewId: item.id,
        jobId: item.jobId,
        jobTitle: item.jobTitle,
        salary: item.salary
    });
    addSystemMessage('面试邀请已发送', '你已向 ' + item.applicantName + ' 发出「' + item.jobTitle + '」的面试邀请，等待对方确认。');
    return { ok: true, interview: item };
}

function respondInterview(id, answer) {
    if (answer !== 'accepted' && answer !== 'declined') return false;
    const uid = getCurrentUserId();
    const interviews = getInterviews();
    let item = null;
    for (let i = 0; i < interviews.length; i += 1) {
        if (interviews[i].id === id) item = interviews[i];
    }
    if (!item || item.applicantId !== uid || item.status !== 'pending') return false;
    item.status = answer;
    item.respondedAt = formatNow();
    write(KEY_INTERVIEWS, interviews);

    const applications = getApplications();
    let app = null;
    for (let i = 0; i < applications.length; i += 1) {
        if (applications[i].id === item.applicationId) app = applications[i];
    }
    if (app) {
        appendHistory(app, answer, answer === 'accepted' ? '你已接受面试邀请，请按时参加' : '你婉拒了本次面试邀请', { interviewId: item.id });
        saveApplications(applications);
    }
    addMessageTo(item.recruiterId, {
        id: 'm' + Date.now() + Math.floor(Math.random() * 1000),
        title: answer === 'accepted' ? '候选人已接受面试' : '候选人婉拒了面试',
        tag: '面试',
        type: 'system',
        content: item.applicantName + (answer === 'accepted' ? ' 已确认参加' : ' 婉拒了') + '「' + item.jobTitle + '」的面试（' + item.date.slice(5) + ' ' + item.time + '）。',
        time: formatNow(),
        unread: true,
        interviewId: item.id,
        jobId: item.jobId,
        jobTitle: item.jobTitle,
        salary: item.salary
    });
    return true;
}

function updateInterviewStatus(id, status) {
    if (status !== 'completed' && status !== 'cancelled') return false;
    const uid = getCurrentUserId();
    const interviews = getInterviews();
    let item = null;
    for (let i = 0; i < interviews.length; i += 1) {
        if (interviews[i].id === id) item = interviews[i];
    }
    if (!item || item.recruiterId !== uid) return false;
    if (item.status === 'completed' || item.status === 'cancelled') return false;
    item.status = status;
    write(KEY_INTERVIEWS, interviews);

    const applications = getApplications();
    let app = null;
    for (let i = 0; i < applications.length; i += 1) {
        if (applications[i].id === item.applicationId) app = applications[i];
    }
    if (app) {
        appendHistory(app, status, status === 'completed' ? '企业已标记面试完成' : '企业取消了本次面试邀请', { interviewId: item.id });
        saveApplications(applications);
    }
    addMessageTo(item.applicantId, {
        id: 'm' + Date.now() + Math.floor(Math.random() * 1000),
        title: status === 'completed' ? '面试已完成' : '面试邀请已取消',
        tag: '面试',
        type: 'system',
        content: '「' + item.jobTitle + '」的面试' + (status === 'completed' ? '已由企业标记为完成，请留意后续反馈。' : '已由企业取消，如有疑问可在消息里沟通。'),
        time: formatNow(),
        unread: true,
        interviewId: item.id,
        jobId: item.jobId,
        jobTitle: item.jobTitle,
        salary: item.salary
    });
    return true;
}

// 求职者确认已到达面试地点：状态写入面试记录，并通知招聘者；重复点击不会覆盖首次到达时间
function confirmInterviewArrival(id) {
    const uid = getCurrentUserId();
    const interviews = getInterviews();
    let item = null;
    for (let i = 0; i < interviews.length; i += 1) {
        if (interviews[i].id === id) item = interviews[i];
    }
    if (!item || item.applicantId !== uid || item.status !== 'accepted' || item.arrivalConfirmed) return false;
    item.arrivalConfirmed = true;
    item.arrivedAt = formatNow();
    write(KEY_INTERVIEWS, interviews);

    const applications = getApplications();
    let app = null;
    for (let i = 0; i < applications.length; i += 1) {
        if (applications[i].id === item.applicationId) app = applications[i];
    }
    if (app) {
        appendHistory(app, 'arrival', '你已确认到达面试地点（' + item.arrivedAt + '）', { interviewId: item.id });
        saveApplications(applications);
    }
    addMessageTo(item.recruiterId, {
        id: 'm' + Date.now() + Math.floor(Math.random() * 1000),
        title: '候选人已到达面试地点',
        tag: '面试',
        type: 'system',
        content: item.applicantName + ' 已确认到达「' + item.jobTitle + '」面试地点（' + item.date.slice(5) + ' ' + item.time + '）。',
        time: formatNow(),
        unread: true,
        interviewId: item.id,
        jobId: item.jobId,
        jobTitle: item.jobTitle,
        salary: item.salary
    });
    return true;
}

// 技能筛选同时兼容传 id（找职位页用 s001）和传名称（技能选岗页用「系统与框架」）
function resolveSkillName(skill) {
    if (!skill || skill === 'all') return 'all';
    for (let i = 0; i < SEED_SKILLS.length; i += 1) {
        if (SEED_SKILLS[i].id === skill) return SEED_SKILLS[i].name;
    }
    return skill;
}

function filterJobs(options) {
    const input = options || {};
    const keyword = (input.keyword || '').trim().toLowerCase();
    const type = input.type || 'all';
    const skill = resolveSkillName(input.skill || 'all');
    return getVisibleJobs().filter(job => {
        if (type !== 'all' && job.type !== type) return false;
        if (skill !== 'all' && job.skill !== skill) return false;
        if (keyword === '') return true;
        const text = [job.title, job.company, job.city, job.skill].concat(job.tags).join(' ').toLowerCase();
        return text.indexOf(keyword) >= 0;
    });
}

module.exports = {
    ensureSeed: ensureSeed,
    syncFromCloud: syncFromCloud,
    applyCloudSnapshot: applyCloudSnapshot,
    isCloudSignedIn: cloudStore.isSignedIn,
    cloudSignInWithWechat: cloudStore.signInWithWechat,
    cloudSignOut: cloudStore.signOut,
    APP_STATUS: APP_STATUS,
    FEEDBACK_STATUS: FEEDBACK_STATUS,
    DEFAULT_PRIVACY: DEFAULT_PRIVACY,
    getPrivacySettings: getPrivacySettings,
    savePrivacySettings: savePrivacySettings,
    isPrivacyEnabled: isPrivacyEnabled,
    canChatWith: canChatWith,
    canRecruiterBeChatted: canRecruiterBeChatted,
    isRecruiterContactVisible: isRecruiterContactVisible,
    isRecruiterCompanyVisible: isRecruiterCompanyVisible,
    getRecruiterIdsForCompany: getRecruiterIdsForCompany,
    canContactCompany: canContactCompany,
    isCompanyProfileVisible: isCompanyProfileVisible,
    getFeedbackCategories: getFeedbackCategories,
    getFeedbackCategoryText: getFeedbackCategoryText,
    getFeedbackStatusText: getFeedbackStatusText,
    decodeReportText: decodeReportText,
    getFeedbacks: getFeedbacks,
    getAllFeedbacks: getAllFeedbacks,
    updateFeedback: updateFeedback,
    isAccountBanned: isAccountBanned,
    setAccountBanned: setAccountBanned,
    getHotKeywords: getHotKeywords,
    getSearchHistory: getSearchHistory,
    addSearchHistory: addSearchHistory,
    clearSearchHistory: clearSearchHistory,
    getJobFilter: getJobFilter,
    saveJobFilter: saveJobFilter,
    submitFeedback: submitFeedback,
    RESUME_ATTACH_LIMIT: RESUME_ATTACH_LIMIT,
    RESUME_ATTACH_MAX_SIZE: RESUME_ATTACH_MAX_SIZE,
    INTERVIEW_STATUS: INTERVIEW_STATUS,
    INTERVIEW_MODES: INTERVIEW_MODES,
    // 账号
    getAccounts: getAccounts,
    getCurrentUserId: getCurrentUserId,
    getCurrentAccount: getCurrentAccount,
    isLoggedIn: isLoggedIn,
    isCurrentUserAdmin: isCurrentUserAdmin,
    loginByPhone: loginByPhone,
    loginByWechat: loginByWechat,
    loginDemo: loginDemo,
    logout: logout,
    deleteAccount: deleteAccount,
    requireLogin: requireLogin,
    // 职位与企业
    getJobs: getJobs,
    getJob: getJob,
    addJob: addJob,
    getVisibleJobs: getVisibleJobs,
    getMyJobs: getMyJobs,
    isJobOwnedBy: isJobOwnedBy,
    updateJob: updateJob,
    setJobStatus: setJobStatus,
    adminSetJobStatus: adminSetJobStatus,
    adminDeleteJob: adminDeleteJob,
    deleteJob: deleteJob,
    purgeJunkJobs: purgeJunkJobs,
    purgeExperienceJobs: purgeExperienceJobs,
    clearMyJobs: clearMyJobs,
    saveJobDraft: saveJobDraft,
    getJobDraft: getJobDraft,
    clearJobDraft: clearJobDraft,
    getJobStatusText: getJobStatusText,
    getJobApplicantCount: getJobApplicantCount,
    getJobStats: getJobStats,
    refreshJob: refreshJob,
    copyJob: copyJob,
    getRecruitFunnel: getRecruitFunnel,
    getCompanies: getCompanies,
    getCompany: getCompany,
    getCompanyLogoView: getCompanyLogoView,
    decorateCompanies: decorateCompanies,
    getCert: getCert,
    saveCert: saveCert,
    getCompanyProfile: getCompanyProfile,
    saveCompanyProfile: saveCompanyProfile,
    DEFAULT_CERT: DEFAULT_CERT,
    DEFAULT_COMPANY_PROFILE: DEFAULT_COMPANY_PROFILE,
    getSkills: getSkills,
    filterJobs: filterJobs,
    // 收藏
    getFavoriteCandidateIds: getFavoriteCandidateIds,
    isFavoriteJob: isFavoriteJob,
    toggleCandidateFavorite: toggleCandidateFavorite,
    getFavoriteIds: getFavoriteIds,
    isFavorite: isFavorite,
    toggleFavorite: toggleFavorite,
    getFavoriteJobs: getFavoriteJobs,
    getFavoriteCount: getFavoriteCount,
    // 消息与会话
    getMessages: getMessages,
    addMessage: addMessage,
    readMessages: readMessages,
    readMessage: readMessage,
    readSystemMessages: readSystemMessages,
    readChatMessages: readChatMessages,
    getChats: getChats,
    getChat: getChat,
    findOrCreateChat: findOrCreateChat,
    addChatMessage: addChatMessage,
    readChat: readChat,
    addSystemMessage: addSystemMessage,
    getNotificationSettings: getNotificationSettings,
    saveNotificationSettings: saveNotificationSettings,
    isNotifyEnabled: isNotifyEnabled,
    notifyKindOf: notifyKindOf,
    inferMessageRefs: inferMessageRefs,
    getJobFilterOptions: getJobFilterOptions,
    getCompanyFilterOptions: getCompanyFilterOptions,
    getObjectFilterOptions: getObjectFilterOptions,
    DEFAULT_NOTIFY: DEFAULT_NOTIFY,
    // 投递
    getApplications: getApplications,
    getMyApplications: getMyApplications,
    getReceivedApplications: getReceivedApplications,
    getReceivedApplicationByApplicant: getReceivedApplicationByApplicant,
    addApplication: addApplication,
    hasApplied: hasApplied,
    updateApplicationStatus: updateApplicationStatus,
    revertApplicationHire: revertApplicationHire,
    // 投递进度时间轴
    getApplication: getApplication,
    getApplicationHistory: getApplicationHistory,
    getApplicationTimeline: getApplicationTimeline,
    getApplicationResume: getApplicationResume,
    // 聊天中分享简历
    shareResumeInChat: shareResumeInChat,
    getChatResumeView: getChatResumeView,
    // 面试日程
    getInterviews: getInterviews,
    getMyInterviews: getMyInterviews,
    getSentInterviews: getSentInterviews,
    getInterview: getInterview,
    getPendingInterviewCount: getPendingInterviewCount,
    createInterview: createInterview,
    respondInterview: respondInterview,
    updateInterviewStatus: updateInterviewStatus,
    confirmInterviewArrival: confirmInterviewArrival,
    // 简历中心
    getResume: getResume,
    getResumeByUser: getResumeByUser,
    saveResume: saveResume,
    getResumeCompleteness: getResumeCompleteness,
    getResumeSnapshot: buildResumeSnapshot,
    // 资料与角色（身份注册后固定，不对外提供 setRole）
    getProfile: getProfile,
    saveProfile: saveProfile,
    getRole: getRole,
    // 我的技能方向
    getSkillGroups: getSkillGroups,
    getAllSkillOptions: getAllSkillOptions,
    getMySkills: getMySkills,
    saveMySkills: saveMySkills,
    getMySkillText: getMySkillText,
    getMySkillRecommendations: getMySkillRecommendations,
    MY_SKILL_LIMIT: MY_SKILL_LIMIT,
    // 打招呼语
    getGreeting: getGreeting,
    saveGreeting: saveGreeting,
    renderGreeting: renderGreeting,
    getDefaultGreeting: getDefaultGreeting,
    GREETING_LIMIT: GREETING_LIMIT
};
