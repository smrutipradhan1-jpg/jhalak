import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// `--mode artifact` builds one self-contained HTML file for the shareable web prototype.
// That build loads fonts from Google Fonts; the phone app bundles them (src/fonts.js).
const FONTS = 'https://fonts.googleapis.com/css2?family=Baloo+2:wght@500;700;800&family=Baloo+Da+2:wght@700&family=Baloo+Tammudu+2:wght@700&family=Baloo+Thambi+2:wght@700&family=Baloo+Bhai+2:wght@700&family=Baloo+Tamma+2:wght@700&family=Baloo+Bhaina+2:wght@700&family=Baloo+Chettan+2:wght@700&family=Baloo+Paaji+2:wght@700&family=Noto+Naskh+Arabic:wght@700&family=Noto+Sans+Ol+Chiki:wght@700&family=Noto+Sans+Meetei+Mayek:wght@700&display=swap';
export default defineConfig(({ mode }) => ({
  base: './',
  server: { fs: { allow: ['..'] } },
  plugins: [
    { name: 'preview-fonts', transformIndexHtml: (html) => html.replace('<!--PREVIEW_FONTS-->', mode === 'artifact' ? `<link rel="preconnect" href="https://fonts.googleapis.com"><link href="${FONTS}" rel="stylesheet">` : '') },
    ...(mode === 'artifact' ? [viteSingleFile()] : []),
  ],
  build: { outDir: mode === 'artifact' ? 'dist-preview' : 'dist', target: 'es2020' },
}));
