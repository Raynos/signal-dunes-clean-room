import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { itemDrawing, paletteSvg } from './profiles.mjs';

const workspace = fileURLToPath(new URL('../../..', import.meta.url));
const temporary = mkdtempSync(resolve(tmpdir(), 'dunes-item-art-'));
const columns = 12;
const cell = 100;
const pixels = 96;
try {
  execFileSync('npx', ['vite', 'build', '--ssr', 'src/rpg/items.ts', '--outDir', temporary], { cwd: workspace, stdio: 'inherit' });
  const { ITEMS } = await import(pathToFileURL(resolve(temporary, 'items.js')).href);
  const items = Object.values(ITEMS);
  const rows = Math.ceil(items.length / columns);
  const drawings = items.map((item) => {
    const drawing = itemDrawing(item);
    if (!drawing) throw Error('Missing authored profile for ' + item.id);
    return drawing;
  });
  if (new Set(drawings).size !== items.length) throw Error('Every item must have its own artwork.');
  const figures = drawings.map((drawing, i) =>
    '<g transform="translate(' + (i % columns) * cell + ' ' + Math.floor(i / columns) * cell + ')">' +
    '<ellipse cx="50" cy="83" rx="29" ry="6" fill="#142334" opacity=".08"/>' + drawing + '</g>'
  ).join('');
  const markup = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + columns * cell + ' ' + rows * cell + '"><defs>' +
    paletteSvg() + '</defs>' + figures + '</svg>';
  const svg = resolve(temporary, 'atlas.svg');
  const png = resolve(temporary, 'atlas.png');
  writeFileSync(svg, markup);
  execFileSync('rsvg-convert', ['-w', String(columns * pixels), '-h', String(rows * pixels), '-o', png, svg], { stdio: 'inherit' });
  execFileSync('cwebp', ['-quiet', '-q', '88', '-alpha_q', '96', '-m', '6', png, '-o', resolve(workspace, 'public/signal/item-art.webp')], { stdio: 'inherit' });
  const ids = items.map((item) => '  ' + JSON.stringify(item.id) + ',').join('\n');
  writeFileSync(resolve(workspace, 'src/ui/itemArtCatalog.ts'),
    '// Baked from tools/look/item-art/bake.mjs. The array follows the painted atlas.\n' +
    'export const ART_COLUMNS = ' + columns + ';\n' +
    'export const ART_ROWS = ' + rows + ';\n' +
    'export const ART_ITEMS = [\n' + ids + '\n] as const;\n');
  console.log(items.length + ' object illustrations in ' + columns + ' columns by ' + rows + ' rows.');
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
