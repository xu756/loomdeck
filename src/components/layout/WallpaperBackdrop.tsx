import { useThemeSettingsQuery } from '@/hooks/use-harbor-data'
import { DEFAULT_THEME_SETTINGS } from '@/lib/chrome-adapter'
import { getWallpaperPreset } from '@/lib/wallpapers'

export function WallpaperBackdrop() {
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery()
  const hasImage = Boolean(theme.backgroundImage?.trim())
  const preset = getWallpaperPreset(theme.backgroundPreset ?? 'none')

  if (!hasImage && preset.id === 'none') {
    return null
  }

  return (
    <div
      aria-hidden='true'
      className='pointer-events-none fixed inset-0 -z-10 overflow-hidden'
    >
      {hasImage ? (
        <div
          className='absolute inset-0 bg-cover bg-center transition-[filter] duration-300'
          style={{
            backgroundImage: `url("${theme.backgroundImage}")`,
            filter:
              theme.backgroundBlur > 0
                ? `blur(${theme.backgroundBlur}px)`
                : undefined,
            transform: theme.backgroundBlur > 0 ? 'scale(1.05)' : undefined,
          }}
        />
      ) : (
        <div
          className='absolute inset-0 transition-opacity duration-300'
          style={{
            background: preset.cssBackground,
            filter:
              theme.backgroundBlur > 0
                ? `blur(${theme.backgroundBlur}px)`
                : undefined,
            transform: theme.backgroundBlur > 0 ? 'scale(1.04)' : undefined,
          }}
        />
      )}

      {/* Readability scrim */}
      <div
        className='absolute inset-0 transition-opacity duration-200'
        style={{
          backgroundColor: `rgba(14, 12, 10, ${Math.max(0, Math.min(0.7, theme.backgroundDim ?? 0.18))})`,
        }}
      />
    </div>
  )
}
