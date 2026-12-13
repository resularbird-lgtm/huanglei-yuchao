const path=require('path'),fs=require('fs');
const {chromium}=require('/Users/xiyiteng/.npm-global/lib/node_modules/playwright');
const OUT='/tmp/hlyc_shots'; fs.mkdirSync(OUT,{recursive:true});
const url='file://'+path.resolve(__dirname,'..','index.html');
(async()=>{
const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1600,height:900},deviceScaleFactor:1});
const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto(url); await p.waitForTimeout(1000);
await p.click('#btn-start'); await p.waitForTimeout(600);
await p.screenshot({path:OUT+'/80-camp.png'});
await p.click('[data-pick="xuanji"]'); await p.waitForTimeout(1100);
const box = await p.evaluate(()=>{const r=document.getElementById('field').getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}});
const cell=async(cx,cy)=>{await p.mouse.click(box.x+(cx*50+25)*box.w/1600, box.y+(cy*50+25)*box.h/900);await p.waitForTimeout(150);};
// 教学
await p.evaluate(()=>H.UI.show('title')); await p.waitForTimeout(200);
await p.click('#btn-tutorial'); await p.waitForTimeout(1100);
await p.screenshot({path:OUT+'/81-tutorial.png'});
await p.click('[data-cmd="wall"]'); await cell(8,5); await cell(9,5); await cell(8,6);
await p.click('[data-cmd="spear"]'); await cell(10,11);
await p.click('[data-cmd="archer"]'); await cell(11,12);
await p.mouse.click(box.x+(10*50+25)*box.w/1600, box.y+(9*50+25)*box.h/900); await p.waitForTimeout(200);
await p.mouse.click(box.x+(10*50+25)*box.w/1600, box.y+(9*50+25)*box.h/900); await p.waitForTimeout(200);
const r=await p.evaluate(()=>{ const G=H.Game; G.selectedCmd=null; G.waveTimer=0.2;
  let overAt=null; for(let i=0;i<12000;i++){ G.update(1/60); if(G.over){overAt=i/60;break;} }
  return {t:overAt, wave:G.waveIndex, kills:G.stats.kills, stele:Math.round(G.stele.hp), score:Math.round(G.score), steps:G.tut.steps.map(s=>s.count+'/'+s.need)}; });
console.log('TUT', JSON.stringify(r));
await p.waitForTimeout(1500);
await p.screenshot({path:OUT+'/82-result.png'});
console.log('SCREEN', await p.evaluate(()=>document.querySelector('.screen.active').id));
console.log('ERR',JSON.stringify(errs));
await b.close();
})();
