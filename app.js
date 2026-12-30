const $ = (s) => document.querySelector(s);

const canvas = $('#game');
const ctx = canvas.getContext('2d');
const W = 900, H = 620;

const state = {
  cash:18, corn:5, yeast:2, copper:3, stock:2, heat:12, reputation:1,
  day:1, minutes:361, gameOver:false, stillLevel:1
};

const player = { x:188, y:430, r:12, speed:150, facing:'down', step:0 };
const keys = {};
const obstacles = [
  {x:95,y:205,w:115,h:75,label:'house'}, {x:680,y:145,w:150,h:90,label:'store'},
  {x:590,y:430,w:145,h:95,label:'church'}, {x:365,y:265,w:95,h:70,label:'barn'},
  {x:45,y:425,w:65,h:75,label:'shed'}
];

const sites = [
  {id:'still', name:'The Hollow Still', x:260, y:465, r:32, kind:'still'},
  {id:'farm', name:'Corn Patch', x:315, y:350, r:28, kind:'farm'},
  {id:'shop', name:"Darlene Sue's Store", x:655, y:270, r:35, kind:'shop'},
  {id:'scrap', name:'Dry Creek Scrap', x:125, y:540, r:30, kind:'scrap'},
  {id:'church', name:'Mt. Olive Church', x:560, y:490, r:32, kind:'church'},
  {id:'customer', name:'Customer Porch', x:760, y:355, r:30, kind:'customer'}
];

const npcs = [
  {id:'sheriff',name:'Sheriff Barlow',x:470,y:365,r:12,color:'#d89870',route:[[470,365],[520,290],[690,310],[520,290]],point:0,speed:26,face:'right'},
  {id:'deputy',name:'Deputy Cletus',x:400,y:530,r:12,color:'#c7a36d',route:[[400,530],[290,530],[220,450],[290,530]],point:0,speed:35,face:'right'},
  {id:'preacher',name:'Rev. Rattlesnake',x:635,y:465,r:11,color:'#bdb38b',route:[[635,465],[685,465],[635,465]],point:0,speed:12,face:'left'},
  {id:'oldman',name:'Old Man Skeeter',x:390,y:290,r:11,color:'#9da97f',route:[[390,290],[420,300],[390,290]],point:0,speed:8,face:'down'},
  {id:'kid',name:'Little Deke',x:735,y:280,r:10,color:'#a7c77f',route:[[735,280],[800,330],[735,280]],point:0,speed:21,face:'left'},
  {id:'mechanic',name:'Wrench Perkins',x:140,y:505,r:11,color:'#c68c66',route:[[140,505],[170,470],[140,505]],point:0,speed:9,face:'right'},
  {id:'clerk',name:'Darlene Sue',x:655,y:250,r:11,color:'#d0a3a0',route:[[655,250],[690,250],[655,250]],point:0,speed:7,face:'down'},
  {id:'customer',name:'Bessie Lou',x:785,y:340,r:11,color:'#b9a9c0',route:[[785,340],[820,365],[785,340]],point:0,speed:10,face:'left'}
];

let nearby = null, last = performance.now(), toastTimer, bannerTimer;

function resize(){
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width*dpr); canvas.height = Math.round(rect.height*dpr);
  ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
}

function notify(msg, eventMsg=msg){
  const t=$('#toast'); t.textContent=msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.remove('show'),2200);
  $('#event-message').textContent=eventMsg;
}
function banner(msg){
  const el=$('#world-banner'); el.textContent=msg; el.classList.remove('fade');
  clearTimeout(bannerTimer); bannerTimer=setTimeout(()=>el.classList.add('fade'),3500);
}

