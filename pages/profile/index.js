const api = require('../../lib/api');
const native = require('../../lib/native');

Page({
  data: {account: null, form: null, avatar: '', clearAvatar: false, agreed: false, busy: false, error: ''},
  run: native.run,
  onLoad() {
    require('../../lib/share').hide();
    this.reload();
  },
  reload() { return this.run(async () => this.show(await api.request('profile/'))); },
  show(account) {
    const {nickname, real_name, company_name, phone, revision, details_confirmed, avatar_url} = account.profile;
    this.setData({
      account, form: {nickname, real_name, company_name, phone, revision},
      avatar: native.image(avatar_url), clearAvatar: false, agreed: Boolean(details_confirmed),
    });
    this.file = '';
  },
  input(e) { this.setData({['form.' + e.currentTarget.dataset.key]: e.detail.value}); },
  agree(e) { this.setData({agreed: e.detail.value.includes('agree')}); },
  chooseAvatar() {
    return this.run(async () => {
      const [file] = await native.choose();
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) throw new Error('头像图片不能超过 5 MB');
      this.file = file.tempFilePath;
      this.setData({avatar: this.file, clearAvatar: false});
    });
  },
  removeAvatar() {
    this.file = '';
    this.setData({avatar: '', clearAvatar: true});
  },
  save() {
    return this.run(async () => {
      const {form, agreed, clearAvatar} = this.data;
      const data = {...form, acknowledged: agreed, clear_avatar: clearAvatar};
      const account = this.file ? await native.upload('profile/', this.file, data) :
        await api.request('profile/', {method: 'PUT', data});
      this.show(account);
      wx.showToast({title: '资料已保存'});
    });
  },
});
