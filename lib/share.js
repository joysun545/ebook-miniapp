const {origin, uuid} = require('./api');
function image(url) {
  return typeof url === 'string' && url.startsWith(origin + '/ebook/image/') ? url : '';
}
function cover(book, key = book?.share) {
  const asset = book?.pages?.[0]?.asset;
  if (uuid.test(asset || '') && uuid.test(key || '')) {
    return origin + '/ebook/image/' + asset + '/?thumb=1&share=' + key;
  }
  return image(book?.pages?.[0]?.thumb_url || book?.cover);
}
function home() {
  return {title: 'E·BOOK 企业画册', path: '/pages/home/index'};
}
function message(key, title, thumbnail) {
  if (!uuid.test(key || '')) return home();
  const imageUrl = image(thumbnail);
  return {
    title: title || 'E·BOOK 画册',
    path: '/pages/reader/index?share=' + key,
    ...(imageUrl ? {imageUrl} : {}),
  };
}
module.exports = {cover, message, home};
