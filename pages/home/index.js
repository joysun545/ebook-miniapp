const api = require('../../lib/api');

const pcCode = /^EBOOK-PC:([a-f0-9]{32})$/;
const modal = options => new Promise((resolve, reject) => wx.showModal({
  ...options, success: result => resolve(result.confirm), fail: reject,
}));
const camera = () => new Promise(resolve => wx.scanCode({
  onlyFromCamera: true, scanType: ['qrCode'],
  success: result => resolve(result.result || ''),
  fail: () => resolve(null),
}));

Page({
  data: {account: null, rows: [], query: '', working: false, error: ''},
  onShow() { if (api.token()) void this.run(() => this.refresh()); },
  async run(action) {
    if (this.data.working) return;
    this.setData({working: true, error: ''});
    try { await action(); } catch (error) {
      if (error.status === 401) this.setData({account: null, rows: []});
      this.setData({error: error.message || '操作未完成，请重试'});
    } finally { this.setData({working: false}); }
  },
  signIn() {
    return this.run(async () => { await api.login(); await this.refresh(); });
  },
  signOut() {
    api.clear();
    this.all = [];
    this.setData({account: null, rows: [], query: '', error: ''});
  },
  async refresh() {
    const account = await api.request('me/');
    this.setData({account});
    this.all = account.admin ? [] : (await api.request('books/')).books;
    this.filter(this.data.query);
  },
  search(event) { this.filter(event.detail.value); },
  filter(query) {
    const rows = (this.all || []).filter(book => book.title.toLowerCase().includes(query.trim().toLowerCase()))
      .map(book => ({
        ...book,
        cover: book.cover?.startsWith('/') ? api.origin + book.cover : book.cover,
        units: book.pages.reduce((total, page) => total + (page.spread ? 2 : 1), 0),
      }));
    this.setData({rows, query});
  },
  scan() {
    return this.run(async () => {
      if (!api.token()) { await api.login(); await this.refresh(); }
      const raw = await camera();
      if (raw === null) return;
      const match = pcCode.exec(raw);
      if (!match) throw new Error('请扫描 E·BOOK 网页「用 E·BOOK 小程序扫码」显示的二维码');
      const endpoint = 'miniapp-pc/' + match[1] + '/';
      const details = await api.request(endpoint + 'inspect/');
      const approved = await modal({
        title: '确认电脑登录',
        content: '确认是你本人发起的登录。请核对电脑上的代码 ' + details.code + '，账号 ' + details.account + '。',
        confirmText: '确认登录',
      });
      await api.request(endpoint + 'confirm/', {method: 'POST', data: {action: approved ? 'approve' : 'deny'}});
      if (approved) wx.showToast({title: '电脑登录已确认'});
    });
  },
  read(event) {
    const {id, share} = event.currentTarget.dataset;
    const query = share ? 'share=' + encodeURIComponent(share) : 'book=' + encodeURIComponent(id);
    wx.navigateTo({url: '/pages/reader/index?' + query});
  },
  openAdmin() {
    if (this.data.account?.admin) wx.navigateTo({url: '/pages/admin/index'});
  },
  openWeb(event) {
    return this.run(async () => {
      const book = event.currentTarget.dataset.id;
      const result = await api.request('bridge/', {method: 'POST', data: {client: 'miniapp', ...(book ? {book} : {})}});
      const entry = api.webBridgeEntry(result?.url);
      if (!entry) throw new Error('服务器未返回有效的工作台登录凭证，请稍后重试');
      wx.navigateTo({url: '/pages/web/index?entry=' + encodeURIComponent(entry)});
    });
  },
  onShareAppMessage(event) {
    const key = event.target?.dataset.share;
    return api.uuid.test(key || '') ? {
      title: event.target.dataset.title,
      path: '/pages/reader/index?share=' + key,
    } : {title: 'E·BOOK 企业画册', path: '/pages/home/index'};
  },
});
