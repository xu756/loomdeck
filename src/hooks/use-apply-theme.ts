import { useEffect } from 'react';
import { getWallpaperPreset } from '@/lib/wallpapers';
import type { ThemeSettings } from '@/types';

export function useApplyTheme(settings: ThemeSettings | undefined) {
  useEffect(() => {
    if (!settings) return;
    const root = document.documentElement;
    root.setAttribute('data-theme', settings.theme);
    root.style.setProperty('--surface-opacity', String(settings.surfaceOpacity));
    root.style.setProperty('--font-scale', String(settings.fontScale));
    root.lang = settings.language;

    if (settings.theme === 'ink-dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    const hasImage = Boolean(settings.backgroundImage?.trim());
    const preset = getWallpaperPreset(settings.backgroundPreset ?? 'none');
    const hasWallpaper = hasImage || preset.id !== 'none';

    root.setAttribute('data-has-wallpaper', hasWallpaper ? 'true' : 'false');
    if (hasWallpaper) {
      const isDarkBackdrop = hasImage ? settings.backgroundDim >= 0.14 : Boolean(preset.isDarkBackdrop);
      root.setAttribute('data-wallpaper-tone', isDarkBackdrop ? 'dark' : 'light');
    } else {
      root.removeAttribute('data-wallpaper-tone');
    }
  }, [settings]);
}
