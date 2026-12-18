const api = require('../../lib/api');
const card = require('../../lib/share');

const turnDurations = {book: 680, lift: 760, slide: 320, fade: 280};

// Model the bent page as connected strips, with more curvature at the free edge.
function curlStrips(width) {
  const count = 10;
  const step = width / count;
  const poses = [
    {hinge: 4, bend: 46},
    {hinge: 34, bend: 68},
    {hinge: 87, bend: 33},
  ];
  const strips = Array.from({length: count}, (_, index) => ({
    index, offset: index * step, width: step + .35, pose: '',
  }));
  poses.forEach(({hinge, bend}, frame) => {
    let x = 0;
    let z = 0;
    strips.forEach(strip => {
      const angle = hinge + bend * ((strip.index + .5) / count) ** 1.5;
      const radians = angle * Math.PI / 180;
      strip.pose += `--x${frame}:${x - strip.offset}px;--z${frame}:${z}px;--a${frame}:${-angle}deg;`;
      x += step * Math.cos(radians);
      z += step * Math.sin(radians);
    });
  });
  return strips;
}

Page({
  data: {book: null, active: 0, sheet: null, outgoing: null, leaf: null, turnClass: '', topInset: 0, error: '', fullscreen: false, loggedIn: false, busy: false, zoom: 1, viewport: {width: 0, height: 0}},
  onLoad({book, share, sample}) {
    card.hide();
    this.measureInsets();
    if (sample === '1') {
      this.setData({book: require('./sample')});
      this.move(0);
      return;
    }
    const key = share || book || '';
    if (!api.uuid.test(key)) {
      this.setData({error: '无效的画册链接'});
      return;
    }
    this.share = share || '';
    this.route = share ? 'read/' + key + '/' : 'books/' + key + '/';
    void this.load();
  },
  onReady() { this.measure(); },
  onResize() {
    clearTimeout(this.turnTimer);
    this.setData({outgoing: null, leaf: null, turnClass: ''});
    this.measureInsets();
  },
  measureInsets() {
    const capsule = wx.getMenuButtonBoundingClientRect();
    const statusBar = wx.getWindowInfo().statusBarHeight || 0;
    this.setData({topInset: capsule.bottom > statusBar ? capsule.bottom + 6 : statusBar + 44},
      () => this.measure());
  },
  measure() {
    wx.createSelectorQuery().in(this).select('.canvas').boundingClientRect(rect => {
      if (!rect?.width || !rect.height) return;
      this.setData({viewport: {width: rect.width, height: rect.height}});
      if (this.data.book) this.move(this.data.active, false);
    }).exec();
  },
  onUnload() {
    clearTimeout(this.refreshTimer);
    clearTimeout(this.turnTimer);
    this.pageSound?.destroy();
  },
  playTurn() {
    if (!this.pageSound) {
      this.pageSound = wx.createInnerAudioContext();
      this.pageSound.src = '/assets/page-turn.mp3';
    } else {
      this.pageSound.stop();
    }
    this.pageSound.play();
  },
  async load(refresh = false) {
    try {
      const book = await api.request('native/' + this.route, {auth: !this.share});
      if (!book.pages.length) throw new Error('该画册暂无页面');
      const index = Math.min(this.data.active, book.pages.length - 1);
      this.setData({book, error: ''});
      this.move(index, !refresh);
      this.measure();
      clearTimeout(this.refreshTimer);
      if (!this.share) this.refreshTimer = setTimeout(() => this.load(true), 240000);
      if (this.share && !refresh && api.token() && book.mode === 'shared' && book.share === this.share) {
        const token = api.token();
        try {
          // With a bearer token the reader endpoint verifies the active account
          // and records the visit. Anonymous readers never get sharing controls.
          const result = await api.request('read/' + this.share + '/');
          if (result.can_share === true && api.token() === token) {
            this.verifiedToken = token;
            this.setData({loggedIn: true});
          }
        } catch { /* An unavailable account must not prevent public reading. */ }
      }
    } catch (error) {
      this.setData({error: error.message});
    }
  },
  onShow() {
    if (this.verifiedToken && api.token() !== this.verifiedToken) this.setData({loggedIn: false});
  },
  shareBook() {
    if (this.data.loggedIn && this.verifiedToken === api.token()) card.open(this.share);
  },
  sizeSheet(index) {
    const {book, viewport, fullscreen} = this.data;
    const pages = book.pages;
    if (!Number.isInteger(index) || index < 0 || index >= pages.length) return;
    const [w, h] = (book.settings?.ratio || '3:4').split(':').map(Number);
    const background = book.background_render || {};
    const page = pages[index];
    const ratio = (w > 0 && h > 0 ? w / h : .75) * (page.spread ? 2 : 1);
    const width = Math.max(1, Math.min(viewport.width - (fullscreen ? 0 : 40),
      (viewport.height - (fullscreen ? 0 : 34)) * ratio));
    const color = background.colors?.[index]?.[0] || background.base_color || '';
    let cover = '';
    if (!fullscreen) {
      if (index === 0) cover = 'front';
      else if (index === pages.length - 1) cover = 'back';
    }
    return {...page, width, height: width / ratio, color, cover};
  },
  move(index, reset = true, transition = {}) {
    const sheet = this.sizeSheet(index);
    if (!sheet) return;
    this.setData({
      ...transition,
      active: index,
      sheet,
      ...(reset ? {zoom: 1, panX: 0, panY: 0} : {}),
      sceneColor: this.data.book.background_render?.scope === 'page' ? '' : sheet.color,
    });
  },
  turn(index) {
    const {book, active, sheet} = this.data;
    if (!Number.isInteger(index) || index < 0 || index >= book.pages.length || index === active) return;
    if (this.data.outgoing) return;
    const effect = book.settings?.effect || 'slide';
    const duration = Object.prototype.hasOwnProperty.call(turnDurations, effect) ? turnDurations[effect] : 0;
    const direction = index > active ? 'forward' : 'backward';
    const transition = duration && sheet ? {outgoing: sheet, turnClass: effect + ' ' + direction} : {};
    if (transition.outgoing && (effect === 'book' || effect === 'lift')) {
      const leaf = direction === 'forward' ? sheet : this.sizeSheet(index);
      transition.leaf = {...leaf, strips: curlStrips(leaf.width)};
    }
    this.move(index, true, transition);
    this.playTurn();
    if (transition.outgoing) {
      this.turnTimer = setTimeout(() => this.setData({outgoing: null, leaf: null, turnClass: ''}), duration + 30);
    }
  },
  touchStart(event) {
    this.swipeStart = this.data.zoom === 1 && event.touches.length === 1 ? event.touches[0] : null;
  },
  touchMove(event) {
    if (event.touches.length !== 1 || this.data.zoom > 1) this.swipeStart = null;
  },
  touchCancel() { this.swipeStart = null; },
  touchEnd(event) {
    const start = this.swipeStart;
    this.touchCancel();
    const end = event.changedTouches[0];
    if (!start || !end || this.data.zoom > 1) return;
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    if (Math.abs(dx) >= 38 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      this.turn(this.data.active + (dx < 0 ? 1 : -1));
    }
  },
  zoomIn() { this.setData({zoom: Math.min(4, this.data.zoom + .5)}); },
  zoomOut() {
    const zoom = Math.max(1, this.data.zoom - .5);
    this.setData(zoom === 1 ? {zoom, panX: 0, panY: 0} : {zoom});
  },
  pinch(event) {
    if (event.detail.source === 'touch' || event.detail.source === 'scale') {
      this.setData({zoom: event.detail.scale, panX: event.detail.x, panY: event.detail.y});
    }
  },
  resetReader() {
    clearTimeout(this.turnTimer);
    this.touchCancel();
    const hadDirectory = Boolean(this.data.directory);
    this.move(0, true, {directory: null, outgoing: null, leaf: null, turnClass: ''});
    if (hadDirectory) wx.nextTick(() => this.measure());
  },
  back() {
    if (getCurrentPages().length > 1) wx.navigateBack();
    else wx.reLaunch({url: '/pages/home/index'});
  },
  prev() { this.turn(this.data.active - 1); },
  next() { this.turn(this.data.active + 1); },
  fullscreen() {
    clearTimeout(this.turnTimer);
    this.setData({
      fullscreen: !this.data.fullscreen, directory: null, outgoing: null, leaf: null, turnClass: '',
      zoom: 1, panX: 0, panY: 0,
    }, () => this.measure());
  },
  toc() {
    const withTitles = this.data.book.pages.map((page, index) => ({title: page.title, index})).filter(page => page.title);
    if (!withTitles.length) { wx.showToast({title: '暂无目录', icon: 'none'}); return; }
    this.setData({directory: this.data.directory ? null : withTitles});
  },
  jump(event) { this.turn(Number(event.currentTarget.dataset.index)); this.setData({directory: null}); },
});
