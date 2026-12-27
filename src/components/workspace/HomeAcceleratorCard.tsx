import { useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowUpRight, Check, Container, Copy, ExternalLink, GitBranch, KeyRound, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  useAcceleratorSettingsQuery,
  useThemeSettingsQuery,
  useUpdateAcceleratorMutation,
} from '@/hooks/use-harbor-data';
import { DEFAULT_THEME_SETTINGS, openUrlsInTabs } from '@/lib/chrome-adapter';
import {
  buildDockerCommand,
  buildGitHubCommand,
  DEFAULT_ACCELERATOR_SETTINGS,
  DOCKER_QUICK_EXAMPLES,
  getAllProxyNodes,
  GITHUB_QUICK_EXAMPLES,
  parseGitHubResource,
} from '@/lib/gh-proxy';
import { t } from '@/lib/i18n';
import { copyToClipboard } from '@/lib/utils';
import type { DockerOutputMode, GitHubOutputMode } from '@/types';

export function HomeAcceleratorCard() {
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery();
  const { data: config = DEFAULT_ACCELERATOR_SETTINGS } = useAcceleratorSettingsQuery();
  const updateConfig = useUpdateAcceleratorMutation();

  const [ghInput, setGhInput] = useState('');
  const [ghMode, setGhMode] = useState<GitHubOutputMode>('raw');
  const [useToken, setUseToken] = useState(false);

  const [dockerInput, setDockerInput] = useState('');
  const [dockerMode, setDockerMode] = useState<DockerOutputMode>('docker_pull');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const lang = theme.language;
  const nodes = useMemo(() => getAllProxyNodes(config.customDomains), [config.customDomains]);

  const parsedGh = useMemo(
    () => parseGitHubResource(ghInput, config.customDomains),
    [ghInput, config.customDomains],
  );

  const effectiveTokenMode = ghMode === 'git_clone' ? config.cloneTokenMode : config.tokenMode;

  const ghResult = useMemo(() => {
    if (!parsedGh.valid) return '';
    return buildGitHubCommand({
      domain: config.activeDomain,
      resource: parsedGh,
      mode: ghMode,
      token: config.githubToken,
      useToken: useToken && Boolean(config.githubToken),
      tokenMode: effectiveTokenMode,
    });
  }, [parsedGh, config, ghMode, useToken, effectiveTokenMode]);

  const dockerResult = useMemo(
    () => buildDockerCommand(config.activeDomain, dockerInput, dockerMode, config.customDomains),
    [config.activeDomain, dockerInput, dockerMode, config.customDomains],
  );

  const handleCopy = async (text: string, key: string) => {
    if (!text) return;
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      toast.success(t(lang, 'copied'));
      setTimeout(() => setCopiedKey(null), 1500);
    }
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-primary" />
            <CardTitle>{lang === 'zh-CN' ? 'GH-Proxy 加速台' : 'GH-Proxy Quick Boost'}</CardTitle>
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={config.activeDomain}
              onValueChange={(host) => updateConfig.mutate({ ...config, activeDomain: host })}
            >
              <SelectTrigger className="h-7 w-auto min-w-[138px] text-[11px] font-mono">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {nodes.map((node) => (
                  <SelectItem key={node.host} value={node.host}>
                    <span className="font-mono">{node.host}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Link
              to="/accelerator"
              className="inline-flex items-center gap-0.5 text-xs text-muted-foreground hover:text-primary transition-colors"
            >
              <span>{lang === 'zh-CN' ? '完整工坊' : 'Full'}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        <Tabs defaultValue="github">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="github">
              <GitBranch className="h-3.5 w-3.5" />
              <span>{t(lang, 'githubTab')}</span>
            </TabsTrigger>
            <TabsTrigger value="docker">
              <Container className="h-3.5 w-3.5" />
              <span>{t(lang, 'dockerTab')}</span>
            </TabsTrigger>
          </TabsList>

          {/* GitHub Resource Tab */}
          <TabsContent value="github" className="space-y-3">
            <Input
              value={ghInput}
              onChange={(e) => setGhInput(e.target.value)}
              placeholder={t(lang, 'githubInputPlaceholder')}
              className="font-mono text-xs"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['raw', lang === 'zh-CN' ? '直链' : 'URL'],
                    ['git_clone', 'Git Clone'],
                    ['wget', 'Wget'],
                    ['curl', 'cURL'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setGhMode(m)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      ghMode === m
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-secondary/80 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer">
                <KeyRound className="h-3 w-3" />
                <span>{lang === 'zh-CN' ? '私有 Token' : 'PAT'}</span>
                <Switch
                  checked={useToken && Boolean(config.githubToken)}
                  disabled={!config.githubToken}
                  onCheckedChange={(checked) => setUseToken(checked)}
                />
              </label>
            </div>

            {!config.githubToken && (
              <div className="text-[11px] text-muted-foreground">
                <Link to="/settings" className="underline underline-offset-2 hover:text-primary">
                  {t(lang, 'tokenNotConfigured')}
                </Link>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {GITHUB_QUICK_EXAMPLES.slice(0, 4).map((ex) => (
                <button
                  key={ex.url}
                  type="button"
                  onClick={() => {
                    setGhInput(ex.url);
                    setGhMode(ex.suggestedMode);
                  }}
                  className="rounded-full border border-border/80 bg-background/60 px-2.5 py-0.5 text-[11px] text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors cursor-pointer"
                >
                  {lang === 'zh-CN' ? ex.label : ex.labelEn}
                </button>
              ))}
            </div>

            {ghResult && (
              <div className="rounded-lg border border-border bg-background/80 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="secondary" className="font-mono text-[10px]">
                    {config.activeDomain}
                  </Badge>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => handleCopy(ghResult, 'gh-home')}
                    >
                      {copiedKey === 'gh-home' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedKey === 'gh-home' ? t(lang, 'copied') : t(lang, 'copy')}</span>
                    </Button>
                    {ghMode === 'raw' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => openUrlsInTabs([ghResult])}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>{t(lang, 'open')}</span>
                      </Button>
                    )}
                  </div>
                </div>
                <code className="block break-all font-mono text-[11px] leading-relaxed text-foreground/90">
                  {ghResult}
                </code>
              </div>
            )}
          </TabsContent>

          {/* Docker Mirror Tab */}
          <TabsContent value="docker" className="space-y-3">
            <Input
              value={dockerInput}
              onChange={(e) => setDockerInput(e.target.value)}
              placeholder={t(lang, 'dockerInputPlaceholder')}
              className="font-mono text-xs"
            />

            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['docker_pull', 'docker pull'],
                  ['podman_pull', 'podman pull'],
                  ['image', lang === 'zh-CN' ? '镜像地址' : 'Image'],
                  ['dockerfile', 'Dockerfile'],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDockerMode(m)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    dockerMode === m
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-secondary/80 text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {DOCKER_QUICK_EXAMPLES.slice(0, 4).map((img) => (
                <button
                  key={img}
                  type="button"
                  onClick={() => setDockerInput(img)}
                  className="rounded-full border border-border/80 bg-background/60 px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors cursor-pointer"
                >
                  {img}
                </button>
              ))}
            </div>

            {dockerResult && (
              <div className="rounded-lg border border-border bg-background/80 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="secondary" className="font-mono text-[10px]">
                    {config.activeDomain}/docker
                  </Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => handleCopy(dockerResult, 'docker-home')}
                  >
                    {copiedKey === 'docker-home' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedKey === 'docker-home' ? t(lang, 'copied') : t(lang, 'copy')}</span>
                  </Button>
                </div>
                <code className="block break-all font-mono text-[11px] leading-relaxed text-foreground/90">
                  {dockerResult}
                </code>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
