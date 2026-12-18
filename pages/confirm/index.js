const api = require('../../lib/api');
Page({
  data: {check: '', busy: false, result: ''},
  onLoad({ticket}) {
    require('../../lib/share').hide();
    if (!/^[0-9a-f]{32}$/.test(ticket || '')) {
      this.setData({result: '请从 E·BOOK 手机浏览器登录页发起请求。'});
      return;
    }
    this.ticket = ticket;
    this.setData({check: ticket.slice(-6).toUpperCase()});
  },
  async decide(event) {
    if (!this.ticket || this.data.busy || this.data.result) return;
    const action = event.currentTarget.dataset.action;
    this.setData({busy: true});
    try {
      const code = await new Promise((resolve,reject) => wx.login({
        success: r => r.code ? resolve(r.code) : reject(new Error('微信登录失败')), fail: reject
      }));
      await api.request('wechat-login/', {method:'POST', auth:false, data:{
        code, appid:wx.getAccountInfoSync().miniProgram.appId, phone_ticket:this.ticket, action
      }});
      this.setData({result: action === 'approve' ? '已确认。请切回原浏览器，书架会自动打开。' : '已取消登录。'});
    } catch (e) {
      this.setData({result:e.message || '无法确认，请返回浏览器重试。'});
    } finally { this.setData({busy:false}); }
  },
  home() { wx.reLaunch({url:'/pages/home/index'}); }
});
