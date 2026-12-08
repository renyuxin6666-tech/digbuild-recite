const frame=document.querySelector('#scene'), hint=document.querySelector('#action-hint');
const en=document.documentElement.lang==='en';
for(const button of document.querySelectorAll('[data-use]')) button.addEventListener('click',()=>{
  const game=button.dataset.use==='game';
  if(button.getAttribute('aria-pressed')==='true')return;
  for(const other of document.querySelectorAll('[data-use]')) other.setAttribute('aria-pressed',String(other===button));
  frame.src=game?'game.html':'web.html';
  hint.textContent=game?(en?'Press Activate portal in the preview.':'点 Activate portal 激活传送门。'):(en?'Press Export palette to download the two colours.':'点 Export palette 下载这组配色。');
});
