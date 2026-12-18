const api = require('../../lib/api');

Page({
  data: {entry: '', loading: true, error: ''},
  onLoad(options) {
    require('../../lib/share').hide();
    this.book = options.book || '';
    this.section = options.section || '';
    this.retry = options.retry === '1';
    if ((this.book && !api.uuid.test(this.book)) ||
        (this.section && !['backgrounds', 'profile'].includes(this.section))) {
      this.setData({loading: false, error: '画册入口无效，请返回重试。'});
      return;
    }
    void this.open();
  },
  async open() {
    this.setData({loading: true, error: ''});
    try {
      if (this.book || this.section !== 'profile') await api.requireCreator(true);
      const result = await api.request('bridge/', {
        method: 'POST', data: {client: 'miniapp', ...(this.book ? {book: this.book} : {}),
          ...(this.section ? {section: this.section} : {})},
      });
      const ticket = api.webBridgeEntry(result?.url);
      if (!ticket) throw new Error('无法取得工作台登录凭证，请返回重试。');
      const query = '&miniapp=1' + (this.book ? '&book=' + encodeURIComponent(this.book) : '')
        + (this.retry ? '&retry=1' : '');
      this.setData({entry: ticket + query});
    } catch (error) {
      this.setData({error: error.status === 401 ? '请返回小程序首页重新登录。' : error.message});
    } finally {
      this.setData({loading: false});
    }
  },
});
