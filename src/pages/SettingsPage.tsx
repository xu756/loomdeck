import { useState } from 'react';
import { Eye, EyeOff, Globe, KeyRound, Plus, ShieldCheck, Trash2, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import {
  useAcceleratorSettingsQuery,
  useThemeSettingsQuery,
  useUpdateAcceleratorMutation,
  useUpdateThemeMutation,
} from '@/hooks/use-harbor-data';
import { DEFAULT_THEME_SETTINGS } from '@/lib/chrome-adapter';
import {
  DEFAULT_ACCELERATOR_SETTINGS,
  getAllProxyNodes,
  normalizeProxyHost,
} from '@/lib/gh-proxy';
import type { PrivateTokenMode, ThemeId } from '@/types';

export function SettingsPage() {
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery();
  const { data: accel = DEFAULT_ACCELERATOR_SETTINGS } = useAcceleratorSettingsQuery();
  const updateTheme = useUpdateThemeMutation();
  const updateAccel = useUpdateAcceleratorMutation();

  const [showToken, setShowToken] = useState(false);
  const [customDomainInput, setCustomDomainInput] = useState('');
  const [bgInput, setBgInput] = useState(theme.backgroundImage);

  const lang = theme.language;
  const nodes = getAllProxyNodes(accel.customDomains);

  const patchAccel = (partial: Partial<typeof accel>) => {
    updateAccel.mutate({ ...accel, ...partial });
  };

  const patchTheme = (partial: Partial<typeof theme>) => {
    updateTheme.mutate({ ...theme, ...partial });
  };

  const handleAddCustomDomain = (e: React.FormEvent) => {
    e.preventDefault();
    const host = normalizeProxyHost(customDomainInput);
    if (!host) return;
    if (nodes.some((n) => n.host === host)) {
      toast.info(lang === 'zh-CN' ? '该域名已存在' : 'Domain already exists');
      return;
    }
    patchAccel({
      customDomains: [...accel.customDomains, host],
      activeDomain: host,
    });
    setCustomDomainInput('');
    toast.success(lang === 'zh-CN' ? `已添加并切换到 ${host}` : `Added & selected ${host}`);
  };

  const handleRemoveCustomDomain = (host: string) => {
    const nextCustom = accel.customDomains.filter((d) => normalizeProxyHost(d) !== host);
    const nextActive = accel.activeDomain === host ? 'v4.gh-proxy.org' : accel.activeDomain;
    patchAccel({ customDomains: nextCustom, activeDomain: nextActive });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-7 sm:px-6">
      <div className="space-y-1">
        <h1 className="font-editorial text-4xl font-normal tracking-tight">
          {lang === 'zh-CN' ? '偏好与加速代理' : 'Preferences & Proxy'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {lang === 'zh-CN'
            ? '所有配置（包括私有仓库 GitHub Token）仅保存在本地浏览器 chrome.storage.local，不上传任何服务器。'
            : 'All settings, including your GitHub PAT, stay strictly local in chrome.storage.local.'}
        </p>
      </div>

      {/* 1. GitHub Page Acceleration & Proxy Nodes */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Zap className="h-4 w-4 text-primary" />
                <span>{lang === 'zh-CN' ? 'GitHub 网页内容加速' : 'GitHub Page Acceleration'}</span>
              </CardTitle>
              <CardDescription className="mt-1">
                {lang === 'zh-CN'
                  ? '在 github.com / gist.github.com 网页中注入加速下载按钮，并支持可选的浏览器下载自动拦截与 Git Clone 加速。'
                  : 'Inject accelerated download buttons on GitHub pages, with optional HTTP download auto-interception and Git Clone toggle.'}
              </CardDescription>
            </div>
            <Switch
              checked={accel.enabled}
              onCheckedChange={(enabled) => patchAccel({ enabled })}
              aria-label="Enable GitHub acceleration"
            />
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* Mirror domain selection */}
          <div className="space-y-2.5">
            <Label className="flex items-center gap-1.5">
              <Globe className="h-3.5 w-3.5 text-muted-foreground" />
              <span>{lang === 'zh-CN' ? '加速代理域名' : 'Proxy Mirror Domain'}</span>
            </Label>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {nodes.map((node) => {
                const selected = accel.activeDomain === node.host;
                return (
                  <div
                    key={node.host}
                    onClick={() => patchAccel({ activeDomain: node.host })}
                    className={`flex items-start justify-between gap-2 rounded-lg border p-3 transition-colors cursor-pointer ${
                      selected
                        ? 'border-primary/70 bg-primary/8'
                        : 'border-border/80 bg-background/50 hover:border-border'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-semibold text-foreground">
                          {node.host}
                        </span>
                        {node.badge && <Badge variant="default">{node.badge}</Badge>}
                      </div>
                      <p className="text-[11px] text-muted-foreground">{node.description}</p>
                    </div>
                    {node.custom && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 shrink-0 text-muted-foreground hover:text-destructive"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveCustomDomain(node.host);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleAddCustomDomain} className="flex gap-2 pt-1">
              <Input
                value={customDomainInput}
                onChange={(e) => setCustomDomainInput(e.target.value)}
                placeholder={
                  lang === 'zh-CN'
                    ? '添加自定义加速域名（如 my-proxy.example.com）'
                    : 'Add custom proxy host (e.g. my-proxy.example.com)'
                }
                className="font-mono text-xs"
              />
              <Button type="submit" variant="outline" size="sm" className="shrink-0 gap-1">
                <Plus className="h-3.5 w-3.5" />
                <span>{lang === 'zh-CN' ? '添加' : 'Add'}</span>
              </Button>
            </form>
          </div>

          <Separator />

          {/* Behavior switches */}
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-0.5">
                <Label htmlFor="auto-intercept-switch">
                  {lang === 'zh-CN'
                    ? 'HTTP 下载自动拦截加速（推荐配合网页按钮使用）'
                    : 'Auto-intercept GitHub HTTP downloads'}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {lang === 'zh-CN'
                    ? '开启后，点击 GitHub 原生 Release、Source Archive、Raw、Actions 产物下载链接时，后台自动改走当前加速域名。'
                    : 'Automatically redirects GitHub Releases, Archives, Raw, and Actions artifact downloads through your active mirror.'}
                </p>
              </div>
              <Switch
                id="auto-intercept-switch"
                checked={accel.autoInterceptDownloads}
                disabled={!accel.enabled}
                onCheckedChange={(autoInterceptDownloads) => patchAccel({ autoInterceptDownloads })}
              />
            </div>

            <div className="flex items-start justify-between gap-4">
              <div className="space-y-0.5">
                <Label htmlFor="git-clone-switch">
                  {lang === 'zh-CN' ? 'Git Clone 加速面板开关' : 'Inject Git Clone accelerator'}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {lang === 'zh-CN'
                    ? '在 GitHub 仓库的「<> Code」下拉面板中注入加速 HTTPS 克隆命令与一键复制，并支持私有仓库 Token 转换。'
                    : 'Adds an accelerated HTTPS git clone block inside GitHub’s <> Code dropdown, with optional private repo token support.'}
                </p>
              </div>
              <Switch
                id="git-clone-switch"
                checked={accel.gitCloneEnabled}
                disabled={!accel.enabled}
                onCheckedChange={(gitCloneEnabled) => patchAccel({ gitCloneEnabled })}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. Private Repository GitHub Token (PAT) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-4 w-4 text-primary" />
            <span>{lang === 'zh-CN' ? '私有仓库加速配置（GitHub PAT）' : 'Private Repository Token (PAT)'}</span>
          </CardTitle>
          <CardDescription>
            {lang === 'zh-CN'
              ? '遵循 GH-Proxy 私有仓库规范，支持 Fine-grained PAT（最小权限：Contents 只读 / 读写）加速拉取私有 Release、Archive、Raw 与 git clone。'
              : 'Uses your Personal Access Token locally to accelerate private Releases, Archives, Raw files, and git clone.'}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="github-pat-input">GitHub Personal Access Token</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  id="github-pat-input"
                  type={showToken ? 'text' : 'password'}
                  value={accel.githubToken}
                  onChange={(e) => patchAccel({ githubToken: e.target.value.trim() })}
                  placeholder="github_pat_... 或 ghp_..."
                  className="pr-9 font-mono text-xs"
                  autoComplete="off"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  aria-label="Toggle token visibility"
                  className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {accel.githubToken && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    patchAccel({ githubToken: '', privateRepoEnabled: false });
                    toast.success(lang === 'zh-CN' ? '已清除本地 Token' : 'Token cleared');
                  }}
                >
                  {lang === 'zh-CN' ? '清空' : 'Clear'}
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border/75 p-3">
              <div className="space-y-0.5">
                <Label htmlFor="private-repo-switch">
                  {lang === 'zh-CN' ? '启用私有仓库 Token 转换' : 'Enable private repo token'}
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  {lang === 'zh-CN'
                    ? '在私有仓库下载及 git clone 面板中附带凭证'
                    : 'Attach PAT when accelerating private repos'}
                </p>
              </div>
              <Switch
                id="private-repo-switch"
                checked={accel.privateRepoEnabled}
                disabled={!accel.githubToken}
                onCheckedChange={(privateRepoEnabled) => patchAccel({ privateRepoEnabled })}
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-border/75 p-3">
              <div className="space-y-0.5">
                <Label htmlFor="auto-detect-private-switch">
                  {lang === 'zh-CN' ? '自动识别 GitHub Private 标签' : 'Auto-detect Private badge'}
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  {lang === 'zh-CN'
                    ? '仅在私有仓库页面自动附加 Token，公开仓库不暴露'
                    : 'Attach token only on detected private repo pages'}
                </p>
              </div>
              <Switch
                id="auto-detect-private-switch"
                checked={accel.autoDetectPrivateRepo}
                disabled={!accel.githubToken}
                onCheckedChange={(autoDetectPrivateRepo) => patchAccel({ autoDetectPrivateRepo })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{lang === 'zh-CN' ? '网页下载 Token 传递格式' : 'Download token format'}</Label>
              <Select
                value={accel.tokenMode}
                onValueChange={(v) => patchAccel({ tokenMode: v as PrivateTokenMode })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="path_prefix">
                    {lang === 'zh-CN'
                      ? '路径前缀（推荐）：/token/<PAT>/https://...'
                      : 'Path prefix (Recommended): /token/<PAT>/...'}
                  </SelectItem>
                  <SelectItem value="target_auth">
                    {lang === 'zh-CN'
                      ? '目标内嵌：/https://oauth2:<PAT>@github.com/...'
                      : 'Target embedded: /https://oauth2:<PAT>@github.com/...'}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>{lang === 'zh-CN' ? 'Git Clone Token 传递格式' : 'Git Clone token format'}</Label>
              <Select
                value={accel.cloneTokenMode}
                onValueChange={(v) => patchAccel({ cloneTokenMode: v as PrivateTokenMode })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="path_prefix">
                    {lang === 'zh-CN'
                      ? '路径前缀：https://proxy/token/<PAT>/https://...'
                      : 'Path prefix: https://proxy/token/<PAT>/...'}
                  </SelectItem>
                  <SelectItem value="proxy_auth">
                    {lang === 'zh-CN'
                      ? '域名凭证：https://oauth2:<PAT>@proxy/https://...'
                      : 'Proxy auth: https://oauth2:<PAT>@proxy/...'}
                  </SelectItem>
                  <SelectItem value="target_auth">
                    {lang === 'zh-CN'
                      ? '目标内嵌：https://proxy/https://oauth2:<PAT>@github...'
                      : 'Target auth: https://proxy/https://oauth2:<PAT>@github...'}
                  </SelectItem>
                  <SelectItem value="header">
                    {lang === 'zh-CN'
                      ? 'Header 参数：git -c http.extraheader=...'
                      : 'Extraheader: git -c http.extraheader=...'}
                  </SelectItem>
                  <SelectItem value="native">
                    {lang === 'zh-CN'
                      ? 'Git 原生交互登录（不拼接明文 Token）'
                      : 'Git native prompt (no plaintext token)'}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-border/70 bg-secondary/40 p-3 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <p className="leading-relaxed">
              {lang === 'zh-CN'
                ? '安全建议：优先创建 Fine-grained PAT 并设置 7–30 天有效期，纯拉取仅授予 Contents: Read-only 权限；请勿将含明文 Token 的远程 URL 提交到公开仓库。'
                : 'Security tip: Prefer a short-lived Fine-grained PAT with minimal Contents: Read-only scope. Never commit URLs containing plaintext tokens.'}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* 3. Workspace Appearance & Behavior */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {lang === 'zh-CN' ? '工作台外观与行为' : 'Workspace Appearance & Behavior'}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{lang === 'zh-CN' ? '默认主题' : 'Theme'}</Label>
              <Select
                value={theme.theme}
                onValueChange={(v) => patchTheme({ theme: v as ThemeId })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="warm-paper">Warm Paper（暖纸）</SelectItem>
                  <SelectItem value="soft-sage">Soft Sage（浅苔）</SelectItem>
                  <SelectItem value="soft-clay">Soft Clay（陶砂）</SelectItem>
                  <SelectItem value="ink-dark">Ink Dark（夜墨）</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>{lang === 'zh-CN' ? '界面语言' : 'Language'}</Label>
              <Select
                value={theme.language}
                onValueChange={(v) => patchTheme({ language: v as 'zh-CN' | 'en' })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="zh-CN">简体中文</SelectItem>
                  <SelectItem value="en">English</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <Label>{lang === 'zh-CN' ? '纸面不透明度' : 'Surface opacity'}</Label>
                <span className="font-mono text-muted-foreground">
                  {Math.round(theme.surfaceOpacity * 100)}%
                </span>
              </div>
              <Slider
                min={65}
                max={100}
                step={1}
                value={[Math.round(theme.surfaceOpacity * 100)]}
                onValueChange={([v]) => patchTheme({ surfaceOpacity: v / 100 })}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <Label>{lang === 'zh-CN' ? '快捷图标尺寸' : 'Shortcut icon size'}</Label>
                <span className="font-mono text-muted-foreground">{theme.iconSize}px</span>
              </div>
              <Slider
                min={40}
                max={60}
                step={2}
                value={[theme.iconSize]}
                onValueChange={([v]) => patchTheme({ iconSize: v })}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bg-image-input">
              {lang === 'zh-CN' ? '可选自定义背景图片 URL' : 'Optional background image URL'}
            </Label>
            <div className="flex gap-2">
              <Input
                id="bg-image-input"
                value={bgInput}
                onChange={(e) => setBgInput(e.target.value)}
                placeholder="https://... (留空使用默认纸感背景)"
                className="text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  patchTheme({ backgroundImage: bgInput.trim() });
                  toast.success(lang === 'zh-CN' ? '背景设置已更新' : 'Background updated');
                }}
              >
                {lang === 'zh-CN' ? '应用' : 'Apply'}
              </Button>
            </div>
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <Label htmlFor="close-dup-newtab">
                {lang === 'zh-CN' ? '自动关闭多余的空白新标签页' : 'Auto-close extra duplicate new tabs'}
              </Label>
              <p className="text-xs text-muted-foreground">
                {lang === 'zh-CN'
                  ? '打开新标签页时，若已有多个空白 Tab Harbor 页面，自动保留当前页并清理多余页。'
                  : 'Keeps only one blank Tab Harbor tab open when creating new tabs.'}
              </p>
            </div>
            <Switch
              id="close-dup-newtab"
              checked={theme.closeDuplicateNewTabs}
              onCheckedChange={(closeDuplicateNewTabs) => patchTheme({ closeDuplicateNewTabs })}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
