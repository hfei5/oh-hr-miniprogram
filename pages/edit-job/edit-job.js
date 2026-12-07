const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');
const security = require('../../utils/content-security.js');

// 薪资走 pages/salary-picker 自定义输入区间，城市走 pages/city-picker，
// 截止日期走 pages/date-picker 日历卡；技术方向/招聘类型点字段从底部列表选。
const TYPE_OPTIONS = [
    { label: '社会招聘', value: 'social' },
    { label: '校园招聘', value: 'campus' }
];

Page({
    data: {
        jobId: '',
        showForm: false,
        form: { title: '', company: '', salary: '', city: '', type: 'social', skill: '', desc: '', deadline: '长期有效', location: '', locationName: '', latitude: '', longitude: '' },
        skills: [],
        skillIndex: 0,
        errors: {},
        fieldClass: { title: '', company: '', salary: '', city: '', desc: '' },
        formError: '',
        submitting: false,
        submitText: '保存修改',
        statusBadgeClass: '',
        statusText: '在招中',
        statusHint: '在招中的职位会出现在首页、搜索与职位列表中',
        statusBtnText: '下架职位',
        offline: false,
        // 点击表单字段弹出的选择列表
        showOptionSheet: false,
        sheetTitle: '',
        sheetField: '',
        sheetOptions: [],
        sheetListHeight: 400,
        sheetHint: ''
    },

    onLoad(options) {
        const id = options && options.id ? options.id : '';
        if (!data.requireLogin('/pages/edit-job/edit-job?id=' + id)) return;
        const job = data.getJob(id);
        if (!job) {
            this.setData({ formError: '职位不存在或已被移除' });
            toast.show('职位不存在');
            return;
        }
        if (!data.isJobOwnedBy(job, data.getCurrentUserId())) {
            this.setData({ formError: '只能编辑自己发布的职位' });
            toast.show('只能编辑自己的职位');
            return;
        }
        const skills = data.getSkills();
        let skillIndex = 0;
        for (let i = 0; i < skills.length; i += 1) {
            if (skills[i].name === job.skill) skillIndex = i;
        }
        const offline = job.status === 'offline';
        this.setData({
            jobId: id,
            showForm: true,
            form: {
                title: job.title || '',
                company: job.company || '',
                salary: job.salary || '',
                city: job.city || '',
                type: job.type === 'campus' ? 'campus' : 'social',
                skill: job.skill || skills[0].name,
                desc: job.desc || '',
                deadline: job.deadline || '长期有效',
                location: job.location || '',
                locationName: job.locationName || '',
                latitude: job.latitude || '',
                longitude: job.longitude || ''
            },
            skills: skills,
            skillIndex: skillIndex,
            offline: offline,
            statusBadgeClass: offline ? 'badge-off' : '',
            statusText: offline ? '已下架' : '在招中',
            statusHint: offline ? '下架后求职者将看不到该职位，投递记录仍保留' : '在招中的职位会出现在首页、搜索与职位列表中',
            statusBtnText: offline ? '重新上架' : '下架职位'
        });
        wx.setNavigationBarTitle({ title: '编辑职位' });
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
        let config = null;
        if (field === 'skill') {
            config = { title: '选择技术方向', options: [] };
            for (let i = 0; i < this.data.skills.length; i += 1) {
                config.options.push(this.data.skills[i].name);
            }
        } else if (field === 'type') {
            config = { title: '选择招聘类型', options: TYPE_OPTIONS };
        } else {
            return;
        }
        const current = this.data.form[field];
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

    // 薪资自定义区间：独立页输入两个数字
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

    // 与发布页一致：微信原生地图选点，预览可手动填写
    chooseLocation() {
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

    // 技术方向目录较长，走独立页（页面原生滚动）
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

    noop() {},

    handleSkillChange(event) {
        const index = Number(event.detail.value);
        if (!this.data.skills[index]) return;
        const form = this.data.form;
        form.skill = this.data.skills[index].name;
        this.setData({ form: form, skillIndex: index });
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
        const errors = this.validate();
        const fieldClass = { title: '', company: '', salary: '', city: '', desc: '' };
        const errorKeys = Object.keys(errors);
        for (let i = 0; i < errorKeys.length; i += 1) {
            fieldClass[errorKeys[i]] = 'error';
        }
        if (errorKeys.length > 0) {
            this.setData({ errors: errors, fieldClass: fieldClass, formError: '请完善标红的必填项' });
            return;
        }
        // 与发布页一致：编辑后的岗位文本同样要做内容安全检测
        const form = this.data.form;
        const checkResult = await security.checkAll([form.title, form.desc, form.company], { scene: 1 });
        if (!checkResult.pass) {
            toast.show(checkResult.reason);
            return;
        }
        this.setData({ submitting: true, submitText: '保存中...', formError: '', errors: {}, fieldClass: fieldClass });
        const original = data.getJob(this.data.jobId);
        const oldTags = original && Array.isArray(original.tags) ? original.tags : [];
        const tags = [form.skill];
        for (let i = 0; i < oldTags.length; i += 1) {
            if (oldTags[i] !== form.skill && tags.indexOf(oldTags[i]) < 0) tags.push(oldTags[i]);
        }
        const saved = data.updateJob(this.data.jobId, {
            title: form.title.trim(),
            company: form.company.trim(),
            salary: form.salary.trim(),
            city: form.city.trim(),
            type: form.type === 'campus' ? 'campus' : 'social',
            skill: form.skill,
            desc: form.desc.trim(),
            deadline: form.deadline || '长期有效',
            location: (form.location || '').trim(),
            locationName: form.locationName || '',
            latitude: form.latitude || '',
            longitude: form.longitude || '',
            tags: tags.slice(0, 4)
        });
        this.setData({ submitting: false, submitText: '保存修改' });
        if (!saved) {
            this.setData({ formError: '保存失败，请稍后重试' });
            return;
        }
        toast.show('职位已更新');
        const self = this;
        setTimeout(() => self.goBack(), 700);
    },

    toggleStatus() {
        const next = this.data.offline ? 'online' : 'offline';
        const saved = data.setJobStatus(this.data.jobId, next);
        if (!saved) {
            toast.show('操作失败，请重试');
            return;
        }
        const offline = next === 'offline';
        this.setData({
            offline: offline,
            statusBadgeClass: offline ? 'badge-off' : '',
            statusText: offline ? '已下架' : '在招中',
            statusHint: offline ? '下架后求职者将看不到该职位，投递记录仍保留' : '在招中的职位会出现在首页、搜索与职位列表中',
            statusBtnText: offline ? '重新上架' : '下架职位'
        });
        toast.show(offline ? '职位已下架' : '职位已重新上架');
    },

    goBack() {
        wx.navigateBack({
            fail: () => wx.reLaunch({ url: '/pages/jobs/jobs' })
        });
    }
});
