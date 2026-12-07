const {isWebBridge} = require('../../lib/api');
Page({
  data: {entry: ''},
  onLoad(options) {
    try {
      const entry = decodeURIComponent(options.entry || '');
      if (isWebBridge(entry)) this.setData({entry});
    } catch (_) {
      // Keep the error view when the route input is malformed.
    }
  },
});
