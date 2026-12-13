// 真实浏览器录制 · 教学一（按旁白节拍走位）
const path = require('path');
const fs = require('fs');
const { chromium } = require('/Users/xiyiteng/.npm-global/lib/node_modules/playwright');

const OUT = path.resolve(__dirname, 'raw');
fs.mkdirSync(OUT, { recursive: true });
const url = 'file://' + path.resolve(__dirname, '..', 'index.html');
const W = 1920, H = 1080;

const CURSOR_CSS = `
  html,body{cursor:none !important}
  #demo-cursor{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none}
  #demo-cursor .ring{position:absolute;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;
    border:2px solid rgba(255,236,190,.95);box-shadow:0 0 0 1px rgba(0,0,0,.55),0 0 18px rgba(245,194,66,.55);
    background:radial-gradient(circle,rgba(255,236,190,.16),transparent 65%)}
  #demo-cursor .dot{position:absolute;left:0;top:0;width:8px;height:8px;margin:-4px 0 0 -4px;border-radius:50%;
    background:#fff6dc;box-shadow:0 0 10px rgba(245,194,66,.9)}
  #demo-cursor .pulse{position:absolute;left:0;top:0;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50%;
    border:2px solid rgba(245,194,66,.95);opacity:0;transform:scale(.3)}
  #demo-cursor .pulse.on{animation:pulse .5s ease-out}
  @keyframes pulse{0%{opacity:.95;transform:scale(.35)}100%{opacity:0;transform:scale(3.2)}}
`;

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: W, height: H }, deviceScaleFactor: 1,
    recordVideo: { dir: OUT, size: { width: W, height: H } }
  });
  await context.addInitScript(css => {
    const style = document.createElement('style'); style.textContent = css;
    document.addEventListener('DOMContentLoaded', () => {
      document.head.appendChild(style);
      const c = document.createElement('div'); c.id = 'demo-cursor';
      c.innerHTML = '<div class="ring"></div><div class="dot"></div><div class="pulse"></div>';
      document.body.appendChild(c);
      const pulse = c.querySelector('.pulse');
      window.addEventListener('mousemove', e => { c.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; }, true);
      window.addEventListener('mousedown', () => { pulse.classList.remove('on'); void pulse.offsetWidth; pulse.classList.add('on'); }, true);
    });
  }, CURSOR_CSS);

  const page = await context.newPage();
  const t0 = Date.now();
  const marks = [];
  const mark = (name) => marks.push({ name, t: +((Date.now() - t0) / 1000).toFixed(2) });
  const sleep = ms => page.waitForTimeout(ms);
  const box = async () => page.evaluate(() => { const r = document.getElementById('field').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  let B;
  const cell = async (cx, cy, settle = 260) => {
    const x = B.x + (cx * 50 + 25) * B.w / 1600, y = B.y + (cy * 50 + 25) * B.h / 900;
    await page.mouse.move(x, y, { steps: 16 }); await sleep(140);
    await page.mouse.down(); await sleep(70); await page.mouse.up(); await sleep(settle);
  };
  const moveTo = async (x, y, steps = 22) => { await page.mouse.move(x, y, { steps }); await sleep(220); };
  const clickSel = async (sel, settle = 500) => {
    const r = await page.locator(sel).boundingBox();
    await moveTo(r.x + r.width / 2, r.y + r.height / 2, 18);
    await page.mouse.down(); await sleep(70); await page.mouse.up(); await sleep(settle);
  };

  await page.goto(url);
  await sleep(2600);
  mark('title');
  await moveTo(520, 520, 30); await sleep(900);
  await moveTo(560, 762, 22); await sleep(900);
  mark('ready');
  await clickSel('#btn-tutorial', 1500);
  B = await box();
  mark('battle');
  await clickSel('#hud-speed button[data-speed="2"]', 600);
  mark('fast0');

  // 左栏导览
  await moveTo(B.x - 80, 300, 26); await sleep(1200);
  await moveTo(B.x - 80, 600, 20); await sleep(1400);
  await moveTo(B.x - 80, 760, 16); await sleep(1000);
  await moveTo(B.x - 80, 250, 18); await sleep(400);
  mark('intro');

  // 筑墙
  await clickSel('[data-cmd="wall"]', 400);
  await cell(9, 10, 700);
  await cell(11, 10, 700);
  await cell(9, 11, 900);
  mark('walls');
  // 看路线
  await moveTo(B.x + 900, 520, 26); await sleep(2000);
  await moveTo(B.x + 520, 700, 20); await sleep(1400);
  mark('path');

  // 募兵
  await clickSel('[data-cmd="spear"]', 400);
  await cell(10, 11, 900);
  await clickSel('[data-cmd="archer"]', 400);
  await cell(11, 12, 1100);
  mark('units');

  // 拉闸
  await cell(10, 9, 1400);
  await cell(10, 9, 1400);
  mark('gate');

  // 二倍速已在跑，等兽潮
  await moveTo(B.x + 700, 420, 24); await sleep(1800);
  mark('fight1');
  await sleep(6000);
  mark('fight2');
  await sleep(6000);
  mark('fight3');
  await sleep(6000);
  mark('fight4');

  for (let i = 0; i < 90; i++) {
    const done = await page.evaluate(() => document.querySelector('.screen.active').id === 'screen-result');
    if (done) break;
    await sleep(500);
  }
  mark('result');
  await sleep(4500);

  const video = page.video();
  await context.close();
  const vpath = await video.path();
  await browser.close();
  console.log(JSON.stringify({ video: vpath, marks }, null, 1));
}
main().catch(e => { console.error(e); process.exit(1); });
