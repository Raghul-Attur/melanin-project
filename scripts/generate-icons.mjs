import sharp from "sharp";
import { mkdirSync } from "fs";

mkdirSync("public/icons", { recursive: true });

const sizes = [192, 512];
const bg = { r: 10, g: 10, b: 10, alpha: 1 };

for (const size of sizes) {
  const radius = size * 0.2;
  const svg = `
    <svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="#0a0a0a"/>
      <text 
        x="50%" y="54%" 
        text-anchor="middle" 
        dominant-baseline="middle"
        font-size="${size * 0.4}" 
        font-family="system-ui, sans-serif"
        fill="white"
      >M</text>
    </svg>`;

  await sharp(Buffer.from(svg))
    .resize(size, size)
    .png()
    .toFile(`public/icons/icon-${size}.png`);

  console.log(`Generated icon-${size}.png`);
}