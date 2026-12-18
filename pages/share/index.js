const api = require('../../lib/api');
const card = require('../../lib/share');

Page({
  data: {ready: false, error: '', cover: '', title: '', link: ''},
  onLoad(options) {
    card.hide();
    this.key = options.share || '';
  },
  onShow() {
    this.requestId = (this.requestId || 0) + 1;
    return this.load(this.requestId);
  },
  onHide() {
    this.invalidate();
    card.hide();
    this.setData({ready: false, cover: '', title: '', link: ''});
  },
  onUnload() {
    this.invalidate();
  },
  invalidate() {
    this.requestId++;
    this.message = null;
    this.verifiedToken = '';
  },
  async load(id) {
    const token = api.token();
    this.setData({ready: false, error: ''});
    try {
      if (!api.uuid.test(this.key)) throw new Error('分享入口无效，请返回画册重试。');
      if (!token) throw new Error('请在小程序首页登录后再分享。');
      const granted = await api.request('read/' + this.key + '/share/', {method: 'POST'});
      if (this.requestId !== id) return;
      if (api.token() !== token) throw new Error('登录状态已变化，请返回书架重试。');
      if (granted.url !== '/ebook/read/' + this.key + '/') throw new Error('分享链接无效。');
      const message = await card.publicCard(this.key);
      if (this.requestId !== id) return;
      if (api.token() !== token) throw new Error('登录状态已变化，请返回书架重试。');
      this.verifiedToken = token;
      this.message = message;
      this.setData({ready: true, cover: message.imageUrl, title: message.title, link: api.origin + granted.url});
      wx.showShareMenu({menus: ['shareAppMessage']});
    } catch (e) {
      if (this.requestId === id) this.setData({error: e.status === 401 ? '登录已过期，请返回小程序首页重新登录。' : e.message});
    }
  },
  canShare() {
    return this.data.ready && this.message && this.verifiedToken && this.verifiedToken === api.token();
  },
  copy() {
    if (this.canShare()) wx.setClipboardData({data: this.data.link});
  },
  onShareAppMessage() {
    if (this.canShare()) return this.message;
    card.hide();
  },
});
