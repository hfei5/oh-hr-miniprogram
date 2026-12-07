const data = require('../../utils/data.js');

// 生态企业独立页：企业列表，点进去看企业详情
Page({
    data: {
        companies: []
    },

    onShow() {
        wx.setNavigationBarTitle({ title: '生态企业' });
        const list = data.decorateCompanies(data.getCompanies());
        this.setData({ companies: list });
    },

    goCompany(event) {
        const id = event.currentTarget.dataset.id;
        if (!id) return;
        wx.navigateTo({ url: '/pages/company/company?id=' + id });
    }
});
