# LoomDeck

[English](README.md) | [简体中文](README.zh-CN.md)

**纯净克制的浏览器起始页与开发者工作台：集多引擎搜索、快捷方式、全量书签管理、标签页整理、自定义壁纸，以及 GH-Proxy GitHub / Docker 加速于一体。**

## ✨ 核心功能

1. **Google 风格纯净起始页（起始页）**
   - 居中时钟问候 + **多搜索引擎切换**（Google / Bing / 百度 / DuckDuckGo / GitHub / Perplexity / Bilibili / 自定义 URL 模板），支持直接输入域名跳转。
   - 收集的**快捷方式网格**支持拖拽排序、图标/Emoji 自定义以及从打开的标签页一键加入。
   - 支持全局 **`⌘K / Ctrl+K` 命令面板**，秒搜全部书签、打开中的标签页与快捷方式。

2. **浏览器书签收藏管理（书签）**
   - 实时读取电脑浏览器全部书签树（`chrome.bookmarks`）。
   - 支持全文搜索、新建文件夹、新建/编辑/重命名书签、一键固定到起始页快捷方式、**行内拖拽排序与跨文件夹拖拽归类**。

3. **标签页与会话整理（标签页）**
   - 按 Chrome Tab Groups、域名与 `Homepages` 自动整理打开中的标签页，支持休眠、去重、整组保存为会话与一键恢复。

4. **GH-Proxy 加速工坊 & GitHub 网页内容加速（GH 加速）**
   - 内置 `v4.gh-proxy.org`、`v6.gh-proxy.org`、`gh-proxy.org`、`gh-proxy.com` 四大预设线路与自定义域名。
   - GitHub 网页内自动注入 Release / 源码归档 / Raw / Actions 产物加速下载按钮，支持可选 HTTP 下载自动拦截、Code 面板 Git Clone 加速开关与私有仓库 GitHub PAT。
   - 完整 GitHub（10 类链接 + `insteadOf` 全局配置）与 Docker（`docker pull` / `podman pull` / Dockerfile / Compose / K8s）加速转换器。

5. **背景壁纸、主题与本地备份（设置）**
   - 4 套纸感主题（暖纸 / 浅苔 / 陶砂 / 夜墨）+ 6 套精选氛围背景 + **本地图片上传 / URL 壁纸**，支持模糊度与可读遮罩调节，自动切换通透磨砂质感。
   - 支持本地 JSON 配置一键导出/导入（自动脱敏隐藏明文 PAT），并已预留 Schema v2 云同步结构，后续接入后端即可支持 GitHub / Google 登录同步。

## 🚀 构建与加载

```bash
bun install
bun test
bun run build
```

打开 `chrome://extensions` → 开启 **开发者模式** → **加载已解压的扩展程序** → 选择 [`dist/`](dist/) 目录即可使用。
