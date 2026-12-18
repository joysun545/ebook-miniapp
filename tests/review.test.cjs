const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const key = '12345678-1234-1234-1234-123456789abc';
const url = 'https://ebook.joysundigitech.com/ebook/read/' + key + '/';
const image = url + 'cover/' + key + '.jpg';
const published = {published:true, share:key, share_title:'已审核', share_image:image};
const draft = {id:key, title:'私人草稿', revision:1, owned:true, settings:{}, pages:[{id:'one'}]};
const tick = () => new Promise(resolve => setImmediate(resolve));
const button = dataset => ({currentTarget:{dataset}});
const getText = file => fs.readFileSync(path.join(ROOT, file), 'utf8');

// Run real page modules against an isolated, offline WeChat API.
function client(token = '') {
  const calls = [], timers = new Map();
  const state = {token, calls, timers, menu:false, loginCount:0, sounds:0, navigation:[]};
  const wx = {
    getStorageSync:() => state.token,
    setStorageSync:(_, value) => { state.token = value; },
    removeStorageSync:() => { state.token = ''; },
    hideShareMenu({menus}) {
      assert.ok(menus.includes('shareTimeline') && menus.includes('shareAppMessage'));
      state.menu = false;
    },
    showShareMenu({menus}) { assert.equal(menus.join(), 'shareAppMessage'); state.menu = true; },
    getAccountInfoSync:() => ({miniProgram:{appId:'wxsample'}}),
    login({success}) { success({code:'fresh-' + ++state.loginCount}); },
    request(options) {
      const endpoint = options.url.split('/ebook/api/')[1];
      calls.push({endpoint, ...options});
      const body = state.reply(endpoint, options);
      if (body === undefined) return;
      options.success({data:body, statusCode:body.http || 200});
    },
    showModal({success}) { success({confirm:true}); },
    showToast() {},
    setClipboardData({data}) { state.copied = data; },
    navigateTo({url}) { state.navigation.push(url); },
    getMenuButtonBoundingClientRect:() => ({bottom:60}),
    getWindowInfo:() => ({statusBarHeight:30}),
    createSelectorQuery() {
      return {in(){ return this; }, select(){ return this; },
        boundingClientRect(fn){ fn({width:380,height:570});return this; }, exec(){}};
    },
    createInnerAudioContext:() => ({play(){ state.sounds++; }, stop(){}, destroy(){}}),
    nextTick:fn => fn(),
  };
  function load(file) {
    const module = {exports:{}};
    vm.runInNewContext(getText(file), {module, wx,
      require:id => load(path.join(path.dirname(file), id + '.js')),
      Page(page) { state.page = Object.assign(page, {setData(update, done){Object.assign(this.data, update); done?.();}}); },
      setTimeout(fn, delay){timers.set(fn, delay); return fn;}, clearTimeout(fn){timers.delete(fn);},
    }, {filename:file});
    return module.exports;
  }
  state.pageAt = (name, args = {}) => {
    load('pages/' + name + '/index.js');
    const page = state.page;
    page.onLoad(args);
    page.onShow?.();
    return page;
  };
  state.share = load('lib/share.js');
  return state;
}

test('guest sample uses full reader locally without login, uploads, storage or sharing', () => {
  const app = client();
  const home = app.pageAt('home');
  assert.equal(home.onShareAppMessage, undefined);
  assert.doesNotMatch(getText('pages/home/index.js'), /choose(Media|Image)|localPages/);
  assert.match(getText('pages/home/index.wxml'), /reader\/index\?sample=1/);
  const reader = app.pageAt('reader', {sample:'1', share:key});
  assert.equal(reader.data.book.pages.length, 6);
  assert.equal(reader.data.sheet.cover, 'front');
  reader.next();
  assert.equal(reader.data.active, 1);
  assert.equal(reader.data.leaf.strips.length, 10);
  assert.equal(app.sounds, 1);
  reader.zoomIn();
  assert.equal(reader.data.zoom, 1.5);
  reader.resetReader();
  assert.equal(reader.data.zoom, 1);
  assert.equal(reader.data.active, 0);
  reader.toc();
  assert.equal(reader.data.directory.length, 6);
  reader.jump(button({index:5}));
  assert.equal(reader.data.sheet.cover, 'back');
  reader.fullscreen();
  assert.equal(reader.data.sheet.cover, '');
  assert.equal(app.calls.length + app.loginCount, 0);
  assert.equal(app.menu, false);
  assert.equal(reader.onShareAppMessage, undefined);
});

