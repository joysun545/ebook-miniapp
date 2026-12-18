const api = require('./api');

const rejected = '所发布的内容含有违规信息，请修改后重新提交。';

function status(book) {
  if (book.review_status === 'pending') return book.published ? '更新审核中' : '审核中';
  if (book.review_status === 'rejected') return '审核未通过';
  if (book.review_status === 'error') return '审核异常';
  if (book.held_publication) return '待补审';
  return book.published ? '已发布' : '草稿';
}

function hide() {
  wx.hideShareMenu({menus: ['shareAppMessage', 'shareTimeline']});
}

function open(key) {
  if (api.token() && api.uuid.test(key || '')) wx.navigateTo({url: '/pages/share/index?share=' + key});
}

// The author's live title, first page and signed thumbnail can all be private.
// A pending update may still have a previously approved public snapshot.
function published(book) {
  if (book?.published !== true || book.held_publication || !api.uuid.test(book.share || '')) return null;
  const {share, share_title: title, share_image: imageUrl} = book;
  const prefix = api.origin + '/ebook/read/' + share + '/cover/';
  if (typeof title !== 'string' || !title.trim() || typeof imageUrl !== 'string' ||
      !imageUrl.startsWith(prefix) || !imageUrl.endsWith('.jpg') ||
      !api.uuid.test(imageUrl.slice(prefix.length, -4))) return null;
  return {title, imageUrl, path: '/pages/reader/index?share=' + share};
}

async function publicCard(key) {
  if (!api.uuid.test(key || '')) throw new Error('无效的分享链接');
  const data = await api.request('read/' + key + '/card/');
  const card = published({published: true, share: key, share_title: data.title, share_image: data.image});
  if (!card || data.url !== api.origin + '/ebook/read/' + key + '/') throw new Error('暂时无法获取已发布画册');
  return card;
}

module.exports = {hide, open, published, publicCard, status, rejected};
