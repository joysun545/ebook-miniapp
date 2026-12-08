# E·BOOK 企业画册小程序

微信登录后可查看统一画册列表、滑动阅读和分享画册。创作、企业申请与管理员审核使用小程序内的 E·BOOK 网页工作台。公开画册分享支持直接打开阅读。

## 在微信开发者工具导入

1. 导入本仓库根目录，选择项目已配置的 JSEBook AppID `wxb86b724a2679ec4e`。
2. 在微信公众平台配置 `https://ebook.joysundigitech.com` 为 request 合法域名。工作台还需要把同一主机配置为 web-view 业务域名，并按微信后台要求完成域名验证。
3. 在 E·BOOK 服务器配置与 JSEBook 对应的 `EBOOK_MINIAPP_APPID`、`EBOOK_MINIAPP_SECRET`。AppSecret 仅用于后端。新 AppID 的微信身份与旧应用分别识别。

## 在电脑端扫码登录

1. 先部署配套的 [E·BOOK 后端和网页改动](https://github.com/joysun545/ebook-api/tree/main/web/miniapp)。
2. 在电脑打开 E·BOOK 首页的「登录/注册」，点击「用 E·BOOK 小程序扫码」。
3. 在小程序登录后点击「扫一扫登录电脑」，扫描二维码。核对双方显示的六位代码并确认。二维码三分钟有效，确认结果由发起登录的浏览器领取一次。
4. 在真实微信客户端验收：已有账号、首次登录、分享阅读、扫码取消、过期二维码及创作工作台。开发者工具预览不能替代真机扫码。
