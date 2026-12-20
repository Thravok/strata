# Strata

Pixel-perfect pattern wallpapers, generated for your exact screen.

Pick a pattern and colors, choose your device (about 200 phones, tablets, Macs, PCs and monitors, or enter a size manually), and Strata renders the wallpaper natively at the screen's physical resolution. Lines are laid out in points and rasterized at full density, so nothing is upscaled and HiDPI screens stay sharp.

Patterns: Topographic, Circuit, Swarm, Matrix, Camo, Glitch Camo, Carbon Fiber, Marble, Damascus and Damascus Camo. Vector patterns also export as SVG.

## Development

```bash
npm install
npm run dev     # Vite dev server
npm run build   # typecheck + production build to dist/
```

Built with Vite and TypeScript, no framework. Rendering runs in a Web Worker on `OffscreenCanvas`.

## License

[MIT](LICENSE)