test('guest can read an approved link, never gets forwarding or sign-in prompts', async () => {
  for (const token of ['', 'expired']) {
    const app = client(token);
    app.reply = endpoint => endpoint.startsWith('native/') ? {...draft, ...published, mode:'shared'} : {http:401};
    const reader = app.pageAt('reader', {share:key});
    await tick();
    assert.equal(reader.data.book.share, key);
    assert.equal(reader.data.loggedIn, false);
    assert.equal(app.calls[0].header.Authorization, undefined);
    reader.shareBook();
    assert.equal(app.navigation.length, 0);
    assert.equal(app.loginCount, 0);
    const sharePage = app.pageAt('share', {share:key});
    await tick();
    assert.equal(sharePage.onShareAppMessage(), undefined);
    sharePage.copy();
    assert.equal(app.copied, undefined);
    assert.equal(app.menu, false);
    assert.equal(app.calls.some(call => call.endpoint.endsWith('card/')), false);
  }
});

test('only an authenticated public snapshot can provide share text, image and link', async () => {
  const app = client('token');
  for (const unsafe of [draft, {...published, held_publication:true}, {...published, share_title:''},
    {...published, share_image:image + '?grant=secret'}, {...published, share_image:image.replace('ebook.', 'other.')}]) {
    assert.equal(app.share.published(unsafe), null);
  }
  const card = app.share.published({...draft, ...published, review_status:'pending'});
  assert.equal(card.title, '已审核');
  assert.equal(card.imageUrl, image);
  app.reply = endpoint => endpoint.endsWith('card/') ? {title:'已审核', image, url} : {url:'/ebook/read/' + key + '/'};
  const sharePage = app.pageAt('share', {share:key});
  await tick();
  assert.equal(app.menu, true);
  assert.equal(app.calls.length, 2);
  assert.ok(app.calls.every(call => call.header.Authorization === 'Bearer token'));
  assert.equal(sharePage.onShareAppMessage().imageUrl, image);
  assert.equal(sharePage.onShareAppMessage().title, '已审核');
  app.token = 'different';
  assert.equal(sharePage.onShareAppMessage(), undefined);
  sharePage.copy();
  assert.equal(app.copied, undefined);
  assert.equal(app.menu, false);
});

test('unapproved account cannot create through direct entry, application stays available', async () => {
  const app = client('reader');
  app.reply = endpoint => endpoint === 'books/' ? {books:[]} : {can_create_books:false};
  const home = app.pageAt('home');
  await tick();
  await home.createBook();
  app.pageAt('editor', {book:key});
  app.pageAt('backgrounds');
  app.pageAt('web', {book:key});
  await tick();
  assert.ok(app.calls.every(c => c.endpoint === 'me/' || c.endpoint === 'books/' && c.method === 'GET'));
  assert.match(getText('pages/home/index.wxml'), /pages\/apply\/index/);
  const apply = app.pageAt('apply');
  await tick();
  assert.equal(apply.data.loaded, true);
});

test('editor submits once with a fresh wx.login code, polls and never auto-shares', async () => {
  const app = client('creator');
  let state = {...draft};
  app.reply = endpoint => {
    if (endpoint === 'me/') return {can_create_books:true};
    if (endpoint.endsWith('publish/')) state = {...state, revision:state.revision + 1, review_status:'pending'};
    return state;
  };
  const editor = app.pageAt('editor', {book:key});
  await tick();
  await editor.publish(button({}));
  assert.ok([...app.timers.values()].includes(15000));
  assert.equal(app.calls.at(-1).data.wx_code, 'fresh-1');
  assert.equal(app.calls.at(-1).data.revision, 1);
  assert.equal(editor.data.shareable, false);
  await editor.publish(button({}));
  assert.equal(app.loginCount, 1);
  state = {...state, review_status:'rejected', review_message:'internal'};
  await editor.checkReview();
  assert.equal(editor.data.reviewNotice, '所发布的内容含有违规信息，请修改后重新提交。');
  await editor.publish(button({}));
  assert.equal(app.calls.at(-1).data.wx_code, 'fresh-2');
  state = {...state, ...published, review_status:'approved'};
  await editor.checkReview();
  assert.equal(editor.data.shareable, true);
  assert.equal(app.navigation.length, 0);
  editor.share();
  assert.equal(app.navigation[0], '/pages/share/index?share=' + key);
  editor.onUnload();
  assert.equal(app.timers.size, 0);
});

