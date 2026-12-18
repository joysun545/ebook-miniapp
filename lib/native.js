const api = require('./api');

function dialog(options) {
  return new Promise(resolve => wx.showModal({
    ...options, success: resolve, fail: () => resolve({confirm: false}),
  }));
}

function choose(count = 1) {
  return new Promise(resolve => wx.chooseMedia({
    count, mediaType: ['image'], sizeType: ['original'],
    success: result => resolve(result.tempFiles), fail: () => resolve([]),
  }));
}

function upload(path, file, fields) {
  const token = api.token();
  return new Promise((resolve, reject) => wx.uploadFile({
    url: api.origin + '/ebook/api/' + path, name: 'file', filePath: file,
    timeout: fields.filename ? 300000 : 60000,
    formData: Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, String(value)])),
    header: {Authorization: 'Bearer ' + token},
    success(response) {
      let data;
      try { data = JSON.parse(response.data); } catch { data = {}; }
      if (response.statusCode >= 200 && response.statusCode < 300) return resolve(data);
      if (response.statusCode === 401 && token === api.token()) api.clear();
      reject(new Error(data.error || '上传失败，请重试'));
    },
    fail: () => reject(new Error('无法上传图片，请检查网络')),
  }));
}

async function run(action) {
  if (this.data.busy) return;
  this.setData({busy: true, error: ''});
  try { await action(); }
  catch (error) { this.setData({error: error.message || '操作失败，请重试'}); }
  finally { this.setData({busy: false}); }
}

function image(url) {
  return url?.startsWith('/') ? api.origin + url : url || '';
}

module.exports = {dialog, choose, upload, run, image};
