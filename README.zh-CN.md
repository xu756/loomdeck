# Tab Harbor v2

[English](README.md) | [简体中文](README.zh-CN.md)

**基于 Vite + TanStack + shadcn/ui + TypeScript 全新重构的浏览器新标签页工作台，集成 GH-Proxy GitHub 网页内容加速与首页 Git / Docker 镜像加速工坊。**

## ✨ 核心功能

### 1. 安静的新标签页工作台
- **标签页自动整理**：自动按 Chrome Tab Groups、域名与 `Homepages` 归类，支持实时筛选、休眠标签页（释放内存）、一键清理重复标签页。
- **快捷方式网格**：支持站点图标或 Emoji、拖拽排序，支持直接从当前打开的标签页一键加入。
- **已保存会话**：将当前窗口或单个分组一键存为会话，支持折叠、双击重命名与整组恢复。
- **轻量待办抽屉**：侧边滑出纸条抽屉，支持备注、搜索、归档与清空归档。
- **四套纸感主题**：Warm Paper（暖纸）、Soft Sage（浅苔）、Soft Clay（陶砂）、Ink Dark（夜墨），支持纸面不透明度、字号/图标缩放、自定义背景图与中英文切换。

### 2. GitHub 网页内容加速（GH-Proxy）
- **多加速域名预设**：内置 `v4.gh-proxy.org`、`v6.gh-proxy.org`、`gh-proxy.org`、`gh-proxy.com`，并支持添加自定义镜像域名。
- **网页内一键加速注入**：在 `github.com` 与 `gist.github.com` 的 Release 资产、源码归档（Zip / Tar.gz）、Raw 文件、GitHub Actions 产物旁自动注入「⚡ 加速下载」与「复制」按钮。
- **HTTP 下载自动拦截（可选开关）**：开启后，直接点击 GitHub 原生下载链接时后台自动改走当前加速域名，自动防循环。
- **Git Clone 加速面板（独立开关）**：在仓库 `<> Code` 面板中注入 GH-Proxy 加速克隆命令、节点切换与加速 ZIP 下载。
- **私有仓库 GitHub PAT 支持**：本地配置个人访问令牌（仅存 `chrome.storage.local`），支持自动识别 GitHub Private 仓库标签，并支持路径前缀 `/token/<PAT>/...`、域名凭证、目标内嵌凭证、HTTP Header / `extraheader` 及 Git 原生凭证等模式。

### 3. 首页内置 GH-Proxy 加速工坊
- **GitHub 资源加速**：支持全 10 类 GitHub 资源链接识别与转换（原始链接 / Git Clone / Wget / cURL），同时输出 4 条加速线路，并附带 Git 全局 `insteadOf` 配置命令。
- **Docker 镜像加速**：支持 Docker Hub、GHCR、GCR、registry.k8s.io、Quay、MCR 等注册表，一键生成 `docker pull`、`podman pull`、Dockerfile `FROM`、Compose 与 K8s YAML 加速指令。

## 🛠️ 技术栈

- **Vite 7 + React 19 + TypeScript**
- **TanStack Query v5 + TanStack Router**
- **shadcn/ui + Radix UI + Tailwind CSS v4 + Lucide Icons**
- **Vitest** 单元测试

## 🚀 构建与安装

```bash
pnpm install
pnpm test
pnpm build
```

构建完成后，在 Chrome / Edge 中打开 `chrome://extensions`：
1. 开启 **开发者模式（Developer mode）**
2. 点击 **加载已解压的扩展程序（Load unpacked）**
3. 选择构建产物目录 [`dist/`](dist/)

本地浏览器预览开发模式：

```bash
pnpm dev
```

## 🔒 隐私说明

所有数据（快捷方式、已保存会话、待办、主题偏好、自定义加速域名及私有仓库 GitHub Token）均仅保存在本地 `chrome.storage.local`，不会上传到任何第三方服务器。
