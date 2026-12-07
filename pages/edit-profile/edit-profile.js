const toast = require('../../utils/toast.js');
const data = require('../../utils/data.js');

const TEMPLATES = [
    {
        key: 'tech',
        name: '技术型',
        text: '专注 OpenHarmony 与 HarmonyOS 技术生态，熟悉 ArkTS 应用开发与系统框架。期待与优秀的团队一起，把技术想法变成真正可用的产品。'
    },
    {
        key: 'job',
        name: '求职型',
        text: '正在寻找鸿蒙相关技术岗位，具备良好的学习能力和团队协作意识。希望在实践中持续成长，为团队带来实际价值。'
    },
    {
        key: 'simple',
        name: '简洁型',
        text: '热爱技术，保持好奇。专注于开源鸿蒙生态，期待认识更多志同道合的伙伴。'
    }
];

Page({
    data: {
        avatarPath: '',
        nickname: '',
        intro: '',
        introLength: 0,
        skills: [],
        selectedSkills: [],
        templates: TEMPLATES,
        previewNickname: '未设置昵称',
        previewIntro: '这个人很低调，还没有留下简介',
        previewAvatarText: '?',
        saving: false,
        saveBtnText: '保存资料'
    },

    onLoad() {
        if (!data.requireLogin('/pages/edit-profile/edit-profile')) return;
        const profile = data.getProfile();
        const skills = [];
        const all = data.getSkills();
        const selected = profile.skills || [];
        for (let i = 0; i < all.length; i += 1) {
            const isSelected = selected.indexOf(all[i].name) >= 0;
            skills.push({ name: all[i].name, selected: isSelected, itemClass: isSelected ? 'selected' : '' });
        }
        this.setData({
            avatarPath: profile.avatarPath,
            nickname: profile.nickname,
            intro: profile.intro,
            introLength: profile.intro.length,
            skills: skills,
            selectedSkills: profile.skills || []
        }, this.updatePreview);
    },

    chooseAvatar() {
        const self = this;
        wx.chooseMedia({
            count: 1,
            mediaType: ['image'],
            sourceType: ['album', 'camera'],
            camera: 'front',
            success(res) {
                const temp = res.tempFiles[0].tempFilePath;
                const manager = wx.getFileSystemManager();
                manager.saveFile({
                    tempFilePath: temp,
                    success(saved) {
                        self.setData({ avatarPath: saved.savedFilePath });
                        toast.show('头像已上传');
                    },
                    fail() {
                        // 保存失败时仍使用临时路径，当前会话内可以正常显示。
                        self.setData({ avatarPath: temp });
                        toast.show('头像已选择');
                    }
                });
            },
            fail() {
                toast.show('已取消选择');
            }
        });
    },

    handleNicknameInput(event) {
        this.setData({ nickname: event.detail.value }, this.updatePreview);
    },

    handleIntroInput(event) {
        const value = event.detail.value;
        this.setData({ intro: value, introLength: value.length }, this.updatePreview);
    },

    clearIntro() {
        this.setData({ intro: '', introLength: 0 }, this.updatePreview);
    },

    applyTemplate(event) {
        const index = Number(event.currentTarget.dataset.index);
        const template = this.data.templates[index];
        if (!template) return;
        this.fillTemplate(template);
    },

    fillTemplate(template) {
        this.setData({ intro: template.text, introLength: template.text.length }, this.updatePreview);
        toast.show('已套用模板');
    },

    toggleSkill(event) {
        const name = event.currentTarget.dataset.name;
        const selected = this.data.selectedSkills.slice();
        const index = selected.indexOf(name);
        if (index >= 0) {
            selected.splice(index, 1);
        } else {
            if (selected.length >= 3) {
                toast.show('最多选择 3 个方向');
                return;
            }
            selected.push(name);
        }
        const skills = this.data.skills.slice();
        for (let i = 0; i < skills.length; i += 1) {
            skills[i].selected = selected.indexOf(skills[i].name) >= 0;
            skills[i].itemClass = skills[i].selected ? 'selected' : '';
        }
        this.setData({ selectedSkills: selected, skills: skills });
    },

    updatePreview() {
        const nickname = this.data.nickname.trim();
        const intro = this.data.intro.trim();
        const chars = Array.from(nickname);
        const shortIntro = intro.length > 48 ? intro.slice(0, 48) + '…' : intro;
        this.setData({
            previewNickname: nickname === '' ? '未设置昵称' : nickname,
            previewIntro: intro === '' ? '这个人很低调，还没有留下简介' : shortIntro,
            previewAvatarText: chars.length > 0 ? chars[0] : '?'
        });
    },

    save() {
        if (this.data.saving) return;
        if (this.data.nickname.trim() === '') {
            toast.show('请先填写昵称');
            return;
        }
        this.setData({ saving: true, saveBtnText: '保存中...' });
        const saved = data.saveProfile({
            nickname: this.data.nickname.trim(),
            intro: this.data.intro.trim(),
            avatarPath: this.data.avatarPath,
            skills: this.data.selectedSkills
        });
        if (!saved) {
            this.setData({ saving: false, saveBtnText: '保存资料' });
            toast.show('保存失败，请重试');
            return;
        }
        // 与「我的技能方向」保持同一份数据，两处修改不会互相覆盖
        data.saveMySkills(this.data.selectedSkills);
        toast.show('资料已保存');
        setTimeout(() => {
            wx.navigateBack();
        }, 600);
    }
});
