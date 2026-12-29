import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')

async function buildExtension() {
  // 1. Build HTML pages (newtab + popup) and copy public/ (manifest + icons)
  await build({
    configFile: path.resolve(rootDir, 'vite.config.ts'),
  })

  // 2. Build MV3 service worker as single ES bundle
  await build({
    configFile: false,
    resolve: {
      alias: {
        '@': path.resolve(rootDir, 'src'),
      },
    },
    publicDir: false,
    build: {
      outDir: path.resolve(rootDir, 'dist'),
      emptyOutDir: false,
      sourcemap: false,
      lib: {
        entry: path.resolve(rootDir, 'src/background/index.ts'),
        formats: ['es'],
        fileName: () => 'background.js',
      },
      rollupOptions: {
        output: {
          codeSplitting: true,
        },
      },
    },
  })

  // 3. Build GitHub content script as single IIFE bundle
  await build({
    configFile: false,
    resolve: {
      alias: {
        '@': path.resolve(rootDir, 'src'),
      },
    },
    publicDir: false,
    build: {
      outDir: path.resolve(rootDir, 'dist/content'),
      emptyOutDir: false,
      sourcemap: false,
      lib: {
        entry: path.resolve(rootDir, 'src/content/github-accelerator.ts'),
        name: 'TabHarborGitHubAccelerator',
        formats: ['iife'],
        fileName: () => 'github-accelerator.js',
      },
      rollupOptions: {
        output: {
          codeSplitting: true,
        },
      },
    },
  })

  // 4. Build arXiv / Hugging Face / Docker Hub helper content script as single IIFE bundle
  await build({
    configFile: false,
    resolve: {
      alias: {
        '@': path.resolve(rootDir, 'src'),
      },
    },
    publicDir: false,
    build: {
      outDir: path.resolve(rootDir, 'dist/content'),
      emptyOutDir: false,
      sourcemap: false,
      lib: {
        entry: path.resolve(rootDir, 'src/content/research-helper.ts'),
        name: 'LoomDeckResearchHelper',
        formats: ['iife'],
        fileName: () => 'research-helper.js',
      },
      rollupOptions: {
        output: {
          codeSplitting: true,
        },
      },
    },
  })

  console.log('\n[loomdeck] Extension build complete -> dist/')
}

buildExtension().catch((err) => {
  console.error('[loomdeck] Build failed:', err)
  process.exit(1)
})