function sync(){
  $('#cash').textContent=state.cash; $('#corn').textContent=state.corn; $('#yeast').textContent=state.yeast;
  $('#copper').textContent=state.copper; $('#stock').textContent=state.stock; $('#heat').textContent=state.heat;
  $('#rep').textContent=String(state.reputation).padStart(2,'0');
  $('#heat-meter-fill').style.width=`${Math.min(100,state.heat)}%`;
  $('#heat-meter-fill').style.background=state.heat>=70?'#d24e3d':state.heat>=40?'#d68c54':'#bf765c';
  $('#round-label').textContent=`DAY ${String(state.day).padStart(2,'0')} · ${Math.floor(state.minutes/60)%24}:${String(state.minutes%60).padStart(2,'0')}`;
  $('#round-pill').innerHTML=`${String(state.day).padStart(2,'0')} <i>/ 08</i>`;
  $('#clock-label').textContent=`${state.minutes<720?'0':''}${Math.floor(state.minutes/60)%12||12}:${String(state.minutes%60).padStart(2,'0')} ${state.minutes<720?'AM':'PM'}`;
  $('#time-detail').textContent=state.heat>=70?'A patrol is getting nosy.':state.heat>=40?'Someone heard a still cough.':"A deputy is somewhere on the county roads.";
  $('#goal-progress').style.width=`${Math.min(100,(state.cash/125*.7+state.reputation/8*.3)*100)}%`;
  if(state.heat>=100&&!state.gameOver)finish(false,'The sheriff ran Popcorn out of the county.');
  if(state.cash>=125&&state.reputation>=8&&!state.gameOver)finish(true,'Eight days, a fine still, and enough shine to make the county famous.');
}

function finish(win,msg){
  state.gameOver=true;
  $('#end-kicker').textContent=win?'THE COUNTY REMEMBERS':'THE HARVEST IS OVER';
  $('#end-title').textContent=win?'Popcorn made a name.':'Out of luck.';
  $('#end-message').textContent=win?msg:`Popcorn finished with $${state.cash}, ${state.reputation} reputation, and ${state.heat}° heat. ${msg}`;
  $('#end-overlay').hidden=false;
}

