const api = require('../../lib/api');
const card = require('../../lib/share');

Page({
  data: {ready: false, error: '', cover: '', title: '', link: ''},
  onLoad(options) {
    wx.hideShareMenu();
    const key = options.share || '';
    if (!api.uuid.test(key)) {
      this.setData({error: '分享入口无效，请返回画册重试。'});
      return;
    }
    this.key = key;
    void this.load();
  },
  async load() {
    try {
      if (!api.token()) throw new Error('请在小程序首页登录后再分享。');
      const granted = await api.request('read/' + this.key + '/share/', {method: 'POST'});
      const link = api.origin + '/ebook/read/' + this.key + '/';
      if (granted.url !== '/ebook/read/' + this.key + '/') throw new Error('分享链接无效。');
      const book = await api.request('native/read/' + this.key + '/', {auth: false});
      this.setData({ready: true, cover: card.cover(book, this.key), title: book.title, link});
      wx.showShareMenu({menus: ['shareAppMessage']});
    } catch (e) {
      this.setData({error: e.status === 401 ? '登录已过期，请返回小程序首页重新登录。' : e.message});
    }
  },
  copy() {
    if (this.data.ready) wx.setClipboardData({data: this.data.link});
  },
  onShareAppMessage() {
    if (this.data.ready && api.token()) return card.message(this.key, this.data.title, this.data.cover);
    return card.home();
  },
});
