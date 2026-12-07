const toast = require('../../utils/toast.js');

// 热门城市
const HOT_CITIES = [
    '北京', '上海', '广州', '深圳', '成都', '杭州', '重庆', '武汉', '西安', '南京', '苏州', '长沙'
];

// 按拼音首字母分组的城市（覆盖主要城市，可继续扩充）
const CITY_GROUPS = [
    { letter: 'A', cities: ['安庆', '鞍山', '安阳', '阿勒泰'] },
    { letter: 'B', cities: ['北京', '保定', '包头', '蚌埠', '本溪', '宝鸡', '北海', '滨州', '亳州', '百色'] },
    { letter: 'C', cities: ['成都', '重庆', '长沙', '长春', '常州', '赤峰', '承德', '沧州', '郴州', '潮州', '常熟', '慈溪'] },
    { letter: 'D', cities: ['大连', '东莞', '东营', '德州', '丹东', '大同', '大庆', '大理', '都江堰', '敦煌'] },
    { letter: 'E', cities: ['鄂尔多斯', '恩施', '鄂州', '厄瓜多尔'] },
    { letter: 'F', cities: ['福州', '佛山', '抚顺', '阜阳', '阜新', '防城港', '富阳'] },
    { letter: 'G', cities: ['广州', '桂林', '贵阳', '赣州', '广元', '广安', '固原', '甘孜', '格尔木'] },
    { letter: 'H', cities: ['杭州', '合肥', '海口', '哈尔滨', '呼和浩特', '湖州', '惠州', '衡阳', '黄冈', '黄山', '淮安', '淮北', '贺州', '河源', '菏泽', '鹤壁', '黑河', '邯郸', '汉中', '葫芦岛', '黄石', '怀化', '衡水'] },
    { letter: 'J', cities: ['济南', '吉林', '佳木斯', '江门', '荆州', '荆门', '九江', '嘉兴', '金华', '揭阳', '晋江', '晋城', '晋中', '景德镇', '焦作', '济宁'] },
    { letter: 'K', cities: ['昆明', '昆山', '开封', '喀什', '克拉玛依'] },
    { letter: 'L', cities: ['兰州', '洛阳', '泸州', '柳州', '丽江', '拉萨', '连云港', '临沂', '莱芜', '廊坊', '六安', '龙岩', '临汾', '辽阳', '漯河', '柳州'] },
    { letter: 'M', cities: ['绵阳', '马鞍山', '茂名', '牡丹江', '眉山', '满洲里'] },
    { letter: 'N', cities: ['南京', '南昌', '宁波', '南宁', '南通', '南阳', '内江'] },
    { letter: 'P', cities: ['平顶山', '盘锦', '莆田', '攀枝花', '萍乡', '濮阳'] },
    { letter: 'Q', cities: ['青岛', '泉州', '秦皇岛', '齐齐哈尔', '衢州', '清远', '钦州', '庆阳', '曲靖'] },
    { letter: 'R', cities: ['日照', '任丘', '瑞安', '荣成'] },
    { letter: 'S', cities: ['上海', '深圳', '苏州', '沈阳', '石家庄', '绍兴', '汕头', '三亚', '韶关', '宿迁', '宿州', '商丘', '上饶', '十堰', '三明', '松原', '四平', '绥化', '遂宁', '随州', '汕尾', '商洛'] },
    { letter: 'T', cities: ['天津', '唐山', '太原', '泰州', '台州', '滕州', '铜陵', '通辽', '通化', '铁岭', '天水'] },
    { letter: 'W', cities: ['武汉', '无锡', '温州', '乌鲁木齐', '芜湖', '潍坊', '威海', '梧州', '吴江', '万州', '渭南', '武威'] },
    { letter: 'X', cities: ['西安', '厦门', '徐州', '西宁', '湘潭', '襄阳', '新乡', '锡林浩特', '兴义', '宣城', '许昌', '孝感', '咸宁', '咸阳', '西双版纳'] },
    { letter: 'Y', cities: ['银川', '宜昌', '岳阳', '扬州', '烟台', '义乌', '榆林', '延安', '盐城', '营口', '阳泉', '玉溪', '运城', '云浮', '宜宾', '鹰潭'] },
    { letter: 'Z', cities: ['郑州', '珠海', '中山', '镇江', '湛江', '肇庆', '株洲', '张家口', '遵义', '淄博', '枣庄', '漳州', '舟山', '驻马店', '周口', '自贡', '资阳', '中卫', '张掖'] }
];

