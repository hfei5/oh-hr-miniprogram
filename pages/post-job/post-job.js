const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');
const security = require('../../utils/content-security.js');

// 表单可选项：点字段时从底部弹出列表选择，避免手动打字
// 工作城市走 pages/city-picker、福利走 pages/welfare-picker（页面原生滚动，预览环境可滑）
// 薪资走 pages/salary-picker 自定义输入区间，截止时间走 pages/date-picker 日历卡
const OPTION_MAP = {
    type: {
        title: '选择招聘类型',
        options: [
            { label: '社会招聘', value: 'social' },
            { label: '校园招聘', value: 'campus' }
        ]
    },
    settlement: { title: '选择结算方式', options: ['月薪', '年薪', '日薪', '项目结算'] },
    experience: { title: '选择经验要求', options: ['不限', '应届生', '1-3年', '3-5年', '5年以上'] },
    education: { title: '选择学历要求', options: ['不限', '大专', '本科', '硕士', '博士'] },
    contactWay: { title: '选择沟通方式', options: ['站内消息', '电话', '邮箱', '微信'] }
};

Page({
    data: {
        form: {
            title: '',
            company: '',
            salary: '',
            city: '',
            type: 'social',
            skill: '应用开发',
            desc: '',
            requirements: '',
            headcount: '1',
            deadline: '长期有效',
            settlement: '月薪',
            contact: '',
            contactWay: '站内消息',
            welfare: '',
            experience: '不限',
            education: '不限',
            location: '',
            locationName: '',
            latitude: '',
            longitude: ''
        },
        skills: [],
        experiences: ['不限', '应届生', '1-3年', '3-5年', '5年以上'],
        educations: ['不限', '大专', '本科', '硕士', '博士'],
        settlements: ['月薪', '年薪', '日薪', '项目结算'],
        skillIndex: 2,
        expIndex: 0,
        eduIndex: 0,
        settlementIndex: 0,
        errors: {},
        fieldClass: { title: '', company: '', salary: '', city: '', desc: '' },
        formError: '',
        submitting: false,
        submitText: '发布职位',
        draftText: '',
        roleBlocked: false,
        showPreview: false,
        previewText: '',
        previewToggleText: '预览并发布',
        // 点击表单字段弹出的选择列表
        showOptionSheet: false,
        sheetTitle: '',
        sheetField: '',
        sheetOptions: [],
        sheetListHeight: 400,
        sheetHint: ''
    },

    onLoad() {
        if (!data.requireLogin('/pages/post-job/post-job')) return;
        // 身份注册后固定：只有招聘者可以发布职位
        if (data.getRole() !== 'recruiter') {
            this.setData({ roleBlocked: true });
            return;
        }
        const skills = data.getSkills();
        const draft = data.getJobDraft();
        if (draft && draft.form && typeof draft.form === 'object') {
            const form = Object.assign({}, this.data.form, draft.form);
            this.setData({
                skills: skills,
                form: form,
                draftText: '已恢复 ' + (draft.savedAt || '上次') + ' 保存的草稿'
            });
            return;
        }
        this.setData({ skills: skills });
    },

    // 草稿不校验必填项，任何阶段都能保存；按账号隔离，下次进入自动回填
    saveDraft() {
        if (this.data.roleBlocked) {
            toast.show('发布职位需要招聘者账号');
            return;
        }
        const saved = data.saveJobDraft(this.data.form);
        toast.show(saved ? '草稿已保存，下次进入自动恢复' : '草稿保存失败，请重试');
        if (saved) this.setData({ draftText: '草稿已保存，下次进入自动恢复' });
    },

    handleInput(event) {
        const field = event.currentTarget.dataset.field;
        if (!field) return;
        const form = this.data.form;
        form[field] = event.detail.value;
        const errors = this.data.errors;
        errors[field] = '';
        const fieldClass = this.data.fieldClass;
        fieldClass[field] = '';
        this.setData({ form: form, errors: errors, fieldClass: fieldClass, formError: '' });
    },

    // 点表单字段：从底部弹出对应选项列表
    openOptionSheet(event) {
        const field = event.currentTarget.dataset.field;
        if (!field) return;
        let config = OPTION_MAP[field];
        if (field === 'skill') {
            config = { title: '选择技术方向', options: [] };
            for (let i = 0; i < this.data.skills.length; i += 1) {
                config.options.push(this.data.skills[i].name);
            }
        }
        if (!config) return;
        const current = this.data.form[field] || '';
        const options = [];
        for (let i = 0; i < config.options.length; i += 1) {
            const raw = config.options[i];
            const value = typeof raw === 'string' ? raw : raw.value;
            const label = typeof raw === 'string' ? raw : raw.label;
            const selected = value === current;
            options.push({
                label: label,
                value: value,
                selected: selected,
                itemClass: selected ? 'option-selected' : ''
            });
        }
        // 可视区最多 5 项，控制弹层高度，剩余靠 scroll-view 滚动
        const visibleCount = options.length < 5 ? options.length : 5;
        const listHeight = visibleCount * 92;
        const hint = options.length > 5 ? '上下滑动查看更多 · 共 ' + options.length + ' 项' : '';
        this.setData({
            showOptionSheet: true,
            sheetTitle: config.title,
            sheetField: field,
            sheetOptions: options,
            sheetListHeight: listHeight,
            sheetHint: hint
        });
    },

    // 单选：写回表单并关闭弹层
    chooseOption(event) {
        const value = event.currentTarget.dataset.value;
        const field = this.data.sheetField;
        if (!field || value === undefined) return;
        const form = Object.assign({}, this.data.form);
        form[field] = value;
        const errors = Object.assign({}, this.data.errors);
        errors[field] = '';
        const fieldClass = Object.assign({}, this.data.fieldClass);
        fieldClass[field] = '';
        this.setData({
            form: form, errors: errors, fieldClass: fieldClass, formError: '',
            showOptionSheet: false
        });
    },

    closeOptionSheet() {
        this.setData({ showOptionSheet: false });
    },

    // 薪资自定义区间：独立页输入两个数字，不限固定档位
    goSalaryPicker() {
        wx.navigateTo({ url: '/pages/salary-picker/salary-picker' });
    },

    applySalaryPick(value) {
        const form = Object.assign({}, this.data.form);
        form.salary = value;
        const errors = Object.assign({}, this.data.errors);
        errors.salary = '';
        const fieldClass = Object.assign({}, this.data.fieldClass);
        fieldClass.salary = '';
        this.setData({ form: form, errors: errors, fieldClass: fieldClass, formError: '' });
    },

    // 技术方向目录较长，走独立页（页面原生滚动，预览环境可滑）
    goSkillPicker() {
        wx.navigateTo({ url: '/pages/skill-picker/skill-picker' });
    },

    applySkillPick(value) {
        const form = Object.assign({}, this.data.form);
        form.skill = value;
        this.setData({ form: form });
    },

    // 截止日期：日历卡选任意一天
    goDatePicker() {
        wx.navigateTo({ url: '/pages/date-picker/date-picker' });
    },

    applyDatePick(value) {
        const form = Object.assign({}, this.data.form);
        form.deadline = value;
        this.setData({ form: form });
    },

    // 工作城市走独立选择页（页面原生滚动，预览环境也能滑动）
    goCityPicker() {
        wx.navigateTo({ url: '/pages/city-picker/city-picker' });
    },

    applyCityPick(city) {
        const form = Object.assign({}, this.data.form);
        form.city = city;
        const errors = Object.assign({}, this.data.errors);
        errors.city = '';
        const fieldClass = Object.assign({}, this.data.fieldClass);
        fieldClass.city = '';
        this.setData({ form: form, errors: errors, fieldClass: fieldClass, formError: '' });
    },

    // 福利多选走独立选择页
    goWelfarePicker() {
        wx.navigateTo({ url: '/pages/welfare-picker/welfare-picker' });
    },

    applyWelfarePick(value) {
        const form = Object.assign({}, this.data.form);
        form.welfare = value;
        this.setData({ form: form });
    },

    noop() {},

    handleSkillChange(event) {
        const index = Number(event.detail.value);
        const form = this.data.form;
        form.skill = this.data.skills[index].name;
        this.setData({ form: form, skillIndex: index });
    },

    handleExpChange(event) {
        const index = Number(event.detail.value);
        const form = this.data.form;
        form.experience = this.data.experiences[index];
        this.setData({ form: form, expIndex: index });
    },

    handleEduChange(event) {
        const index = Number(event.detail.value);
        const form = this.data.form;
        form.education = this.data.educations[index];
        this.setData({ form: form, eduIndex: index });
    },

    handleSettlementChange(event) {
        const index = Number(event.detail.value);
        const form = this.data.form;
        form.settlement = this.data.settlements[index];
        this.setData({ form: form, settlementIndex: index });
    },

    chooseLocation() {
        // 微信原生选点（腾讯地图底图，合规）；预览/无权限时仍可手动填地址
        if (typeof wx.chooseLocation !== 'function') {
            toast.show('请在地址栏手动填写');
            return;
        }
        const self = this;
        wx.chooseLocation({
            success(res) {
                const form = Object.assign({}, self.data.form);
                form.location = res.address || res.name || '';
                form.locationName = res.name || res.address || '';
                form.latitude = res.latitude;
                form.longitude = res.longitude;
                if (!form.city) {
                    const matched = String(res.address || '').match(/^(.+?市)/);
                    form.city = matched ? matched[1] : '';
                }
                self.setData({ form: form });
                toast.show('已选：' + form.locationName);
            },
            fail() {
                toast.show('可手动填写地址，或开启位置权限后重试');
            }
        });
    },

    clearLocation() {
        const form = Object.assign({}, this.data.form);
        form.location = '';
        form.locationName = '';
        form.latitude = '';
        form.longitude = '';
        this.setData({ form: form });
    },

    togglePreview() {
        const form = this.data.form;
        const showPreview = !this.data.showPreview;
        const previewText = showPreview
            ? '【' + form.title + '】' + form.salary + ' · ' + form.city + ' · ' + form.experience + ' · ' + form.education
                + '\n' + form.company + ' 招聘 ' + form.headcount + ' 人，' + form.settlement
                + '\n' + form.desc
            : '';
        this.setData({
            showPreview: showPreview,
            previewText: previewText,
            previewToggleText: showPreview ? '收起预览' : '预览并发布'
        });
    },

    validate() {
        const errors = {};
        const form = this.data.form;
        if (form.title.trim() === '') errors.title = '请输入职位名称';
        if (form.company.trim() === '') errors.company = '请输入企业名称';
        if (form.salary.trim() === '') errors.salary = '请输入薪资范围';
        if (form.city.trim() === '') errors.city = '请输入工作城市';
        if (form.desc.trim() === '') errors.desc = '请输入职位描述';
        return errors;
    },

    async handleSubmit() {
        if (this.data.submitting) return;
        if (this.data.roleBlocked) {
            toast.show('发布职位需要招聘者账号');
            return;
        }
        const errors = this.validate();
        const keys = Object.keys(errors);
        const fieldClass = { title: '', company: '', salary: '', city: '', desc: '' };
        for (let i = 0; i < keys.length; i += 1) {
            fieldClass[keys[i]] = 'error';
        }
        if (keys.length > 0) {
            this.setData({ errors: errors, fieldClass: fieldClass, formError: '请完善标红的必填项' });
            return;
        }

        const form = this.data.form;
        const checkResult = await security.checkAll([
            form.title, form.desc, form.requirements, form.company
        ], { scene: 1 });
        if (!checkResult.pass) {
            toast.show(checkResult.reason);
            return;
        }

        this.setData({ submitting: true, submitText: '发布中...', formError: '', errors: {}, fieldClass: fieldClass });
        const d = new Date();
        const month = d.getMonth() + 1 < 10 ? '0' + (d.getMonth() + 1) : String(d.getMonth() + 1);
        const day = d.getDate() < 10 ? '0' + d.getDate() : String(d.getDate());
        const postedAt = d.getFullYear() + '-' + month + '-' + day;

        const jobId = 'j' + Date.now();
        const saved = data.addJob({
            id: jobId,
            title: form.title.trim(),
            company: form.company.trim(),
            companyId: '',
            salary: form.salary.trim(),
            city: form.city.trim(),
            type: form.type === 'campus' ? 'campus' : 'social',
            skill: form.skill,
            tags: [form.skill, '自主发布'],
            education: form.education,
            experience: form.experience,
            headcount: Number(form.headcount) > 0 ? Number(form.headcount) : 1,
            desc: form.desc.trim(),
            requirements: form.requirements.trim() || '请联系发布企业了解具体要求。',
            postedAt: postedAt,
            deadline: form.deadline.trim() || '长期有效',
            settlement: form.settlement,
            contact: form.contact.trim(),
            contactWay: form.contactWay,
            welfare: form.welfare.trim(),
            location: form.location.trim(),
            locationName: form.locationName || '',
            latitude: form.latitude || '',
            longitude: form.longitude || '',
            category: form.skill,
            exposure: 0,
            views: 0,
            status: 'online',
            isMine: true
        });

        if (!saved) {
            this.setData({ submitting: false, submitText: '发布职位', formError: '保存失败，请稍后重试' });
            return;
        }
        data.clearJobDraft();
        wx.redirectTo({
            url: '/pages/submit-result/submit-result?status=success&jobId=' + jobId,
            fail: () => {
                this.setData({ submitting: false, formError: '发布成功，请返回查看结果' });
            }
        });
    }
});
