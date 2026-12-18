const api = require('../../lib/api');
const native = require('../../lib/native');

Page({
  data: {scopes: [{id: 'all', value: '', name: '全部'}, {id: 'system', value: 'system', name: '公共素材'}, {id: 'personal', value: 'personal', name: '我的素材'}], items: [], styles: [], palettes: [], next: null, total: 0, scope: '', styleIndex: 0, paletteIndex: 0, archived: false, busy: false, error: ''},
  run: native.run,
  onLoad(options) {
    require('../../lib/share').hide();
    this.setData({selecting: options.select === '1'});
    this.run(async () => {
      const me = await api.requireCreator(true);
      this.setData({canUpload: me.admin || me.can_create_books, uploadScope: me.admin ? 'system' : 'personal'});
      await this.fetch();
    });
  },
  async fetch(append = false) {
    if (!this.data.canUpload) throw new Error('未获得创作权限');
    const {scope, styles, palettes, styleIndex, paletteIndex, archived, next} = this.data;
    const values = {scope, style: styles[styleIndex]?.code, palette: palettes[paletteIndex]?.code, archived: archived ? 1 : '', offset: append ? next : 0};
    const query = Object.entries(values).filter(([, value]) => value).map(([key, value]) => key + '=' + encodeURIComponent(value)).join('&');
    const result = await api.request('backgrounds/?' + query);
    const items = result.items.map(row => ({...row, thumb_url: native.image(row.thumb_url), image_url: native.image(row.image_url)}));
    this.setData({
      styles: [{name: '全部风格'}, ...result.styles], palettes: [{name: '全部系列'}, ...result.palettes],
      uploadStyles: result.styles, uploadPalettes: result.palettes, items: append ? [...this.data.items, ...items] : items, next: result.next, total: result.total,
    });
  },
  refresh() { return this.run(() => this.fetch()); },
  more() { if (this.data.next !== null) return this.run(() => this.fetch(true)); },
  filter(e) {
    return this.run(async () => {
      const key = e.currentTarget.dataset.key;
      this.setData({[key]: key === 'archived' ? e.detail.value : key === 'scope' ? e.currentTarget.dataset.value : Number(e.detail.value)});
      await this.fetch();
    });
  },
  select(e) {
    const asset = this.data.items.find(row => row.id === e.currentTarget.dataset.id);
    if (!asset || !asset.active) return;
    this.getOpenerEventChannel().emit('chooseBackground', asset);
    wx.navigateBack();
  },
  preview(e) {
    const row = this.data.items.find(item => item.id === e.currentTarget.dataset.id);
    if (row?.image_url) wx.previewImage({urls: [row.image_url]});
  },
  newUpload(e) {
    const row = this.data.items.find(item => item.id === e.currentTarget.dataset.id);
    this.setData({form: {
      replace: row?.id || '', name: row?.name || '',
      styleIndex: Math.max(0,this.data.styles.findIndex(x => x.code === row?.style) - 1),
      paletteIndex: Math.max(0,this.data.palettes.findIndex(x => x.code === row?.palette) - 1),
    }});
  },
  formField(e) { this.setData({'form.name': e.detail.value}); },
  formPick(e) { this.setData({['form.' + e.currentTarget.dataset.key]: Number(e.detail.value)}); },
  cancelUpload() { this.setData({form: null}); },
  upload() {
    return this.run(async () => {
      const {form, styles, palettes, uploadScope} = this.data;
      if (!form.name.trim()) throw new Error('请输入素材名称');
      const [file] = await native.choose();
      if (!file) return;
      const row = await native.upload('backgrounds/', file.tempFilePath, {
        name: form.name.trim(), style: styles[form.styleIndex + 1].code, palette: palettes[form.paletteIndex + 1].code,
        scope: uploadScope, replace: form.replace,
      });
      this.setData({form: null, scope: '', styleIndex: 0, paletteIndex: 0});
      await this.fetch();
      if (this.data.selecting) {
        this.getOpenerEventChannel().emit('chooseBackground', row);
        wx.navigateBack();
      }
    });
  },
  manage(e) {
    return this.run(async () => {
      const {id, action} = e.currentTarget.dataset;
      const row = this.data.items.find(item => item.id === id);
      if (!row?.can_manage) return;
      let data, method = 'PUT';
      if (action === 'rename') {
        const r = await native.dialog({title: '重命名素材', editable: true, content: row.name});
        if (!r.confirm || !r.content?.trim()) return;
        data = {name: r.content.trim()};
      } else if (action === 'purge') {
        const r = await native.dialog({title: '永久清理素材', content: '草稿或发布版本仍在使用的素材会保留。'});
        if (!r.confirm) return;
        method = 'DELETE';
        data = {purge: true};
      } else data = {active: !row.active};
      await api.request('backgrounds/' + id + '/', {method, data});
      await this.fetch();
    });
  },
});
