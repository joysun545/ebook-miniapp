const api = require('../../lib/api');
const card = require('../../lib/share');

const pcCode = /^EBOOK-PC:([a-f0-9]{32})$/;
const modal = options => new Promise((resolve, reject) => wx.showModal({
  ...options, success: result => resolve(result.confirm), fail: reject,
}));
function absoluteImage(value) {
  return value?.startsWith('/') ? api.origin + value : value;
}

function quotaLabel(account) {
  const {capacity, usage} = account;
  if (!account.can_create_books || !capacity || !usage) return '';
  const tier = capacity.code === 'trial' ? '24小时试用' : capacity.code + '级权限';
  const expiry = capacity.expires_at ? new Date(capacity.expires_at).toLocaleString('zh-CN') : '';
  const status = !capacity.active ? '已冻结' : !account.usable ? '已超容量' : '';
  return [tier, usage.books + '/' + capacity.books + ' 本', usage.pages + '/' + capacity.pages + ' 页', expiry, status]
    .filter(Boolean).join(' · ');
}

const camera = () => new Promise(resolve => wx.scanCode({
  onlyFromCamera: true, scanType: ['qrCode'],
  success: result => resolve(result.result || ''),
  fail: () => resolve(null),
}));

Page({
  data: {demoPage:0, localPages:[], account: null, rows: [], total: 0, quota: '', query: '', working: false, error: ''},
  onShow() { if (api.token()) void this.run(() => this.refresh()); },
  async run(action) {
    if (this.data.working) return;
    this.setData({working: true, error: ''});
    try { await action(); } catch (error) {
      if (error.status === 401) this.setData({account: null, rows: []});
      this.setData({error: error.message || '操作未完成，请重试'});
    } finally { this.setData({working: false}); }
  },
  turnSample(event) { this.setData({demoPage:event.detail.current}); },
  tryAlbum() {
    wx.chooseMedia({count:9, mediaType:['image'], sourceType:['album'],
      success: r => this.setData({localPages:r.tempFiles.map(f=>f.tempFilePath),demoPage:0})});
  },
  resetSample() { this.setData({localPages:[],demoPage:0}); },
  signIn() {
    return this.run(async () => { await api.login(); await this.refresh(); });
  },
  signOut() {
    api.clear();
    this.all = [];
    this.setData({account: null, rows: [], total: 0, quota: '', query: '', error: ''});
  },
  async refresh() {
    const account = await api.request('me/');
    this.setData({account: {...account, avatar_url: absoluteImage(account.avatar_url)}, quota: quotaLabel(account)});
    this.all = account.admin ? [] : (await api.request('books/')).books;
    this.filter(this.data.query);
  },
  search(event) { this.filter(event.detail.value); },
  filter(query) {
    const rows = (this.all || []).filter(book => book.title.toLowerCase().includes(query.trim().toLowerCase()))
      .map(book => ({
        ...book,
        cover: absoluteImage(book.cover),
        units: book.pages.reduce((total, page) => total + (page.spread ? 2 : 1), 0),
      }));
    this.setData({rows, query, total: (this.all || []).length});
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
  openNative(event) {
    const {id, section} = event.currentTarget.dataset;
    return this.run(() => this.openEditor(id, section));
  },
  createBook() {
    return this.run(async () => {
      const title = await new Promise(resolve => wx.showModal({
        title: '创建画册', editable: true, placeholderText: '画册名称',
        content: '我的画册', confirmText: '创建',
        success: result => resolve(result.confirm ? (result.content || '').trim() : ''),
        fail: () => resolve(''),
      }));
      if (!title) return;
      const book = await api.request('books/', {method: 'POST', data: {title}});
      try { await this.openEditor(book.id); }
      catch (error) { await this.refresh(); throw error; }
    });
  },
  openEditor(book, section) {
    const url = book ? '/pages/editor/index?book=' + encodeURIComponent(book) :
      '/pages/' + (section === 'backgrounds' ? 'backgrounds' : 'profile') + '/index';
    return new Promise((resolve, reject) => wx.navigateTo({
      url, success: resolve, fail: () => reject(new Error('无法打开该页面，请重试')),
    }));
  },
  deleteBook(event) {
    return this.run(async () => {
      const book = this.data.rows.find(row => row.id === event.currentTarget.dataset.id);
      if (!book?.owned) return;
      const approved = await modal({
        title: '删除画册',
        content: '确定删除“' + book.title + '”？原分享链接将失效。',
        confirmText: '删除',
      });
      if (!approved) return;
      await api.request('books/' + book.id + '/', {method: 'DELETE', data: {revision: book.revision}});
      await this.refresh();
    });
  },
  onShareAppMessage(event) {
    const key = event.target?.dataset.share;
    const book = this.data.rows.find(row => row.share === key);
    return card.message(key, book?.title, card.cover(book, key));
  },
});
