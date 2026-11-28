import { chromium } from "@playwright/test";
const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${pad ? 0 : 96}" fill="#0b3d3a"/>
  <g transform="translate(256 256) scale(${pad ? 0.72 : 0.9}) translate(-256 -256)">
    <path d="M112 132h288a36 36 0 0 1 36 36v150a36 36 0 0 1-36 36H236l-82 66v-66h-42a36 36 0 0 1-36-36V168a36 36 0 0 1 36-36z" fill="#ffffff"/>
    <path d="M178 246l52 52 106-110" fill="none" stroke="#0b3d3a" stroke-width="42" stroke-linecap="round" stroke-linejoin="round"/>
  </g></svg>`;
const browser = await chromium.launch();
const page = await browser.newPage();
const out = process.argv[2];
for (const [name, size, pad] of [["icon-192.png",192,false],["icon-512.png",512,false],["maskable-512.png",512,true],["apple-touch-icon.png",180,true]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg(pad).replace("<svg", `<svg width="${size}" height="${size}"`)}</body></html>`);
  await page.screenshot({ path: `${out}/${name}`, omitBackground: true });
}
await browser.close();
import("node:fs").then(fs => fs.writeFileSync(`${out}/icon.svg`, svg(false)));