// 城市项预计算高亮 class（WXML 不放三元表达式）
function cityItems(names, currentCity) {
    const result = [];
    for (let i = 0; i < names.length; i += 1) {
        result.push({ name: names[i], itemClass: names[i] === currentCity ? 'chip-active' : '' });
    }
    return result;
}

Page({
    data: {
        hotCities: [],
        groups: [],
        letters: [],
        keyword: '',
        searchResults: [],
        showSearch: false,
        currentCity: ''
    },

    onLoad(options) {
        const letters = [];
        for (let i = 0; i < CITY_GROUPS.length; i += 1) {
            letters.push(CITY_GROUPS[i].letter);
        }
        // 找到来源页当前已选城市，用于高亮
        let currentCity = '';
        const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
        if (pages.length > 1) {
            const prev = pages[pages.length - 2];
            if (prev && prev.data && prev.data.form && prev.data.form.city) {
                currentCity = prev.data.form.city;
            }
        }
        const groups = [];
        for (let i = 0; i < CITY_GROUPS.length; i += 1) {
            groups.push({
                letter: CITY_GROUPS[i].letter,
                cities: cityItems(CITY_GROUPS[i].cities, currentCity)
            });
        }
        this.setData({
            letters: letters,
            currentCity: currentCity,
            hotCities: cityItems(HOT_CITIES, currentCity),
            groups: groups
        });
    },

    handleSearchInput(event) {
        const keyword = (event.detail.value || '').trim();
        const results = [];
        if (keyword !== '') {
            for (let i = 0; i < CITY_GROUPS.length; i += 1) {
                const cities = CITY_GROUPS[i].cities;
                for (let j = 0; j < cities.length; j += 1) {
                    if (cities[j].indexOf(keyword) >= 0 && results.indexOf(cities[j]) < 0) {
                        results.push(cities[j]);
                    }
                }
            }
        }
        this.setData({ keyword: keyword, searchResults: cityItems(results, this.data.currentCity), showSearch: keyword !== '' });
    },

    clearSearch() {
        this.setData({ keyword: '', searchResults: [], showSearch: false });
    },

    // 右侧字母索引：页面原生滚动到对应分组
    scrollToLetter(event) {
        const letter = event.currentTarget.dataset.letter;
        if (!letter) return;
        if (letter === '热') {
            if (typeof wx.pageScrollTo === 'function') {
                wx.pageScrollTo({ scrollTop: 0, duration: 200 });
            }
            return;
        }
        const query = wx.createSelectorQuery();
        query.select('#letter-' + letter).boundingClientRect();
        query.selectViewport().scrollOffset();
        query.exec(function (res) {
            if (!res || !res[0] || !res[1]) return;
            if (typeof wx.pageScrollTo === 'function') {
                wx.pageScrollTo({ scrollTop: res[1].scrollTop + res[0].top - 20, duration: 200 });
            }
        });
    },

    // 选中城市：回写到来源页表单并返回
    selectCity(event) {
        const city = event.currentTarget.dataset.city;
        if (!city) return;
        const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
        let applied = false;
        if (pages.length > 1) {
            const prev = pages[pages.length - 2];
            if (prev && typeof prev.applyCityPick === 'function') {
                prev.applyCityPick(city);
                applied = true;
            }
        }
        if (!applied) {
            toast.show('已选择 ' + city);
        }
        wx.navigateBack();
    }
});
