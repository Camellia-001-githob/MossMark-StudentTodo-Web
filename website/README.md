# 苔·迹 官网

苔·迹（Mossmark）官方网站 —— 纯静态 HTML/CSS，零构建、零依赖。官网是 App 的**唯一分发渠道**：介绍产品、提供 APK 下载、与 App 内「检查更新」共用同一份版本数据。

## 目录结构

```
website/
├── index.html        # 产品主页：功能介绍、更新日志（#changelog）、常见问题（#faq）、下载入口
├── download.html     # 下载页：APK 直链 + 版本信息 + 安装指引
├── css/style.css     # 共享样式（苔原绿设计体系，明暗双主题跟随系统）
├── assets/favicon.svg
├── release/
│   ├── version.json  # 版本数据源（官网下载页 + App 检查更新共用）
│   └── taiji-1.0.5.apk   # ← 放入你打包好的 APK（当前为待补项）
└── tests/check-site.ps1  # 静态检查脚本（发布前必须全绿）
```

## 本地预览

直接双击打开 `index.html` 即可。若要验证下载页的动态版本读取（fetch），需起本地服务（file:// 下部分浏览器会拦截 fetch，页面会自动回退到静态兜底值）：

```powershell
# 任选其一，在 website 目录下执行
python -m http.server 8080
npx serve .
```

## 发布前检查

每次改动后运行（必须全部通过，WARN 为待补占位项）：

```powershell
powershell -ExecutionPolicy Bypass -File tests\check-site.ps1
```

检查内容：必需文件、页面完整性（lang/title/meta）、内部链接与锚点、`version.json` 与更新日志一致性、占位符扫描。

## 部署（腾讯 CloudBase 静态网站托管）

你已在用腾讯 CloudBase（App 的云函数与 version.json 就托管在上面），官网直接传到同一环境的**静态网站托管**即可：

1. 打开 [腾讯云开发控制台](https://console.cloud.tencent.com/tcb/) → 你的环境 → 「静态网站托管」（首次开通有免费额度）
2. 将 `website/` 下的全部内容上传到托管根目录（保持目录结构）
3. 上传后即可通过默认域名访问，形如
   `https://env-00jy6p1lkoo4-static.normal.cloudstatic.cn/...`
4. **App 更新数据**：把 `release/` 里的文件（`version.json` + APK）同时上传到云端的 `苔迹Mossmark/` 目录——App 内「检查更新」读取的是 `…/苔迹Mossmark/version.json`，覆盖后新版本提示即刻生效
5. 若 APK 较大（约 >50MB）上传受限，改放腾讯云 COS，并把 `version.json` 的 `apkUrl` 换成 COS 链接
6. （可选但建议）注册域名 + ICP 备案后在「静态网站托管 → 设置」绑定自定义域名并开启 HTTPS；备案后把页脚的备案号占位替换为真实备案号

## 发版流程（三步，三处自动同步）

1. 把新 APK 放入 `release/`，文件名建议 `taiji-版本号.apk`
2. 更新 `release/version.json`：`versionCode`（+1 递增）、`version`、`features`、`date`、`apkUrl`、`apkSizeMB`
3. 在 `index.html` 的「更新日志」区块（`#changelog`）顶部新增一个版本条目（版本号、versionCode 与 version.json 保持一致；旧条目按需删除，只保留最近版本）
4. 运行检查脚本 → 上传部署

> 官网下载页的版本信息、更新日志、App 内更新提示，读的都是同一份 `version.json`，发版只需改它 + 换 APK + 加日志一条。

## 待补清单（发布前）

| 事项 | 位置 |
|------|------|
| 放入打包好的 APK | `release/taiji-1.0.5.apk` |
| App 真实截图 3–5 张 | 替换 `index.html` 中 `.phone-screen` 占位框 |
| 联系邮箱 | 各页页脚「联系邮箱：占位（待补充）」 |
| 备案号（备案后） | 各页页脚「备案号占位（备案后替换）」 |

## App 侧联动（待单独计划）

App 内 `handleUpdateNow`（`修改版.html:10801-10806`）目前跳转应用商店占位符。既然不上架商店，后续应改为打开官网下载页——涉及修改 App 本体，按工作守则需先出计划确认。
