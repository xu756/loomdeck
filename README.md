# Tab Harbor v2

[English](README.md) | [简体中文](README.zh-CN.md)

**A rebuilt Chrome New Tab workspace powered by Vite + TanStack + shadcn/ui + TypeScript, with built-in GH-Proxy GitHub page acceleration and a Git / Docker Mirror Workshop.**

## Highlights

- **Calm New Tab Workspace**: Domain & Chrome Tab Group organization, tab sleeping, one-click duplicate cleanup, draggable Quick Links grid, collapsible Saved Sessions, slide-over Todos drawer, and 4 paper-desk themes (`Warm Paper`, `Soft Sage`, `Soft Clay`, `Ink Dark`).
- **GitHub Webpage Acceleration (GH-Proxy)**:
  - Preset mirror domains: `v4.gh-proxy.org`, `v6.gh-proxy.org`, `gh-proxy.org`, `gh-proxy.com`, plus custom mirror hosts.
  - Inline accelerated download & copy buttons injected on GitHub Releases, Source Archives, Raw/Blob files, Actions Artifacts, and Gists.
  - Optional background HTTP download auto-interception (`chrome.downloads.onCreated`) with loop prevention.
  - Toggleable `<> Code` panel Git Clone accelerator with private repository GitHub PAT support (`/token/<PAT>/...`, `oauth2:<PAT>@proxy`, target-embedded credentials, `http.extraheader`, and native Git prompt).
- **Embedded GH-Proxy Workshop**: Accelerate GitHub resources (`Direct URL`, `Git Clone`, `Wget`, `cURL`, global `insteadOf`) and Docker images (`docker pull`, `podman pull`, `Dockerfile`, `Compose`, `Kubernetes`) directly from the New Tab homepage or dedicated Accelerator tab.

## Development & Installation

```bash
pnpm install
pnpm test
pnpm build
```

Load the compiled [`dist/`](dist/) directory as an unpacked extension in `chrome://extensions`.

For local preview with live HMR:

```bash
pnpm dev
```
