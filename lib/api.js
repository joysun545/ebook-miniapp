const origin = 'https://ebook.joysundigitech.com';
const tokenKey = 'ebook_session';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

function token() {
  return wx.getStorageSync(tokenKey);
}
function clear() {
  wx.removeStorageSync(tokenKey);
}
function request(path, {method = 'GET', data, auth = true} = {}) {
  const saved = auth && token();
  if (auth && !saved) return Promise.reject(Object.assign(new Error('请先登录'), {status: 401}));
  return new Promise((resolve, reject) => wx.request({
    url: origin + '/ebook/api/' + path,
    method, data,
    header: saved ? {Authorization: 'Bearer ' + saved} : {},
    success(response) {
      if (response.statusCode >= 200 && response.statusCode < 300) {
        resolve(response.data);
        return;
      }
      if (response.statusCode === 401 && saved && token() === saved) clear();
      reject(Object.assign(new Error(response.data?.error || '请求失败，请稍后重试'), {status: response.statusCode}));
    },
    fail() { reject(new Error('无法连接 E·BOOK，请检查网络')); },
  }));
}

async function requireCreator(allowAdmin = false) {
  const me = await request('me/');
  if (me.can_create_books !== true && !(allowAdmin && me.admin === true)) {
    throw new Error('请先申请创作权限，管理员通过后即可使用。');
  }
  return me;
}

function loginCode() {
  return new Promise((resolve, reject) => wx.login({
    success: result => result.code ? resolve(result.code) : reject(new Error('无法获取微信登录凭证')),
    fail: () => reject(new Error('微信登录失败，请重试')),
  }));
}

async function login() {
  const appid = wx.getAccountInfoSync().miniProgram.appId;
  if (appid === 'touristappid' || !appid) {
    throw new Error('请在微信开发者工具中选择实际的小程序 AppID');
  }
  const code = await loginCode();
  const result = await request('wechat-login/', {method: 'POST', data: {code, appid}, auth: false});
  wx.setStorageSync(tokenKey, result.token);
}

const bridgePath = '/ebook/bridge/?ticket=';
const bridgeSuffix = /\/ebook\/bridge\/\?ticket=([A-Za-z0-9_-]{43})$/;

function webBridgeEntry(url) {
  if (typeof url !== 'string' || !/^(?:https?:\/\/[^/?#]+)?\/[^?#]*\?ticket=/.test(url)) return '';
  const match = bridgeSuffix.exec(url);
  // The authenticated API can advertise a different public origin. Use only
  // its opaque ticket and always open the same service that issued it.
  return match ? origin + bridgePath + match[1] : '';
}

function isWebBridge(url) {
  return Boolean(url && webBridgeEntry(url) === url);
}

module.exports = {origin, token, clear, request, requireCreator, login, loginCode, uuid, webBridgeEntry, isWebBridge};
