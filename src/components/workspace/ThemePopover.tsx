import { Palette } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { useThemeSettingsQuery, useUpdateThemeMutation } from '@/hooks/use-harbor-data';
import { DEFAULT_THEME_SETTINGS } from '@/lib/chrome-adapter';
import { cn } from '@/lib/utils';
import type { ThemeId } from '@/types';

const THEME_OPTIONS: Array<{
  id: ThemeId;
  labelZh: string;
  labelEn: string;
  paper: string;
  accent: string;
}> = [
  { id: 'warm-paper', labelZh: '暖纸', labelEn: 'Warm Paper', paper: '#F6F3EC', accent: '#8E522D' },
  { id: 'soft-sage', labelZh: '浅苔', labelEn: 'Soft Sage', paper: '#F1F4EF', accent: '#37654C' },
  { id: 'soft-clay', labelZh: '陶砂', labelEn: 'Soft Clay', paper: '#F6EEEA', accent: '#984B3A' },
  { id: 'ink-dark', labelZh: '夜墨', labelEn: 'Ink Dark', paper: '#1D1B18', accent: '#CF965F' },
];

export function ThemePopover() {
  const { data: settings = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery();
  const updateTheme = useUpdateThemeMutation();

  const patch = (partial: Partial<typeof settings>) => {
    updateTheme.mutate({ ...settings, ...partial });
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={settings.language === 'zh-CN' ? '外观设置' : 'Appearance'}
          className="text-muted-foreground hover:text-foreground"
        >
          <Palette className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>{settings.language === 'zh-CN' ? '纸面主题' : 'Theme'}</Label>
            <div className="flex rounded-md border border-border bg-muted/60 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => patch({ language: 'zh-CN' })}
                className={cn(
                  'rounded px-2 py-0.5 transition-colors cursor-pointer',
                  settings.language === 'zh-CN'
                    ? 'bg-card text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                中文
              </button>
              <button
                type="button"
                onClick={() => patch({ language: 'en' })}
                className={cn(
                  'rounded px-2 py-0.5 transition-colors cursor-pointer',
                  settings.language === 'en'
                    ? 'bg-card text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                EN
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {THEME_OPTIONS.map((item) => {
              const active = settings.theme === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => patch({ theme: item.id })}
                  className={cn(
                    'flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer',
                    active
                      ? 'border-primary/70 bg-primary/8 text-foreground'
                      : 'border-border/80 bg-background/50 text-muted-foreground hover:border-border hover:text-foreground',
                  )}
                >
                  <span className="flex h-4 w-7 overflow-hidden rounded-sm border border-black/10 shrink-0">
                    <span className="h-full w-1/2" style={{ backgroundColor: item.paper }} />
                    <span className="h-full w-1/2" style={{ backgroundColor: item.accent }} />
                  </span>
                  <span className="truncate">
                    {settings.language === 'zh-CN' ? item.labelZh : item.labelEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <Separator />

        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <Label>{settings.language === 'zh-CN' ? '纸面不透明度' : 'Surface opacity'}</Label>
              <span className="font-mono text-[11px] text-muted-foreground">
                {Math.round(settings.surfaceOpacity * 100)}%
              </span>
            </div>
            <Slider
              min={65}
              max={100}
              step={1}
              value={[Math.round(settings.surfaceOpacity * 100)]}
              onValueChange={([v]) => patch({ surfaceOpacity: v / 100 })}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <Label>{settings.language === 'zh-CN' ? '字号缩放' : 'Typography scale'}</Label>
              <span className="font-mono text-[11px] text-muted-foreground">
                {Math.round(settings.fontScale * 100)}%
              </span>
            </div>
            <Slider
              min={90}
              max={115}
              step={1}
              value={[Math.round(settings.fontScale * 100)]}
              onValueChange={([v]) => patch({ fontScale: v / 100 })}
            />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
