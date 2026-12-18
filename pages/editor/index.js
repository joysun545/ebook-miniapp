const api = require('../../lib/api');
const native = require('../../lib/native');

const choices = {
  theme: [['ivory','象牙白 · 画廊'], ['night','夜幕'], ['sage','雾青'], ['rose','烟紫'], ['ocean','深海'], ['gold','暖金']],
  effect: [['slide','平滑滑动'], ['fade','淡入淡出'], ['none','无动画'], ['book','仿真翻页'], ['lift','浮起']],
  ratio: [['3:4','3:4 竖版'], ['4:3','4:3 横版'], ['16:9','16:9 横版'], ['9:16','9:16 竖版'], ['1:1','1:1 方形'], ['210:297','A4 竖版'], ['custom','自定义比例']],
  fit: [['contain','完整显示'], ['cover','裁切铺满']],
  mode: [['fixed','固定背景'], ['gradient','渐变背景']],
  scope: [['scene','阅读场景'], ['page','书页'], ['both','场景与书页']],
};

Page({
  data: {book: null, selected: 0, busy: false, dirty: false, error: ''},
  run: native.run,
  onLoad({book}) {
    if (!api.uuid.test(book || '')) return this.setData({error: '画册入口无效'});
    this.path = 'books/' + book + '/';
    this.reload();
  },
  onUnload() {
    clearTimeout(this.saveTimer);
    clearTimeout(this.imageTimer);
    if (!this.data.busy && this.data.dirty) {
      void this.saveDraft().catch(error => wx.showToast({title: error.message || '保存失败', icon: 'none'}));
    }
  },
  reload() { if (this.path) return this.run(() => this.load()); },
  async load() {
    const result = await api.request('native/' + this.path);
    this.images = new Map(result.pages.map(page => [page.id, page]));
    this.show(result, false);
    this.scheduleImages();
  },
  scheduleImages() {
    clearTimeout(this.imageTimer);
    this.imageTimer = setTimeout(() => this.refreshImages(), 240000);
  },
  async refreshImages() {
    try {
      const result = await api.request('native/' + this.path);
      this.images = new Map(result.pages.map(page => [page.id, page]));
      this.render();
    } catch (error) { this.setData({error: error.message}); }
    finally { this.scheduleImages(); }
  },
  show(book, dirty) {
    this.setData({book, dirty, selected: Math.max(0, Math.min(this.data.selected, book.pages.length - 1))});
    this.render();
  },
  render() {
    const {book, selected} = this.data;
    if (!book) return;
    const page = book.pages[selected];
    const options = Object.fromEntries(Object.entries(choices).map(([key, values]) => {
      const value = key === 'fit' ? page?.fit : ['scope', 'mode'].includes(key) ? book.settings.background?.[key] : book.settings[key];
      const match = values.findIndex(([code]) => code === value);
      const index = match < 0 ? (key === 'ratio' ? values.length - 1 : 0) : match;
      return [key, {index, labels: values.map(row => row[1]), label: match < 0 && key === 'ratio' ? value : values[index][1]}];
    }));
    const [w, h] = (book.settings.ratio || '3:4').split(/[:：]/).map(Number);
    const background = book.settings.background || {};
    const metadata = this.backgroundAsset?.id === background.asset ? this.backgroundAsset : book.background_render;
    const source = background.mode !== 'none' ? native.image(metadata?.image_url) : '';
    const color = metadata?.colors?.[selected]?.[0] || metadata?.base_color || metadata?.color || '#e8ece3';
    const overlay = background.mode === 'gradient' ? color : '';
    const ratio = w > 0 && h > 0 ? Math.min(40, Math.max(.05, w * (page?.spread ? 2 : 1) / h)) : .75;
    this.setData({
      crop: this.crop(page, ratio), source, overlay, ratio, sceneColor: color,
      paperWidth: ratio < .7 ? Math.min(100, ratio * 125) : 100,
      sceneBackground: Boolean(source && background.scope !== 'page'),
      paperBackground: Boolean(source && background.scope !== 'scene'),
      options, page: page || null, pageImage: native.image(this.images?.get(page?.id)?.image_url),
      thumbs: book.pages.map(p => native.image(this.images?.get(p.id)?.thumb_url)),
    });
  },
  imageLoaded(e) {
    const {width, height} = e.detail;
    this.imageSizes ||= new Map();
    this.imageSizes.set(e.currentTarget.dataset.source, width / height);
    this.setData({crop: this.crop(this.data.page, this.data.ratio)});
  },
  crop(page, ratio) {
    const source = this.images?.get(page?.id)?.image_url;
    const aspect = this.imageSizes?.get(source);
    if (page?.fit !== 'cover' || !aspect) return '';
    const width = Math.max(100, aspect / ratio * 100);
    const height = Math.max(100, ratio / aspect * 100);
    return 'width:' + width + '%;height:' + height + '%;left:' +
      (100 - width) * page.focal_x / 100 + '%;top:' + (100 - height) * page.focal_y / 100 + '%;';
  },
  change(book) {
    if (this.data.busy) return;
    this.setData({error: ''});
    this.show(book, true);
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.save(), 900);
  },
  title(e) { this.change({...this.data.book, title: e.detail.value}); },
  select(e) { this.setData({selected: Number(e.currentTarget.dataset.index)}); this.render(); },
  pageField(e) {
    const key = e.currentTarget.dataset.key;
    const value = key.startsWith('focal_') ? Number(e.detail.value) : e.detail.value;
    const pages = this.data.book.pages.map((p, i) => i === this.data.selected ? {...p, [key]: value} : p);
    this.change({...this.data.book, pages});
  },
  async setting(e) {
    const {key} = e.currentTarget.dataset;
    const value = choices[key][Number(e.detail.value)][0];
    if (key === 'fit') return this.pageField({currentTarget: e.currentTarget, detail: {value}});
    if (key === 'scope') return this.backgroundField('scope', value);
    if (key === 'mode') {
      const {book, sceneColor} = this.data;
      const background = {...book.settings.background, mode: value};
      if (value === 'gradient' && !background.stops) background.stops = [{at: 0, color: sceneColor}, {at: 1, color: '#879e89'}];
      return this.change({...book, settings: {...book.settings, background}});
    }
    const {book} = this.data;
    if (value === 'custom') {
      const r = await native.dialog({title: '自定义宽高比', editable: true, content: book.settings.ratio, placeholderText: '例如 210:297'});
      if (r.confirm && r.content?.trim()) this.change({...book, settings: {...book.settings, ratio: r.content.trim()}});
    } else this.change({...book, settings: {...book.settings, [key]: value}});
  },
  backgroundField(key, value) {
    const {book} = this.data;
    const background = {...book.settings.background, [key]: value};
    this.change({...book, settings: {...book.settings, background}});
  },
  backgroundSlider(e) {
    const {key} = e.currentTarget.dataset;
    this.backgroundField(key, key === 'tint' ? e.detail.value / 100 : e.detail.value);
  },
  editStop(e) {
    const {index, key} = e.currentTarget.dataset;
    const stops = this.data.book.settings.background.stops.map(stop => ({...stop}));
    const input = e.detail.value.trim();
    if (key === 'color') {
      if (!/^#[0-9a-f]{6}$/i.test(input)) return this.setData({error: '颜色请填写 #RRGGBB'});
      stops[index].color = input;
    } else {
      const at = Number(input) / 100;
      if (!input || !(at > stops[index - 1]?.at && at < stops[index + 1]?.at)) {
        return this.setData({error: '节点位置须在相邻节点之间'});
      }
      stops[index].at = at;
    }
    this.backgroundField('stops', stops);
  },
  addStop() {
    const stops = this.data.book.settings.background.stops.slice();
    if (stops.length >= 5) return;
    let index = 0;
    for (let i = 1; i < stops.length - 1; i++) {
      if (stops[i + 1].at - stops[i].at > stops[index + 1].at - stops[index].at) index = i;
    }
    stops.splice(index + 1, 0, {at: (stops[index].at + stops[index + 1].at) / 2, color: stops[index].color});
    this.backgroundField('stops', stops);
  },
  removeStop(e) {
    const index = Number(e.currentTarget.dataset.index);
    const stops = this.data.book.settings.background.stops;
    if (index > 0 && index < stops.length - 1) this.backgroundField('stops', stops.filter((_, i) => i !== index));
  },
  background() {
    wx.navigateTo({url: '/pages/backgrounds/index?select=1', events: {chooseBackground: asset => {
      const {book} = this.data;
      this.backgroundAsset = asset;
      const background = {mode: 'fixed', asset: asset.id, scope: 'scene', tint: .18, padding: 0};
      this.change({...book, settings: {...book.settings, background}});
    }}});
  },
  clearBackground() {
    const {book} = this.data;
    this.change({...book, settings: {...book.settings, background: {mode: 'none'}}});
  },
  binding(e) {
    const {book} = this.data;
    const binding = {version: 1, blank_front: e.detail.value.includes('front'), blank_back: e.detail.value.includes('back')};
    this.change({...book, settings: {...book.settings, binding}});
  },
  move(e) {
    const {book, selected} = this.data;
    const to = selected + Number(e.currentTarget.dataset.dir);
    if (this.data.busy || to < 0 || to >= book.pages.length) return;
    const pages = book.pages.slice();
    [pages[to], pages[selected]] = [pages[selected], pages[to]];
    this.setData({selected: to});
    this.change({...book, pages});
  },
  save() { return this.run(() => this.flush()); },
  async flush() {
    clearTimeout(this.saveTimer);
    if (!this.data.dirty) return;
    this.show(await this.saveDraft(), false);
  },
  saveDraft() {
    const {title, settings, pages, revision} = this.data.book;
    return api.request(this.path, {method: 'PUT', data: {title, settings, pages, revision}});
  },
  importDocument() {
    return this.run(async () => {
      const file = await new Promise((resolve, reject) => wx.chooseMessageFile({
        count: 1, type: 'file', extension: ['pdf', 'ppt', 'pptx', 'zip'],
        success: result => resolve(result.tempFiles[0]),
        fail: error => /cancel/i.test(error.errMsg) ? resolve(null) : reject(new Error('选择文件失败')),
      }));
      if (!file) return;
      await this.flush();
      const start = this.data.book.pages.length;
      this.setData({progress: '正在导入并转换书页…'});
      try {
        const book = await native.upload(this.path + 'upload/', file.path, {
          filename: file.name, revision: this.data.book.revision,
        });
        this.setData({selected: start});
        this.show(book, false);
        await this.refreshImages();
        wx.showToast({title: '已导入 ' + (book.pages.length - start) + ' 页', icon: 'none'});
      } finally {
        this.setData({progress: ''});
      }
    });
  },
  upload() {
    return this.run(async () => {
      const files = await native.choose(9);
      if (!files.length) return;
      await this.flush();
      for (const [i, file] of files.entries()) {
        this.setData({progress: '上传 ' + (i + 1) + '/' + files.length});
        try {
          const book = await native.upload(this.path + 'upload/', file.tempFilePath, {revision: this.data.book.revision});
          this.setData({selected: book.pages.length - 1});
          this.show(book, false);
        } finally { this.setData({progress: ''}); }
        await this.refreshImages();
      }
    });
  },
  removePage() {
    return this.run(async () => {
      const {confirm} = await native.dialog({title: '删除当前页面', content: '已发布版本在再次发布前保持不变。'});
      if (!confirm) return;
      await this.flush();
      const {page, book} = this.data;
      this.show(await api.request(this.path + 'pages/' + page.id + '/', {
        method: 'DELETE', data: {revision: book.revision},
      }), false);
    });
  },
  preview() {
    return this.run(async () => {
      await this.flush();
      wx.navigateTo({url: '/pages/reader/index?book=' + this.data.book.id});
    });
  },
  share() {
    const key = this.data.book?.share;
    if (key) wx.navigateTo({url: '/pages/share/index?share=' + encodeURIComponent(key)});
  },
  publish(e) {
    const revoke = e.currentTarget.dataset.revoke;
    return this.run(async () => {
      const {confirm} = await native.dialog(revoke ? {
        title: '撤销发布', content: '撤销后原分享链接将失效。',
      } : {
        title: '确认成书规则并发布', content: '封二留白：' +
          (this.data.book.settings.binding?.blank_front ? '是' : '否') +
          '；封三留白：' + (this.data.book.settings.binding?.blank_back ? '是' : '否') + '。',
      });
      if (!confirm) return;
      await this.flush();
      this.show(await api.request(this.path + 'publish/', {
        method: revoke ? 'DELETE' : 'POST',
        data: {revision: this.data.book.revision, formation_confirmed: !revoke},
      }), false);
      if (!revoke) this.share();
    });
  },
});
