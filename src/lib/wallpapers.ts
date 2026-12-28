import type { WallpaperPresetId } from '@/types'

export interface WallpaperPreset {
  id: WallpaperPresetId
  nameZh: string
  nameEn: string
  cssBackground: string
  previewStyle: string
  isDarkBackdrop?: boolean
}

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: 'none',
    nameZh: '纯净画布',
    nameEn: 'Pure Canvas',
    cssBackground: '',
    previewStyle: 'linear-gradient(135deg, #f5f5f7 0%, #e6eaf2 100%)',
  },
  {
    id: 'coastal-paper',
    nameZh: 'Gemini 极光',
    nameEn: 'Gemini Aurora',
    cssBackground:
      'radial-gradient(ellipse 75% 65% at 18% 18%, rgba(138, 180, 248, 0.5), transparent 55%), radial-gradient(ellipse 70% 60% at 82% 76%, rgba(197, 138, 249, 0.35), transparent 55%), linear-gradient(145deg, #0f172a 0%, #172554 48%, #1e293b 100%)',
    previewStyle:
      'linear-gradient(145deg, #0f172a 0%, #1d4ed8 55%, #8ab4f8 100%)',
    isDarkBackdrop: true,
  },
  {
    id: 'sage-mist',
    nameZh: 'Sonoma 晨雾',
    nameEn: 'Sonoma Mist',
    cssBackground:
      'radial-gradient(ellipse at 22% 18%, rgba(167, 243, 208, 0.38), transparent 54%), radial-gradient(ellipse at 82% 78%, rgba(56, 189, 248, 0.35), transparent 54%), linear-gradient(145deg, #0f1f24 0%, #163742 52%, #235866 100%)',
    previewStyle:
      'linear-gradient(145deg, #0f1f24 0%, #1f5463 55%, #67b7c4 100%)',
    isDarkBackdrop: true,
  },
  {
    id: 'clay-dune',
    nameZh: '柔光浅蓝',
    nameEn: 'Soft Sky',
    cssBackground:
      'radial-gradient(ellipse at 72% 16%, rgba(255, 255, 255, 0.85), transparent 52%), radial-gradient(ellipse at 20% 85%, rgba(147, 197, 253, 0.55), transparent 56%), linear-gradient(155deg, #eff6ff 0%, #dbeafe 55%, #e0e7ff 100%)',
    previewStyle:
      'linear-gradient(155deg, #eff6ff 0%, #bfdbfe 55%, #c7d2fe 100%)',
  },
  {
    id: 'warm-dusk',
    nameZh: '日落晚霞',
    nameEn: 'California Dusk',
    cssBackground:
      'radial-gradient(ellipse at 20% 20%, rgba(251, 146, 60, 0.48), transparent 52%), radial-gradient(ellipse at 82% 76%, rgba(99, 102, 241, 0.42), transparent 54%), linear-gradient(145deg, #1e1b4b 0%, #4c1d4f 48%, #9a3412 100%)',
    previewStyle:
      'linear-gradient(145deg, #1e1b4b 0%, #6d285c 55%, #ea580c 100%)',
    isDarkBackdrop: true,
  },
  {
    id: 'ink-aurora',
    nameZh: '深空曜石',
    nameEn: 'Space Obsidian',
    cssBackground:
      'radial-gradient(ellipse at 25% 20%, rgba(138, 180, 248, 0.2), transparent 48%), radial-gradient(ellipse at 78% 75%, rgba(94, 234, 212, 0.14), transparent 52%), linear-gradient(145deg, #0b0c0e 0%, #13151a 50%, #1c1f26 100%)',
    previewStyle:
      'linear-gradient(145deg, #0b0c0e 0%, #1a1f2b 55%, #334155 100%)',
    isDarkBackdrop: true,
  },
]

export function getWallpaperPreset(id: WallpaperPresetId): WallpaperPreset {
  return WALLPAPER_PRESETS.find((p) => p.id === id) ?? WALLPAPER_PRESETS[0]
}

export async function compressWallpaperFile(
  file: File,
  maxWidth = 1920
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Failed to read image file'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Invalid image file'))
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(reader.result as string)
          return
        }
        ctx.drawImage(img, 0, 0, w, h)
        try {
          const dataUrl = canvas.toDataURL('image/webp', 0.84)
          resolve(
            dataUrl.startsWith('data:image/webp')
              ? dataUrl
              : canvas.toDataURL('image/jpeg', 0.85)
          )
        } catch {
          resolve(reader.result as string)
        }
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  })
}
