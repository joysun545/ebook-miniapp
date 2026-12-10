const api = require('../../lib/api');
const card = require('../../lib/share');

Page({
  data: {book: null, active: 0, windowPages: [], error: '', fullscreen: false, loggedIn: false, busy: false},
  onLoad({book, share}) {
    const key = share || book || '';
    if (!api.uuid.test(key)) {
      this.setData({error: '无效的画册链接'});
      return;
    }
    this.share = share || '';
    this.route = share ? 'read/' + key + '/' : 'books/' + key + '/';
    this.setData({loggedIn: Boolean(api.token())});
    if (!api.token()) wx.hideShareMenu();
    void this.load();
  },
  onUnload() { clearTimeout(this.refreshTimer); },
  async load(refresh = false) {
    try {
      const book = await api.request('native/' + this.route, {auth: !this.share});
      if (!book.pages.length) throw new Error('该画册暂无页面');
      const index = Math.min(this.data.active, book.pages.length - 1);
      this.setData({book, error: ''});
      if (!refresh) wx.setNavigationBarTitle({title: book.title});
      this.move(index);
      clearTimeout(this.refreshTimer);
      if (!this.share) this.refreshTimer = setTimeout(() => this.load(true), 240000);
      if (this.share && api.token() && !refresh) void this.record();
    } catch (error) {
      this.setData({error: error.message});
    }
  },
  async record() {
    try { await api.request('read/' + this.share + '/'); }
    catch (error) {
      if (error.status === 401) { this.setData({loggedIn: false}); wx.hideShareMenu(); }
    }
  },
  move(index) {
    const pages = this.data.book.pages;
    if (!Number.isInteger(index) || index < 0 || index >= pages.length) return;
    const first = Math.max(0, Math.min(index - 1, pages.length - 3));
    this.setData({active: index, windowPages: pages.slice(first, first + 3), windowStart: first, windowIndex: index - first});
  },
  swipe(event) {
    if (event.detail.source === 'touch') this.move(this.data.windowStart + event.detail.current);
  },
  prev() { this.move(this.data.active - 1); },
  next() { this.move(this.data.active + 1); },
  fullscreen() { this.setData({fullscreen: !this.data.fullscreen}); },
  toc() {
    const withTitles = this.data.book.pages.map((page, index) => ({title: page.title, index})).filter(page => page.title);
    if (!withTitles.length) { wx.showToast({title: '暂无目录', icon: 'none'}); return; }
    this.setData({directory: this.data.directory ? null : withTitles});
  },
  jump(event) { this.move(Number(event.currentTarget.dataset.index)); this.setData({directory: null}); },
  async signIn() {
    if (this.data.busy) return;
    this.setData({busy: true});
    try {
      await api.login();
      const loggedIn = Boolean(api.token());
      this.setData({loggedIn});
      if (loggedIn) { wx.showShareMenu(); await this.record(); }
    } catch (error) {
      wx.showToast({title: error.message, icon: 'none'});
    } finally { this.setData({busy: false}); }
  },
  onShareAppMessage() {
    return this.data.loggedIn && api.token() && this.share
      ? card.message(this.share, this.data.book?.title, card.cover(this.data.book))
      : {title: 'E·BOOK 企业画册', path: '/pages/home/index'};
  },
});
