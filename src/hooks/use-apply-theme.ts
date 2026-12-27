import { useEffect } from 'react';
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

    if (settings.backgroundImage) {
      document.body.style.backgroundImage = `linear-gradient(rgba(0,0,0,0.08), rgba(0,0,0,0.08)), url(${settings.backgroundImage})`;
      document.body.style.backgroundSize = 'cover';
      document.body.style.backgroundPosition = 'center';
    } else {
      document.body.style.backgroundImage = '';
      document.body.style.backgroundSize = '';
      document.body.style.backgroundPosition = '';
    }
  }, [settings]);
}
