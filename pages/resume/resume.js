const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');
const security = require('../../utils/content-security.js');

const SECTION_DEFS = [
    {
        key: 'education',
        title: '教育经历',
        fields: [
            { key: 'school', label: '学校', placeholder: '如：华南理工大学' },
            { key: 'major', label: '专业', placeholder: '如：计算机科学与技术' },
            { key: 'degree', label: '学历', placeholder: '如：本科 / 硕士' },
            { key: 'period', label: '时间', placeholder: '如：2018-2022' }
        ]
    },
    {
        key: 'works',
        title: '工作经历',
        fields: [
            { key: 'company', label: '公司', placeholder: '如：某智能终端厂商' },
            { key: 'role', label: '岗位', placeholder: '如：系统开发工程师' },
            { key: 'period', label: '时间', placeholder: '如：2022-至今' },
            { key: 'desc', label: '工作内容', placeholder: '简单描述你负责的事情和成果', multiline: true }
        ]
    },
    {
        key: 'projects',
        title: '项目经历',
        fields: [
            { key: 'name', label: '项目名称', placeholder: '如：开源鸿蒙设备互联样例' },
            { key: 'role', label: '担任角色', placeholder: '如：核心开发' },
            { key: 'period', label: '时间', placeholder: '如：2025' },
            { key: 'desc', label: '项目描述', placeholder: '做了什么、用了什么技术、结果如何', multiline: true }
        ]
    }
];

const BASIC_FIELDS = [
    { key: 'name', label: '姓名', placeholder: '填写真实姓名，方便企业联系' },
    { key: 'intent', label: '求职意向', placeholder: '如：OpenHarmony 系统开发工程师' },
    { key: 'city', label: '意向城市', placeholder: '如：深圳' },
    { key: 'phone', label: '联系电话', placeholder: '如：13800000001' },
    { key: 'email', label: '邮箱', placeholder: '如：name@example.com' }
];

function getDef(key) {
    for (let i = 0; i < SECTION_DEFS.length; i += 1) {
        if (SECTION_DEFS[i].key === key) return SECTION_DEFS[i];
    }
    return null;
}

function joinParts(parts) {
    const list = [];
    for (let i = 0; i < parts.length; i += 1) {
        if (parts[i]) list.push(parts[i]);
    }
    return list.join(' · ');
}

function formatSize(size) {
    if (typeof size !== 'number' || size <= 0) return '未知大小';
    if (size < 1024) return size + ' B';
    if (size < 1024 * 1024) return (Math.round(size / 1024 * 10) / 10) + ' KB';
    return (Math.round(size / 1024 / 1024 * 10) / 10) + ' MB';
}

