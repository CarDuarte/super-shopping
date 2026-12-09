// Renders public/icon.svg into the PNG sizes the web app needs. Run with: npm run icons
import sharp from 'sharp';

const src = 'public/icon.svg';
for (const [file, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  await sharp(src, { density: 300 }).resize(size, size).png().toFile(`public/${file}`);
  console.log('wrote', file);
}