function dist(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
function rectCollides(x,y,r){
  if(x-r<12||x+r>W-12||y-r<12||y+r>H-12)return true;
  return obstacles.some(o=>x+r>o.x&&x-r<o.x+o.w&&y+r>o.y&&y-r<o.y+o.h);
}

function moveNPC(n,dt){
  const target=n.route[n.point];
  let dx=target[0]-n.x,dy=target[1]-n.y,d=Math.hypot(dx,dy);
  if(d<3){n.point=(n.point+1)%n.route.length;return}
  dx/=d;dy/=d;n.x+=dx*n.speed*dt;n.y+=dy*n.speed*dt;
  if(Math.abs(dx)>Math.abs(dy))n.face=dx>0?'right':'left';else n.face=dy>0?'down':'up';
}

function talkNpc(n){
  const lines={
    sheriff:'“I didn’t hear a still. I heard a still, followed by a man running.”',
    deputy:'“My stomach is growling and my badge is itchy. Don’t make either worse.”',
    preacher:'“A sin is a sin, but a jug is a medical tithe. I do have tabs.”',
    oldman:'“Copper from a creek? That’s where riverbed gets its character.”',
    kid:'“I got marbles. Real marbles. One of ’em is just a round knot.”',
    mechanic:'“Bring me copper and I’ll make a still hotter than gossip.”',
    clerk:'“Yeast is $3. No, you cannot pay me in moonlight.”',
    customer:'“A good jug tastes like summer and a bad decision.”'
  };
  notify(lines[n.id]);
  if(n.id==='oldman')state.reputation=Math.min(8,state.reputation+(n.id&&state.reputation<8?0.5:0));
}

function interact(){
  if(state.gameOver)return;
  if(nearby?.type==='npc'){talkNpc(nearby.entity);sync();return}
  if(nearby?.type==='site'){
    const s=nearby.entity;
    if(s.kind==='farm'){
      state.corn+=4; state.minutes+=15;
      notify('+4 corn from the patch.','Popcorn harvested four ears.');
    }else if(s.kind==='shop'){
      if(state.cash>=3){state.cash-=3;state.yeast++;state.minutes+=10;notify('Bought 1 yeast for $3.','Darlene Sue rang up a packet of yeast.');}
      else notify('Darlene wants $3, not good intentions.');
    }else if(s.kind==='scrap'){
      const chance=Math.max(.25,.72-state.heat*.004);
      if(Math.random()<chance){const got=3+Math.floor(Math.random()*3);state.copper+=got;state.heat=Math.min(100,state.heat+7);state.minutes+=12;notify(`Pinched ${got} copper scrap.`,`The creekbed gave up ${got} copper pieces.`);}
      else{state.heat=Math.min(100,state.heat+18);notify('The deputy heard the clanking!','Deputy Cletus is onto the scrap run.');}
    }else if(s.kind==='still'){
      if(state.corn>=4&&state.yeast>=1&&state.stock+state.stillLevel*2<=12){state.corn-=4;state.yeast--;const out=state.stillLevel*2;state.stock+=out;state.minutes+=20;state.heat=Math.min(100,state.heat+4);notify(`${out} jugs are ready.`,'The still sang, then hiccuped.');}
      else notify('At the still: need 4 corn, 1 yeast, and a little jug room.','The still is stubbornly empty.');
    }else if(s.kind==='customer'){
      if(state.stock>0){const sale=state.stock*15;state.stock=0;state.cash+=sale;state.reputation=Math.min(8,state.reputation+1);state.heat=Math.min(100,state.heat+3);state.minutes+=15;notify(`Sold the whole wagon for $${sale}.`,`The customers passed jugs around like family news.`);}
      else notify('No jugs, no sale. Bessie Lou has standards.');
    }else if(s.kind==='church'){
      state.reputation=Math.min(8,state.reputation+1);state.heat=Math.max(0,state.heat-8);state.minutes+=10;notify('Rattlesnake blessed the run. +1 reputation, -8 heat.','The Reverend took a prayer and left the door open.');
    }
    sync();
  }
}

function buildStill(){
  if(state.gameOver)return;
  if(state.copper>=5&&state.cash>=10&&state.stillLevel<3){state.copper-=5;state.cash-=10;state.stillLevel++;notify(`Still upgraded to level ${state.stillLevel}.`,`Popcorn tightened another copper bend into the still.`);sync();}
  else notify(state.stillLevel>=3?'This still is already legendary.':'Building a still needs 5 copper and $10.');
}

function update(dt){
  if(state.gameOver)return;
  let dx=(keys.ArrowRight||keys.d?1:0)-(keys.ArrowLeft||keys.a?1:0);
  let dy=(keys.ArrowDown||keys.s?1:0)-(keys.ArrowUp||keys.w?1:0);
  if(dx||dy){const l=Math.hypot(dx,dy);dx/=l;dy/=l;const nx=player.x+dx*player.speed*dt,ny=player.y+dy*player.speed*dt;if(!rectCollides(nx,player.y,player.r))player.x=nx;if(!rectCollides(player.x,ny,player.r))player.y=ny;player.step+=dt*10;if(Math.abs(dx)>Math.abs(dy))player.facing=dx>0?'right':'left';else player.facing=dy>0?'down':'up';state.minutes+=dt*.8}
  npcs.forEach(n=>moveNPC(n,dt));

  nearby=null;let closest=70;
  for(const n of npcs){const d=dist(player,n);if(d<closest){closest=d;nearby={type:'npc',entity:n}}}
  for(const s of sites){const d=dist(player,s);if(d<s.r+20&&d<closest){closest=d;nearby={type:'site',entity:s}}}
  const prompt=$('#interact-prompt');
  if(nearby){prompt.hidden=false;$('#prompt-copy').textContent=nearby.type==='npc'?`Talk to ${nearby.entity.name}`:nearby.entity.name;}else prompt.hidden=true;

  const area=player.y<250?'North Fork':player.x<260?'Popcorn’s Hollow':player.x>650?'Blackwater':'The Crossroads';
  $('#location-label').textContent=area.toUpperCase();
  if(npcs.some(n=>(n.id==='sheriff'||n.id==='deputy')&&dist(player,n)<38)){state.heat=Math.min(100,state.heat+dt*3)}
  sync();
}

function drawTerrain(){
  ctx.fillStyle='#667b4f';ctx.fillRect(0,0,W,H);
  ctx.globalAlpha=.12;ctx.fillStyle='#3f6037';for(let y=20;y<H;y+=35){for(let x=(y%70);x<W;x+=58){ctx.beginPath();ctx.arc(x,y,12,0,7);ctx.fill()}}ctx.globalAlpha=1;
  ctx.fillStyle='#9d9270';ctx.beginPath();ctx.moveTo(0,180);ctx.lineTo(W,320);ctx.lineTo(W,370);ctx.lineTo(0,230);ctx.closePath();ctx.fill();
  ctx.strokeStyle='#c7b98e';ctx.lineWidth=18;ctx.setLineDash([2,10]);ctx.beginPath();ctx.moveTo(-20,205);ctx.lineTo(W+20,345);ctx.stroke();ctx.setLineDash([]);
  ctx.fillStyle='#7da09a';ctx.beginPath();ctx.moveTo(0,560);ctx.bezierCurveTo(170,510,230,600,380,540);ctx.bezierCurveTo(560,470,650,590,900,520);ctx.lineTo(900,H);ctx.lineTo(0,H);ctx.closePath();ctx.fill();
  ctx.strokeStyle='#8daea8';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,582);ctx.bezierCurveTo(170,532,230,620,380,562);ctx.stroke();
}
function drawBuilding(o,color){ctx.fillStyle='#4d3528';ctx.fillRect(o.x,o.y,o.w,o.h);ctx.fillStyle='#7c5b3d';ctx.fillRect(o.x+5,o.y+5,o.w-10,o.h-10);ctx.fillStyle='#3b2d24';ctx.fillRect(o.x+o.w*.43,o.y+o.h*.62,22,o.h*.38);ctx.fillStyle=color||'#9d7d55';ctx.beginPath();ctx.moveTo(o.x-7,o.y+8);ctx.lineTo(o.x+o.w/2,o.y-24);ctx.lineTo(o.x+o.w+7,o.y+8);ctx.closePath();ctx.fill()}
function drawWorld(){
  drawTerrain();
  obstacles.forEach(o=>drawBuilding(o,o.label==='store'?'#8e6a48':o.label==='church'?'#8a7558':'#6f5138'));
  ctx.fillStyle='#b0a46e';for(let i=0;i<7;i++){ctx.beginPath();ctx.arc(300+i*22,345+(i%2)*8,8,0,7);ctx.fill();ctx.strokeStyle='#6f7741';ctx.stroke()}
  ctx.fillStyle='#3f4034';ctx.fillRect(245,458,40,34);ctx.fillStyle='#a79b63';ctx.beginPath();ctx.arc(265,448,17,0,7);ctx.fill();
  ctx.fillStyle='#a7b4a0';ctx.beginPath();ctx.arc(265,448,8,0,7);ctx.fill();
  ctx.fillStyle='#4d3c2d';ctx.fillRect(258,444,14,4);
  ctx.fillStyle='#d9bd7a';ctx.beginPath();ctx.arc(760,355,18,0,7);ctx.fill();ctx.fillStyle='#66704a';ctx.fillRect(745,360,30,18);

  for(const s of sites){if(s.kind==='scrap')for(let i=0;i<5;i++){ctx.fillStyle=i%2?'#777268':'#9a8a63';ctx.beginPath();ctx.arc(s.x-18+i*9,s.y+(i%2)*8,5,0,7);ctx.fill()} }

  npcs.forEach(n=>{
    ctx.fillStyle='#22251f';ctx.beginPath();ctx.arc(n.x,n.y+10,8,0,7);ctx.fill();
    ctx.fillStyle=n.color;ctx.beginPath();ctx.arc(n.x,n.y,10,0,7);ctx.fill();
    ctx.fillStyle='#2f3428';ctx.fillRect(n.x-7,n.y+7,14,12);
    ctx.fillStyle='#d7c29c';ctx.beginPath();ctx.arc(n.x,n.y-3,5,0,7);ctx.fill();
  });

  ctx.fillStyle='#211d18';ctx.beginPath();ctx.ellipse(player.x,player.y+12,11,5,0,0,7);ctx.fill();
  ctx.fillStyle='#d9ae69';ctx.beginPath();ctx.arc(player.x,player.y-4,9,0,7);ctx.fill();
  ctx.fillStyle='#69809a';ctx.fillRect(player.x-8,player.y+4,16,13);
  ctx.fillStyle='#8a5a3d';ctx.fillRect(player.x-9,player.y+15,6,7);ctx.fillRect(player.x+3,player.y+15,6,7);
  ctx.fillStyle='#c9a45d';ctx.beginPath();ctx.ellipse(player.x,player.y-11,11,4,0,0,7);ctx.fill();ctx.fillStyle='#50402b';ctx.fillRect(player.x-5,player.y-13,10,3);
}

