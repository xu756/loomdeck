import type { WallpaperPresetId } from '@/types';

export interface WallpaperPreset {
  id: WallpaperPresetId;
  nameZh: string;
  nameEn: string;
  cssBackground: string;
  previewStyle: string;
  isDarkBackdrop?: boolean;
}

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: 'none',
    nameZh: '纯净纸面',
    nameEn: 'Pure Paper',
    cssBackground: '',
    previewStyle: 'linear-gradient(135deg, #f6f3ec 0%, #eae2d4 100%)',
  },
  {
    id: 'warm-dusk',
    nameZh: '暮光暖霞',
    nameEn: 'Warm Dusk',
    cssBackground:
      'radial-gradient(ellipse at 18% 22%, rgba(226, 175, 126, 0.55), transparent 52%), radial-gradient(ellipse at 82% 76%, rgba(168, 94, 51, 0.42), transparent 54%), linear-gradient(145deg, #2d241f 0%, #4d382c 48%, #8f6045 100%)',
    previewStyle:
      'linear-gradient(145deg, #2d241f 0%, #634434 55%, #c98f61 100%)',
    isDarkBackdrop: true,
  },
  {
    id: 'sage-mist',
    nameZh: '林雾松风',
    nameEn: 'Sage Mist',
    cssBackground:
      'radial-gradient(ellipse at 24% 18%, rgba(176, 206, 184, 0.52), transparent 54%), radial-gradient(ellipse at 80% 80%, rgba(71, 118, 92, 0.38), transparent 55%), linear-gradient(145deg, #1f2e27 0%, #324a3e 52%, #597967 100%)',
    previewStyle:
      'linear-gradient(145deg, #1f2e27 0%, #3b5849 55%, #84a892 100%)',
    isDarkBackdrop: true,
  },
  {
    id: 'clay-dune',
    nameZh: '沙丘晨光',
    nameEn: 'Clay Dune',
    cssBackground:
      'radial-gradient(ellipse at 72% 16%, rgba(247, 224, 203, 0.8), transparent 50%), radial-gradient(ellipse at 20% 85%, rgba(196, 134, 108, 0.45), transparent 54%), linear-gradient(155deg, #f3e4d8 0%, #e4c6b2 55%, #cfa189 100%)',
    previewStyle:
      'linear-gradient(155deg, #f3e4d8 0%, #e1bfa9 55%, #c7957c 100%)',
  },
  {
    id: 'coastal-paper',
    nameZh: '海盐静水',
    nameEn: 'Coastal Mist',
    cssBackground:
      'radial-gradient(ellipse at 18% 15%, rgba(214, 232, 240, 0.72), transparent 52%), radial-gradient(ellipse at 85% 84%, rgba(92, 130, 148, 0.44), transparent 54%), linear-gradient(145deg, #21303a 0%, #375161 52%, #688999 100%)',
    previewStyle:
      'linear-gradient(145deg, #21303a 0%, #416072 55%, #84a4b3 100%)',
    isDarkBackdrop: true,
  },
  {
    id: 'ink-aurora',
    nameZh: '深夜书灯',
    nameEn: 'Night Study',
    cssBackground:
      'radial-gradient(ellipse at 25% 20%, rgba(207, 150, 95, 0.24), transparent 48%), radial-gradient(ellipse at 78% 75%, rgba(96, 114, 102, 0.28), transparent 52%), linear-gradient(145deg, #121110 0%, #1c1a17 50%, #27221d 100%)',
    previewStyle:
      'linear-gradient(145deg, #121110 0%, #23201b 55%, #5c4530 100%)',
    isDarkBackdrop: true,
  },
];

export function getWallpaperPreset(id: WallpaperPresetId): WallpaperPreset {
  return WALLPAPER_PRESETS.find((p) => p.id === id) ?? WALLPAPER_PRESETS[0];
}

/**
 * Compresses a user-selected image file to a storage-friendly WebP/JPEG data URL
 * so local background wallpapers load instantly inside chrome.storage.local.
 */
export async function compressWallpaperFile(file: File, maxWidth = 1920): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        try {
          const dataUrl = canvas.toDataURL('image/webp', 0.84);
          resolve(dataUrl.startsWith('data:image/webp') ? dataUrl : canvas.toDataURL('image/jpeg', 0.85));
        } catch {
          resolve(reader.result as string);
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
