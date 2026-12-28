# Tab Harbor Agent Guide

This file captures project-level design and implementation constraints for agents working in this repository.

## Design Direction

1. Tab Harbor is a quiet browser workspace, not a loud SaaS dashboard, wallpaper page, or gamified productivity product.
2. Preserve the calm / literary / composed identity. Interfaces should feel like a reading desk or paper workspace.
3. Prefer scanability over spectacle. If a change makes the page louder before it makes it clearer, reject it.
4. Keep secondary controls quiet. Theme controls, drawer triggers, archive actions, and helper affordances must not visually outrank tab content.
5. Avoid decorative chrome that does not improve hierarchy, orientation, or atmosphere.

## UI Guardrails

1. Do not rely on hover alone for critical controls or discoverability.
2. Keyboard focus must stay visible and usable.
3. Reduced-motion users must still understand every state change without animation.
4. Compact controls still need comfortable hit targets.
5. Theme changes must update the full environment, not just local controls.

## Frontend Architecture (v2)

1. Built with **Vite + React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui (Base UI / `@base-ui/react`) + TanStack Query + TanStack Router**.
2. Multi-target extension build via `scripts/build-extension.mjs`:
   - `index.html` (New Tab workspace) & `popup.html` (Toolbar popup)
   - `src/background/index.ts` → `dist/background.js` (MV3 service worker)
   - `src/content/github-accelerator.ts` → `dist/content/github-accelerator.js` (IIFE content script)
3. All storage and Chrome API access goes through `src/lib/chrome-adapter.ts` with a clean `localStorage` + sample tabs fallback for local `bun dev` browser preview.
4. All GH-Proxy GitHub & Docker rewrite rules live as pure, unit-tested functions in `src/lib/gh-proxy.ts`.

## Validation

1. Run `bun test` (Vitest) and `bun run build` (`tsc -b && node scripts/build-extension.mjs`) after code changes.
2. Verify the UI in a real browser session (`bun dev` or loaded `dist/`).
