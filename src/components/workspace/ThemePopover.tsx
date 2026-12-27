import { Image, Palette } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { useThemeSettingsQuery, useUpdateThemeMutation } from '@/hooks/use-harbor-data';
import { DEFAULT_THEME_SETTINGS } from '@/lib/chrome-adapter';
import { cn } from '@/lib/utils';
import { WALLPAPER_PRESETS } from '@/lib/wallpapers';
import type { ThemeId } from '@/types';

const THEME_OPTIONS: Array<{
  id: ThemeId;
  labelZh: string;
  labelEn: string;
  paper: string;
  accent: string;
}> = [
  { id: 'warm-paper', labelZh: '暖纸', labelEn: 'Warm Paper', paper: '#F5F2EA', accent: '#93532D' },
  { id: 'soft-sage', labelZh: '浅苔', labelEn: 'Soft Sage', paper: '#F0F4EE', accent: '#35664B' },
  { id: 'soft-clay', labelZh: '陶砂', labelEn: 'Soft Clay', paper: '#F6EDE8', accent: '#9A4B3A' },
  { id: 'ink-dark', labelZh: '夜墨', labelEn: 'Ink Dark', paper: '#1D1B18', accent: '#D49A62' },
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
          aria-label={settings.language === 'zh-CN' ? '外观与背景' : 'Appearance & wallpaper'}
          className="text-muted-foreground hover:text-foreground"
        >
          <Palette className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-4">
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
                      ? 'border-primary/70 bg-primary/10 text-foreground'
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

        {/* Quick Background Presets */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="flex items-center gap-1.5">
              <Image className="h-3.5 w-3.5 text-muted-foreground" />
              <span>{settings.language === 'zh-CN' ? '快速背景壁纸' : 'Backdrop'}</span>
            </Label>
            <Link to="/settings" className="text-[11px] text-primary hover:underline">
              {settings.language === 'zh-CN' ? '上传图片 →' : 'Upload →'}
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {WALLPAPER_PRESETS.map((preset) => {
              const active = !settings.backgroundImage && settings.backgroundPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    patch({ backgroundPreset: preset.id, backgroundImage: '' })
                  }
                  className={cn(
                    'flex flex-col items-center gap-1 rounded-lg border p-1.5 text-[10px] transition-all cursor-pointer',
                    active
                      ? 'border-primary ring-1 ring-primary/40 text-foreground font-medium'
                      : 'border-border/75 text-muted-foreground hover:border-border hover:text-foreground',
                  )}
                >
                  <span
                    className="h-7 w-full rounded-md border border-black/10"
                    style={{ background: preset.previewStyle }}
                  />
                  <span className="truncate w-full text-center">
                    {settings.language === 'zh-CN' ? preset.nameZh : preset.nameEn}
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
              <Label>{settings.language === 'zh-CN' ? '卡片通透度' : 'Surface opacity'}</Label>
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