test('held snapshot review submits no draft content and blocks repeat submissions', async () => {
  const app = client('creator');
  let held = {...draft, held_publication:true};
  app.reply = endpoint => {
    if (endpoint === 'me/') return {can_create_books:true};
    if (endpoint === 'books/') return {books:[held]};
    held = {...held, review_status:'pending', revision:2};
    return held;
  };
  const home = app.pageAt('home');
  await tick();
  await home.submitOriginal(button({id:key}));
  await home.submitOriginal(button({id:key}));
  const requests = app.calls.filter(c => c.method === 'POST');
  assert.equal(requests.length, 1);
  assert.deepEqual({...requests[0].data}, {revision:1, review_held:true, wx_code:'fresh-1'});
  assert.equal(home.data.rows[0].shareable, false);
  assert.equal(home.data.rows[0].title, draft.title);
  assert.equal(app.navigation.length, 0);
});

test('reader only enables forwarding on explicit server consent, late replies cannot reopen a closed share page', async () => {
  for (const can_share of [undefined, false, true]) {
    const app = client('reader');
    app.reply = endpoint => {
      if (endpoint.startsWith('native/')) return {...draft, ...published, mode:'shared'};
      if (endpoint.endsWith('/share/')) return {url:'/ebook/read/' + key + '/'};
      if (!endpoint.endsWith('card/')) return {can_share};
    };
    const reader = app.pageAt('reader', {share:key});
    await tick();
    reader.shareBook();
    assert.equal(app.navigation.length, can_share ? 1 : 0);
    if (can_share) {
      const share = app.pageAt('share', {share:key});
      await tick();
      share.onUnload();
      app.calls.at(-1).success({statusCode:200,data:{url,image,title:'已审核'}});
      await tick();
      assert.equal(app.menu, false);
      assert.equal(share.onShareAppMessage(), undefined);
    }
  }
});

test('fresh Web verification works on an ordinary account without unlocking creation', async () => {
  const app = client('reader');
  app.reply = endpoint => {
    if (endpoint === 'wechat-login/') return {token:'new-session'};
    if (endpoint === 'books/') return {books:[]};
    return {can_create_books:false};
  };
  const home = app.pageAt('home');
  await tick();
  assert.match(getText('pages/home/index.wxml'), /<button class="refresh" bindtap="verify"/);
  await home.verify();
  assert.equal(app.loginCount, 1);
  const login = app.calls.find(c => c.endpoint === 'wechat-login/');
  assert.equal(login.data.code, 'fresh-1');
  assert.equal(login.header.Authorization, undefined);
  assert.equal(app.calls.at(-1).header.Authorization, 'Bearer new-session');
  assert.equal(home.data.account.can_create_books, false);
});

test('pending status response never overwrites edits and pending publications can be withdrawn', async () => {
  for (const edit of [true, false]) {
    const app = client('creator');
    const book = {...draft, review_status:'pending'};
    app.reply = (endpoint, options) => {
      if (endpoint === 'me/') return {can_create_books:true};
      if (endpoint.startsWith('native/')) return book;
      if (options.method === 'DELETE') return {...draft, revision:2};
    };
    const editor = app.pageAt('editor', {book:key});
    await tick();
    const pending = editor.checkReview();
    const poll = app.calls.at(-1);
    if (edit) editor.title({detail:{value:'新的标题'}});
    else await editor.publish(button({revoke:true}));
    poll.success({statusCode:200,data:{...draft,...published,review_status:'approved'}});
    await pending;
    assert.equal(editor.data.shareable, false);
    assert.equal(app.loginCount, 0);
    if (edit) {
      assert.equal(editor.data.book.title, '新的标题');
      assert.equal(editor.data.dirty, true);
    } else {
      assert.equal(app.calls.at(-1).method, 'DELETE');
      assert.equal(editor.data.book.revision, 2);
    }
  }
});
