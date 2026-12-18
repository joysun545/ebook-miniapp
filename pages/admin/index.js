const api = require('../../lib/api');
const endpoint = 'miniapp-admin/applications/';
const statusLabel = {pending: '待审核', approved: '已通过', rejected: '已退回'};

Page({
  data: {rows: [], next: null, busy: false, error: ''},
  onLoad() {
    require('../../lib/share').hide();
    void this.run(() => this.load());
  },
  async run(action) {
    if (this.data.busy) return;
    this.setData({busy: true, error: ''});
    try { await action(); }
    catch (error) { this.setData({error: error.message || '操作未完成，请重试'}); }
    finally { this.setData({busy: false}); }
  },
  async load(offset = 0) {
    const result = await api.request(endpoint + '?offset=' + offset);
    const rows = result.applications.map(row => ({...row, label: statusLabel[row.status]}));
    this.setData({rows: offset ? this.data.rows.concat(rows) : rows, next: result.next});
  },
  refresh() { return this.run(() => this.load()); },
  more() { if (this.data.next !== null) return this.run(() => this.load(this.data.next)); },
  preview(event) {
    return this.run(async () => {
      const id = event.currentTarget.dataset.id;
      const result = await new Promise((resolve, reject) => wx.downloadFile({
        url: api.origin + '/ebook/api/' + endpoint + id + '/license/',
        header: {Authorization: 'Bearer ' + api.token()},
        success: resolve,
        fail: () => reject(new Error('营业执照加载失败')),
      }));
      if (result.statusCode !== 200) throw new Error('无法查看营业执照，请检查管理员登录状态');
      wx.previewImage({urls: [result.tempFilePath]});
    });
  },
  decide(event) {
    return this.run(async () => {
      const {id, decision} = event.currentTarget.dataset;
      const rejected = decision === 'rejected';
      const answer = await new Promise((resolve, reject) => wx.showModal({
        title: rejected ? '退回申请' : '通过申请',
        content: rejected ? '' : '通过后，该用户将获得创作权限。',
        editable: rejected, placeholderText: '填写退回原因',
        success: resolve, fail: reject,
      }));
      if (!answer.confirm) return;
      const reason = (answer.content || '').trim();
      if (rejected && !reason) throw new Error('请填写退回原因');
      await api.request(endpoint + id + '/decision/', {method: 'POST', data: {decision, reason}});
      await this.load();
      wx.showToast({title: '审核已提交'});
    });
  },
});