function extOf(name) {
    if (typeof name !== 'string') return '';
    const dot = name.lastIndexOf('.');
    return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

// 是否支持用微信内置文档预览打开
function canPreview(ext) {
    return ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt'].indexOf(ext) >= 0;
}

Page({
    data: {
        loggedIn: false,
        isSeeker: true,
        showMain: false,
        showRecruiterPrompt: false,
        basicFields: BASIC_FIELDS,
        resume: null,
        sections: [],
        percent: 0,
        percentText: '0%',
        checkFields: [],
        missingText: '',
        previewName: '未填写姓名',
        previewIntent: '未填写求职意向',
        previewContact: '',
        previewIntro: '还没有填写自我评价',
        previewSkills: [],
        previewHasSkills: false,
        skillInput: '',
        updatedText: '',
        // 简历附件
        attachViews: [],
        hasAttachments: false,
        attachCountText: '0 / 5',
        showAttachRemove: false,
        attachRemoveId: '',
        // 子条目编辑器
        editorOpen: false,
        editorTitle: '添加经历',
        editorFields: [],
        editorSection: '',
        editorIndex: -1,
        editorHint: ''
    },

    onShow() {
        this.load();
    },

    load() {
        if (!data.isLoggedIn()) {
            this.setData({ loggedIn: false, isSeeker: true, showMain: false, showRecruiterPrompt: false, sections: [], attachViews: [], hasAttachments: false, showAttachRemove: false });
            return;
        }
        const role = data.getRole();
        if (role !== 'seeker') {
            this.setData({ loggedIn: true, isSeeker: false, showMain: false, showRecruiterPrompt: true, sections: [], attachViews: [], hasAttachments: false, showAttachRemove: false });
            return;
        }
        const resume = data.getResume();
        this.setData({
            loggedIn: true,
            isSeeker: true,
            showMain: true,
            showRecruiterPrompt: false,
            resume: resume,
            skillInput: '',
            updatedText: resume.updatedAt ? ('上次保存：' + resume.updatedAt) : '还没有保存过简历'
        });
        this.refresh(resume);
    },

    // 所有展示字段在 JS 里算好，WXML 只绑定简单变量
    refresh(resume) {
        const completeness = data.getResumeCompleteness(resume);
        const checkFields = [];
        const missing = [];
        for (let i = 0; i < completeness.fields.length; i += 1) {
            const field = completeness.fields[i];
            checkFields.push({
                key: field.key,
                label: field.label,
                done: field.done,
                className: field.done ? 'check-chip done' : 'check-chip',
                stateText: field.done ? '✓' : '○'
            });
            if (!field.done) missing.push(field.label);
        }
        const sections = [];
        for (let s = 0; s < SECTION_DEFS.length; s += 1) {
            const def = SECTION_DEFS[s];
            const raw = resume[def.key] || [];
            const items = [];
            for (let k = 0; k < raw.length; k += 1) {
                const entry = raw[k];
                let titleText = '';
                let metaText = '';
                let descText = '';
                if (def.key === 'education') {
                    titleText = entry.school || '未填写学校';
                    metaText = joinParts([entry.major, entry.degree, entry.period]);
                } else if (def.key === 'works') {
                    titleText = entry.company || '未填写公司';
                    metaText = joinParts([entry.role, entry.period]);
                    descText = entry.desc || '';
                } else {
                    titleText = entry.name || '未填写项目名称';
                    metaText = joinParts([entry.role, entry.period]);
                    descText = entry.desc || '';
                }
                items.push({
                    id: entry.id || ('entry_' + s + '_' + k),
                    sectionKey: def.key,
                    titleText: titleText,
                    metaText: metaText,
                    descText: descText,
                    showDesc: descText !== ''
                });
            }
            sections.push({
                key: def.key,
                title: def.title,
                items: items,
                isEmpty: items.length === 0,
                countText: items.length + ' 条'
            });
        }
        const skills = [];
        for (let i = 0; i < resume.skills.length; i += 1) {
            skills.push({ name: resume.skills[i], className: 'skill-chip' });
        }
        const basicFields = [];
        for (let i = 0; i < BASIC_FIELDS.length; i += 1) {
            const field = BASIC_FIELDS[i];
            basicFields.push({
                key: field.key,
                label: field.label,
                placeholder: field.placeholder,
                value: resume[field.key] || ''
            });
        }
        const attachViews = [];
        const attachments = Array.isArray(resume.attachments) ? resume.attachments : [];
        for (let i = 0; i < attachments.length; i += 1) {
            const item = attachments[i];
            const ext = item.ext || extOf(item.name);
            attachViews.push({
                id: item.id,
                name: item.name,
                extText: ext ? ext.toUpperCase() : '文件',
                sizeText: formatSize(item.size),
                previewable: canPreview(ext),
                canPreviewClass: canPreview(ext) ? 'attach-btn' : 'attach-btn disabled'
            });
        }
        this.setData({
            basicFields: basicFields,
            attachViews: attachViews,
            hasAttachments: attachViews.length > 0,
            attachCountText: attachViews.length + ' / ' + data.RESUME_ATTACH_LIMIT,
            sections: sections,
            percent: completeness.percent,
            percentText: completeness.percent + '%',
            checkFields: checkFields,
            missingText: missing.length === 0 ? '信息已填全，可以放心投递了' : ('还缺：' + missing.join('、')),
            previewName: resume.name || '未填写姓名',
            previewIntent: resume.intent || '未填写求职意向',
            previewContact: joinParts([resume.city, resume.phone, resume.email]),
            previewIntro: resume.intro || '还没有填写自我评价',
            previewSkills: skills,
            previewHasSkills: skills.length > 0
        });
    },

    onBasicInput(event) {
        const key = event.currentTarget.dataset.key;
        const resume = Object.assign({}, this.data.resume);
        resume[key] = event.detail.value;
        this.setData({ resume: resume });
        this.refresh(resume);
    },

    onIntroInput(event) {
        const resume = Object.assign({}, this.data.resume);
        resume.intro = event.detail.value;
        this.setData({ resume: resume });
        this.refresh(resume);
    },

    onSkillInput(event) {
        this.setData({ skillInput: event.detail.value });
    },

    addSkill() {
        const value = this.data.skillInput.trim();
        if (value === '') {
            toast.show('请输入技能名称');
            return;
        }
        const resume = Object.assign({}, this.data.resume);
        const skills = resume.skills.slice();
        if (skills.indexOf(value) >= 0) {
            toast.show('这个技能已经添加过了');
            return;
        }
        if (skills.length >= 20) {
            toast.show('最多添加 20 个技能');
            return;
        }
        skills.push(value);
        resume.skills = skills;
        this.setData({ resume: resume, skillInput: '' });
        this.refresh(resume);
    },

    removeSkill(event) {
        const value = event.currentTarget.dataset.name;
        const resume = Object.assign({}, this.data.resume);
        const skills = resume.skills.slice();
        const index = skills.indexOf(value);
        if (index < 0) return;
        skills.splice(index, 1);
        resume.skills = skills;
        this.setData({ resume: resume });
        this.refresh(resume);
    },

    openAdd(event) {
        this.openEditor(event.currentTarget.dataset.key, -1);
    },

    openEdit(event) {
        const key = event.currentTarget.dataset.key;
        const index = Number(event.currentTarget.dataset.index);
        this.openEditor(key, index);
    },

    openEditor(key, index) {
        const def = getDef(key);
        if (!def) return;
        const raw = this.data.resume[key] || [];
        const source = index >= 0 && index < raw.length ? raw[index] : {};
        const fields = [];
        for (let i = 0; i < def.fields.length; i += 1) {
            const field = def.fields[i];
            fields.push({
                key: field.key,
                label: field.label,
                placeholder: field.placeholder,
                value: source[field.key] || '',
                multiline: field.multiline === true
            });
        }
        this.setData({
            editorOpen: true,
            editorSection: key,
            editorIndex: index,
            editorTitle: (index >= 0 ? '编辑' : '添加') + def.title,
            editorHint: '填写后会保存到当前账号的简历里',
            editorFields: fields
        });
    },

    onEditorInput(event) {
        const key = event.currentTarget.dataset.key;
        const value = event.detail.value;
        const fields = [];
        for (let i = 0; i < this.data.editorFields.length; i += 1) {
            const field = this.data.editorFields[i];
            fields.push({
                key: field.key,
                label: field.label,
                placeholder: field.placeholder,
                value: field.key === key ? value : field.value,
                multiline: field.multiline
            });
        }
        this.setData({ editorFields: fields });
    },

    closeEditor() {
        this.setData({ editorOpen: false });
    },

    noop() {},

    saveEditor() {
        const def = getDef(this.data.editorSection);
        if (!def) return;
        const entry = {};
        let hasValue = false;
        for (let i = 0; i < this.data.editorFields.length; i += 1) {
            const field = this.data.editorFields[i];
            const value = String(field.value || '').trim();
            entry[field.key] = value;
            if (value !== '') hasValue = true;
        }
        if (!hasValue) {
            toast.show('至少填写一项内容');
            return;
        }
        const resume = Object.assign({}, this.data.resume);
        const list = (resume[def.key] || []).slice();
        entry.id = 'e' + Date.now() + Math.floor(Math.random() * 1000);
        const index = this.data.editorIndex;
        if (index >= 0 && index < list.length) {
            entry.id = list[index].id || entry.id;
            list[index] = entry;
        } else {
            list.push(entry);
        }
        resume[def.key] = list;
        this.setData({ resume: resume, editorOpen: false });
        this.refresh(resume);
        toast.show('已加入简历，记得保存');
    },

    removeEntry(event) {
        const key = event.currentTarget.dataset.key;
        const index = Number(event.currentTarget.dataset.index);
        const resume = Object.assign({}, this.data.resume);
        const list = (resume[key] || []).slice();
        if (index < 0 || index >= list.length) return;
        list.splice(index, 1);
        resume[key] = list;
        this.setData({ resume: resume });
        this.refresh(resume);
        toast.show('已删除该条经历');
    },

    // 从微信聊天会话选择文档/图片作为简历附件
    chooseAttachment() {
        const self = this;
        const resume = Object.assign({}, this.data.resume);
        const attachments = Array.isArray(resume.attachments) ? resume.attachments.slice() : [];
        if (attachments.length >= data.RESUME_ATTACH_LIMIT) {
            toast.show('最多上传 ' + data.RESUME_ATTACH_LIMIT + ' 个附件');
            return;
        }
        if (typeof wx.chooseMessageFile !== 'function') {
            toast.show('当前环境不支持文件选择，请在微信中打开');
            return;
        }
        wx.chooseMessageFile({
            count: 1,
            type: 'file',
            success(res) {
                const files = res && res.tempFiles ? res.tempFiles : [];
                if (files.length === 0) return;
                const file = files[0];
                const size = typeof file.size === 'number' ? file.size : 0;
                if (size > data.RESUME_ATTACH_MAX_SIZE) {
                    toast.show('单个附件不能超过 20MB');
                    return;
                }
                const name = file.name || ('附件_' + Date.now());
                const ext = extOf(name);
                const doSave = function (path) {
                    attachments.push({
                        id: 'f' + Date.now() + Math.floor(Math.random() * 1000),
                        name: name,
                        path: path,
                        ext: ext,
                        size: size,
                        uploadedAt: new Date().toLocaleString()
                    });
                    resume.attachments = attachments;
                    self.setData({ resume: resume });
                    self.refresh(resume);
                    toast.show('附件已加入简历，记得保存');
                };
                // 优先持久化临时文件，失败时退回临时路径（当前会话内仍可查看）
                try {
                    const manager = wx.getFileSystemManager();
                    manager.saveFile({
                        tempFilePath: file.path,
                        success: function (saved) { doSave(saved.savedFilePath); },
                        fail: function () { doSave(file.path); }
                    });
                } catch (err) {
                    doSave(file.path);
                }
            },
            fail() {
                // 用户取消选择，不打扰
            }
        });
    },

    previewAttachment(event) {
        const id = event.currentTarget.dataset.id;
        const attachments = this.data.resume.attachments || [];
        let target = null;
        for (let i = 0; i < attachments.length; i += 1) {
            if (attachments[i].id === id) target = attachments[i];
        }
        if (!target) return;
        const ext = target.ext || extOf(target.name);
        if (!canPreview(ext)) {
            toast.show('此格式暂不支持在线预览');
            return;
        }
        wx.openDocument({
            filePath: target.path,
            fileType: ext,
            showMenu: true,
            fail() {
                toast.show('预览失败，请保存简历后在微信中打开');
            }
        });
    },

    removeAttachment(event) {
        const id = event.currentTarget.dataset.id;
        // 用页面内确认条代替 wx.showModal，保持预览环境一致
        this.setData({ attachRemoveId: id, showAttachRemove: true });
    },

    cancelRemoveAttachment() {
        this.setData({ showAttachRemove: false, attachRemoveId: '' });
    },

    confirmRemoveAttachment() {
        const id = this.data.attachRemoveId;
        const resume = Object.assign({}, this.data.resume);
        const list = Array.isArray(resume.attachments) ? resume.attachments : [];
        const next = [];
        for (let i = 0; i < list.length; i += 1) {
            if (list[i].id !== id) next.push(list[i]);
        }
        resume.attachments = next;
        this.setData({ resume: resume, showAttachRemove: false, attachRemoveId: '' });
        this.refresh(resume);
        toast.show('已移除附件，记得保存');
    },

    async save() {
        const resume = this.data.resume;
        if (!resume) return;
        // 收集所有会展示给企业的文本（含经历描述），逐个送内容安全检测
        const texts = [resume.intro || '', resume.intent || '', resume.city || ''];
        const groups = [resume.education, resume.works, resume.projects];
        for (let g = 0; g < groups.length; g += 1) {
            const list = Array.isArray(groups[g]) ? groups[g] : [];
            for (let i = 0; i < list.length; i += 1) {
                const item = list[i] || {};
                const keys = ['school', 'major', 'degree', 'company', 'role', 'name', 'desc', 'period'];
                for (let k = 0; k < keys.length; k += 1) {
                    if (typeof item[keys[k]] === 'string' && item[keys[k]] !== '') texts.push(item[keys[k]]);
                }
            }
        }
        const checkResult = await security.checkAll(texts, { scene: 1 });
        if (!checkResult.pass) {
            toast.show(checkResult.reason);
            return;
        }
        if (!data.saveResume(resume)) {
            toast.show('保存失败，请重试');
            return;
        }
        const saved = data.getResume();
        this.setData({
            resume: saved,
            updatedText: '上次保存：' + saved.updatedAt
        });
        this.refresh(saved);
        toast.show('简历已保存');
    },

    goLogin() {
        wx.navigateTo({ url: '/pages/login/login?redirect=/pages/resume/resume' });
    },

    goJobs() {
        wx.reLaunch({ url: '/pages/jobs/jobs' });
    },

    // 简历智能优化：本地规则诊断，不需要 API Key
    goAiOptimize() {
        wx.navigateTo({ url: '/pages/ai-resume/ai-resume' });
    }
});
