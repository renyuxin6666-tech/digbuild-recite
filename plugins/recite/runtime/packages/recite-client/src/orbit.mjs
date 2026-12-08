// Standalone drawing and interaction, copied into the user's offline HTML by the adapter.
export function drawOrbit(canvas, preset, seconds, energy = 0) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height, cx = w / 2, cy = h / 2;
  const scale = Math.min(w * .45, h * .47), t = seconds * preset.speed;
  const tau = Math.PI * 2;
  const noise = (i) => { const n = Math.sin((i + preset.seed) * 12.9898) * 43758.5453; return n - Math.floor(n); };
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, scale * 1.24);
  glow.addColorStop(0,preset.color + '25'); glow.addColorStop(.52,preset.color + '0d'); glow.addColorStop(1,'#05091000');
  ctx.fillStyle = glow; ctx.fillRect(0,0,w,h);
  ctx.globalCompositeOperation = 'lighter';
  function point(a, r, wave, tilt) {
    const x = Math.cos(a)*r, z = Math.sin(a)*r;
    const y = Math.sin(a*3 + wave) * .085 + Math.sin(a*7 - t*.65 + wave)*.024;
    const v = (z*.40 + y)*scale;
    return [cx+x*scale*Math.cos(tilt)-v*Math.sin(tilt), cy+x*scale*Math.sin(tilt)+v*Math.cos(tilt)];
  }
  for(let ring=0;ring<preset.rings;ring++) {
    const tilt = -.45 + ring*.15 + Math.sin(t*.22)*.15, r = .42 + ring*.056 + energy*.05;
    for(let band=0;band<3;band++) {
      ctx.beginPath();
      for(let j=0;j<=160;j++) {
        const a=j*tau/160;
        const [x,y]=point(a,r+band*.009,t*.28+ring*.57+band*.08,tilt);
        if(j===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }
      ctx.strokeStyle=(ring%3===0?preset.accent:preset.color)+(band===0?'b5':'40');
      ctx.lineWidth=Math.max(.75,scale/300);ctx.stroke();
    }
  }
  for(let i=0;i<preset.particles;i++) {
    const n=noise(i+19), a=tau*noise(i+900)+t*(.06+n*.2);
    const r=.18+Math.pow(noise(i+333),.58)*.87, tilt=(n-.5)*1.6;
    const [x,y]=point(a,r+energy*n*.22,i*.17+t*.3,tilt);
    const rad=(.45+Math.pow(n,5)*2.6)*scale/260;
    ctx.fillStyle=(i%7===0?preset.accent:preset.color)+(n>.85?'ef':'68');
    ctx.beginPath();ctx.arc(x,y,Math.max(.45,rad),0,tau);ctx.fill();
  }
  const core=ctx.createRadialGradient(cx,cy,0,cx,cy,scale*(.22+energy*.17));
  core.addColorStop(0,'#fff4c4');core.addColorStop(.07,preset.accent+'e8');
  core.addColorStop(.29,preset.accent+'45');core.addColorStop(1,preset.color+'00');
  ctx.fillStyle=core;ctx.fillRect(cx-scale,cy-scale,scale*2,scale*2);
  ctx.globalCompositeOperation='source-over';
}
export function mountOrbit(preset, target) {
  const canvas=document.querySelector('canvas'), button=document.querySelector('button');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let last=-100, count=0, scheduled=0;
  function paint(ms) {
    scheduled=0;
    const rect=canvas.getBoundingClientRect(), d=Math.min(devicePixelRatio||1,2);
    const w=Math.max(1,Math.round(rect.width*d)),h=Math.max(1,Math.round(rect.height*d));
    if(canvas.width!==w || canvas.height!==h){ canvas.width=w;canvas.height=h; }
    const time=ms/1000, pulse=Math.max(0,1-(time-last)/1.5);
    drawOrbit(canvas,preset,reduced.matches?1.75:time,reduced.matches?0:pulse*pulse);
    if(!reduced.matches && !document.hidden) scheduled=requestAnimationFrame(paint);
  }
  function refresh(){cancelAnimationFrame(scheduled); scheduled=requestAnimationFrame(paint);}
  new ResizeObserver(refresh).observe(canvas);
  document.addEventListener('visibilitychange',refresh);reduced.addEventListener('change',refresh);
  button.addEventListener('click',()=>{
    last=performance.now()/1000; count++;
    if(target==='web'){
      const url=URL.createObjectURL(new Blob([JSON.stringify({color:preset.color,accent:preset.accent},null,2)],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='orbit-palette.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1500);
    }
    document.querySelector('[role=status]').textContent=target==='game'?'Portal activated · '+count:'Palette exported · '+count;
    refresh();
  });refresh();
}
export function motionHTML(preset, target) {
  const isGame=target==='game';
  const title=isGame?'Orbital gate':'Orbit palette';
  const css=`*{box-sizing:border-box}body{margin:0;background:#080d14;color:#e7ece9;font:15px/1.4 system-ui,sans-serif}main{min-height:100svh;display:grid;align-content:center;justify-items:center;padding:1.4rem;overflow:hidden}canvas{display:block;width:min(100%,800px);height:min(59vh,490px)}h1{font:500 clamp(30px,5vw,70px)/1 Georgia,serif;letter-spacing:-.04em;margin:.28em 0}.tag{font:12px ui-monospace,monospace;letter-spacing:.2em;color:#9ba9a9;text-transform:uppercase}button{color:#132126;background:#c9e7db;border:0;border-radius:4px;padding:10px 18px;font-weight:620;cursor:pointer}button:focus-visible{outline:3px solid #ffa35d;outline-offset:3px}[role=status]{min-height:1.4em;font:12px ui-monospace,monospace;color:#96a5a3}.web{background:#d7dcd3;color:#192729}.web section{width:min(460px,100%);padding:24px;background:#f5f4e9;border:1px solid #aeb8ac;border-radius:12px;box-shadow:0 15px 55px #283e3520}.web canvas{border-radius:5px;background:#111c21;width:100%;height:min(36vh,230px)}.web h1{font-size:34px}.web button{background:#273b34;color:#fff}.swatches{display:flex;gap:2px;margin:12px 0}.swatches i{width:50%;height:14px}.web .tag,.web [role=status]{color:#4d615b}`;
  const safe=JSON.stringify(preset); // Only schema-validated bounded numbers and hex colours reach this adapter.
  const body=isGame?`<small class="tag">Level 01 · Relay</small><canvas aria-label="Animated orbital gate"></canvas><h1>Orbital gate</h1><button>Activate portal</button><p aria-live="polite" role="status"></p>`:`<section><small class="tag">Design library</small><h1>Orbit palette</h1><canvas aria-label="Motion preview of the colour palette"></canvas><div class="swatches"><i style="background:${preset.color}"></i><i style="background:${preset.accent}"></i></div><button>Export palette</button><p aria-live="polite" role="status"></p></section>`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${css}</style><main class="${target}">${body}</main><script>${drawOrbit.toString()}\n${mountOrbit.toString()}\nmountOrbit(${safe},"${target}");</script></html>\n`;
}
