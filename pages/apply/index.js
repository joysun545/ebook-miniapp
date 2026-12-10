const api = require('../../lib/api');
const path = 'miniapp/creator-application/';

Page({
  data: {busy: false, loaded: false, error: '', creator: false, application: null, fields: {}, image: ''},
  onLoad() { this.load(); },
  async run(action) {
    if (this.data.busy) return;
    this.setData({busy: true, error: ''});
    try { await action(); }
    catch (e) { this.setData({error: e.status === 401 ? '请返回首页重新登录' : e.message}); }
    finally { this.setData({busy: false}); }
  },
  load() { return this.run(async () => this.display(await api.request(path))); },
  display(result) {
    this.setData({loaded: true, creator: result.can_create_books,
      application: result.application, fields: result.application || result.initial, image: ''});
  },
  choose() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sizeType: ['compressed'],
      success: ({tempFiles}) => {
        const file = tempFiles[0];
        if (file.size > 5 * 1024 * 1024) {
          this.setData({error: '营业执照图片最大 5 MB，请重新选择'});
          return;
        }
        this.setData({image: file.tempFilePath, error: ''});
      },
    });
  },
  submit(event) {
    return this.run(async () => {
      const token = api.token();
      if (!token) throw new Error('请返回首页重新登录');
      if (!this.data.image) throw new Error('请选择营业执照图片');
      const result = await new Promise((resolve, reject) => wx.uploadFile({
        url: api.origin + '/ebook/api/' + path,
        filePath: this.data.image, name: 'license_image',
        formData: event.detail.value,
        header: {Authorization: 'Bearer ' + token},
        success: resolve,
        fail: () => reject(new Error('无法上传，请检查网络后重试')),
      }));
      let body;
      try { body = JSON.parse(result.data); } catch (_) { body = {}; }
      if (result.statusCode === 401) api.clear();
      if (result.statusCode !== 200) {
        const message = result.statusCode === 413 ? '图片超过服务器上传限制，请压缩后重试' : '提交失败，请稍后重试';
        throw Object.assign(new Error(body.error || message), {status: result.statusCode});
      }
      this.display(body);
      wx.showToast({title: '申请已提交'});
    });
  },
});
