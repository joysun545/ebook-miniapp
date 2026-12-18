# E·BOOK 企业画册小程序

游客可从首页直接翻阅六页内置样册，也可打开他人分享的已审核画册。游客无法创作、上传或转发。进入「我的书架」后可以申请创作权限，管理员批准后才能创作。普通登录用户也可在书架点「刷新发布验证」，供使用同一微信的 Web 账号确认发布身份。

发布和更新都需审核。若有已通过的版本，分享时使用该版本的标题、封面和链接。暂时停用的历史画册可在书架点「补审原发布版」，通过后恢复原链接，草稿保持不变。

在仓库根目录运行 `node --test tests/review.test.cjs` 可离线检查阅读、权限、审核和分享流程。

## 在微信开发者工具导入

1. 导入本仓库根目录，选择项目已配置的 JSEBook AppID `wxb86b724a2679ec4e`。
2. 在微信公众平台配置 `https://ebook.joysundigitech.com` 为 request、uploadFile、downloadFile 合法域名。工作台还需要把同一主机配置为 web-view 业务域名，并按微信后台要求完成域名验证。
3. 在 E·BOOK 服务器配置与 JSEBook 对应的 `EBOOK_MINIAPP_APPID`、`EBOOK_MINIAPP_SECRET`。AppSecret 仅用于后端。新 AppID 的微信身份与旧应用分别识别。请按[后端部署说明](https://github.com/joysun545/ebook-api/blob/main/deploy/moderation.md)启用小程序消息推送与内容安全。

## 在电脑端扫码登录

1. 先部署配套的 [E·BOOK 后端和网页改动](https://github.com/joysun545/ebook-api/tree/main/web/miniapp)。
2. 在电脑打开 E·BOOK 首页的「登录/注册」，点击「用 E·BOOK 小程序扫码」。
3. 在小程序登录后点击「扫一扫登录电脑」，扫描二维码。核对双方显示的六位代码并确认。二维码三分钟有效，确认结果由发起登录的浏览器领取一次。
4. 在真实微信客户端检查已有账号、首次登录、分享阅读、扫码取消、过期二维码及创作工作台。开发者工具预览不能替代真机扫码。