function loop(now){const dt=Math.min(.033,(now-last)/1000);last=now;update(dt);ctx.save();ctx.clearRect(0,0,W,H);drawWorld();ctx.restore();requestAnimationFrame(loop)}

function endDay(){
  if(state.gameOver)return;
  if(state.day>=8){finish(state.cash>=125&&state.reputation>=8,`The county closes the book on day eight.`);return}
  state.day++;state.minutes=361;const cooled=Math.min(15,7+(state.stillLevel?3:0));state.heat=Math.max(0,state.heat-cooled);
  player.x=188;player.y=430;
  banner(`Day ${state.day} begins. The night cooled ${cooled}° of heat.`);notify(`Day ${state.day} dawns.`,`Popcorn slept off ${cooled}° of trouble.`);sync();
}

window.addEventListener('resize',resize);
document.addEventListener('keydown',e=>{const k=e.key.length===1?e.key.toLowerCase():e.key;if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','e','b'].includes(k)){e.preventDefault()}keys[k]=true;if(k==='e')interact();if(k==='b')buildStill();});
document.addEventListener('keyup',e=>{const k=e.key.length===1?e.key.toLowerCase():e.key;keys[k]=false});

document.querySelectorAll('[data-move]').forEach(b=>{const map={up:['ArrowUp','w'],down:['ArrowDown','s'],left:['ArrowLeft','a'],right:['ArrowRight','d']};b.addEventListener('pointerdown',e=>{e.preventDefault();map[b.dataset.move].forEach(k=>keys[k]=true)});b.addEventListener('pointerup',()=>map[b.dataset.move].forEach(k=>keys[k]=false));b.addEventListener('pointercancel',()=>map[b.dataset.move].forEach(k=>keys[k]=false));});
$('#touch-interact').addEventListener('pointerdown',e=>{e.preventDefault();interact()});
$('#sleep-button').addEventListener('click',endDay);
$('#rules-button').addEventListener('click',()=>$('#rules-dialog').showModal());
$('.dialog-close').addEventListener('click',()=>$('#rules-dialog').close());
$('#dialog-play').addEventListener('click',()=>$('#rules-dialog').close());
$('#rules-dialog').addEventListener('click',e=>{if(e.target===$('#rules-dialog'))$('#rules-dialog').close()});
$('#play-again').addEventListener('click',()=>location.reload());

resize();sync();banner("Find your feet, Popcorn. The still's behind the house.");requestAnimationFrame(loop);
