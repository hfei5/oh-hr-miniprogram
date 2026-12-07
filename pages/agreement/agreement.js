const AGREEMENTS = {
    user: {
        title: '用户协议',
        subtitle: '鸿云人才 · 开源鸿蒙人才平台',
        updateText: '更新日期：2026-12-03',
        sections: [
            {
                heading: '一、协议范围',
                paragraphs: [
                    '本协议由使用鸿云人才小程序（以下简称"本平台"）的求职者、招聘者共同遵守。注册、登录或使用本平台服务，即表示你已阅读并同意本协议及《隐私政策》。',
                    '本平台为信息展示与沟通工具，不直接参与求职者与招聘者之间的雇佣关系、薪酬约定或劳动合同。'
                ]
            },
            {
                heading: '二、账号与身份',
                paragraphs: [
                    '本平台提供手机号验证码登录与微信快捷登录。一个手机号对应一个账号，身份（求职者 / 招聘者）在首次注册时确定，登录后不可在账号内切换。',
                    '请使用真实信息注册，不得冒用他人身份、伪造企业资质或发布虚假职位。发现违规可在本平台举报。'
                ]
            },
            {
                heading: '三、求职者规则',
                paragraphs: [
                    '你发布的简历、附件与求职意向应真实有效；投递即表示同意招聘者在职位范围内查看你主动提交的简历信息。',
                    '可在「隐私设置」中控制联系方式、简历附件、求职意向与主动沟通权限。关闭后招聘者将无法查看对应信息。'
                ]
            },
            {
                heading: '四、招聘者规则',
                paragraphs: [
                    '发布的职位需真实、合法，不得包含歧视性条件、虚假薪资、收费招聘或违法内容；招聘者不得以任何名义向求职者收取费用。',
                    '处理投递与候选人简历时应遵守个人信息保护相关法律法规，不得将简历信息用于招聘以外的用途。招聘者账号不可向职位投递简历。'
                ]
            },
            {
                heading: '五、内容责任与举报',
                paragraphs: [
                    '用户对自己发布的职位、简历、消息、反馈内容负责。本平台提供举报入口，经核实的违规内容将被下架，违规账号可能被限制使用。',
                    '如发现虚假职位、骚扰、诈骗、收费招聘等行为，请通过职位详情、聊天页或「我的 - 客服 / 反馈 / 举报」提交证据。'
                ]
            },
            {
                heading: '六、服务变更与免责',
                paragraphs: [
                    '本平台可能因系统维护、政策调整等原因调整或暂停部分功能。职位与简历信息由用户自行维护，本平台不对信息真实性作担保。',
                    '因用户个人操作、设备故障、网络原因导致的损失，本平台在法律允许范围内不承担责任。'
                ]
            }
        ]
    },
    privacy: {
        title: '隐私政策',
        subtitle: '我们如何收集、使用与保护你的信息',
        updateText: '更新日期：2026-12-03',
        sections: [
            {
                heading: '一、我们收集的信息',
                paragraphs: [
                    '账号信息：手机号或微信账号标识、昵称、注册时选择的身份（求职者 / 招聘者）。验证码仅用于登录校验。',
                    '简历信息：你主动填写的姓名、求职意向、城市、联系方式、技能、教育 / 工作 / 项目经历，以及你上传的简历附件。',
                    '职位信息：招聘者发布的职位名称、薪资、城市、工作地点（如选择地图选点，会保存你选定的经纬度与地址）、福利与联系方式。',
                    '使用记录：投递记录、收藏、面试日程、消息沟通内容与客服 / 举报记录，用于展示进度与处理投诉。'
                ]
            },
            {
                heading: '二、位置信息',
                paragraphs: [
                    '只有你点击「选点」时，我们才会调用微信位置选择能力，并仅保存你确认的那一个位置点（地址与经纬度），用于职位详情展示与导航。',
                    '我们不会在后台持续获取你的位置，也不会收集或公开他人的实时位置。拒绝授权后仍可手动填写地址。'
                ]
            },
            {
                heading: '三、信息的使用与共享',
                paragraphs: [
                    '你的简历仅在主动投递、聊天中主动发送简历或你允许的范围内向招聘者展示；隐私设置关闭对应字段后，招聘者不可见。',
                    '除法律法规要求、保护用户安全或经你授权外，我们不会向第三方出售或提供你的个人信息。云同步仅用于在你自己的设备间同步数据。'
                ]
            },
            {
                heading: '四、存储与安全',
                paragraphs: [
                    '账号与业务数据优先保存在本机，登录后按账号隔离；开启云同步后，部分数据会保存在云端并与你的账号绑定。',
                    '我们采用权限校验与数据隔离措施保护信息。简历附件为本地文件，跨设备可能无法查看，建议在换设备后重新上传。'
                ]
            },
            {
                heading: '五、你的权利',
                paragraphs: [
                    '你可以在「我的 - 隐私设置」中调整联系方式、附件、求职意向与沟通权限；在「简历中心」修改或删除简历内容。',
                    '如需导出、更正或删除账号数据，或注销账号，请通过「我的 - 客服 / 反馈 / 举报」提交申请，我们会按法律规定处理。'
                ]
            },
            {
                heading: '六、更新与联系',
                paragraphs: [
                    '本政策更新后会在小程序内公示。若你继续使用服务，即视为接受更新后的政策。',
                    '如对本政策有疑问，可通过「我的 - 客服 / 反馈 / 举报」与我们联系。'
                ]
            }
        ]
    }
};

Page({
    data: {
        mode: 'user',
        title: '',
        subtitle: '',
        updateText: '',
        sections: [],
        userClass: 'active',
        privacyClass: ''
    },

    onLoad(options) {
        const mode = options && options.mode === 'privacy' ? 'privacy' : 'user';
        const doc = AGREEMENTS[mode];
        this.setData({
            mode: mode,
            title: doc.title,
            subtitle: doc.subtitle,
            updateText: doc.updateText,
            sections: doc.sections,
            userClass: mode === 'user' ? 'active' : '',
            privacyClass: mode === 'privacy' ? 'active' : ''
        });
        wx.setNavigationBarTitle({ title: doc.title });
    },

    switchMode(event) {
        const mode = event.currentTarget.dataset.mode;
        const doc = AGREEMENTS[mode];
        if (!doc) return;
        this.setData({
            mode: mode,
            title: doc.title,
            subtitle: doc.subtitle,
            updateText: doc.updateText,
            sections: doc.sections,
            userClass: mode === 'user' ? 'active' : '',
            privacyClass: mode === 'privacy' ? 'active' : ''
        });
        wx.setNavigationBarTitle({ title: doc.title });
    }
});
