const $ = (selector) => document.querySelector(selector);
const state = {
  cash: 18, stock: 2, heat: 12, reputation: 1, actions: 2, round: 1,
  position: 'holler', selected: null, stills: new Set(['holler']), stillLevel: 1,
  patrol: 'crossroads', gameOver: false, minutes: 12 * 60 + 1
};
const locations = {
  holler: { name: 'Your Hollow', price: 0, x: 235, y: 301 },
  crossroads: { name: 'The Crossroads', price: 7, x: 355, y: 245 },
  church: { name: 'Mt. Olive Church', price: 10, x: 270, y: 175 },
  'dry-creek': { name: 'Dry Creek', price: 6, x: 91, y: 347 },
  mill: { name: 'Old Grist Mill', price: 8, x: 355, y: 117 },
  town: { name: 'Blackwater', price: 12, x: 714, y: 102 },
  'mill-market': { name: 'North Fork', price: 9, x: 466, y: 58 }
};
const edges = [
  ['holler','crossroads',1,'holler-to-crossroads'], ['holler','church',1,'holler-to-church'],
  ['holler','dry-creek',1,'holler-to-dry-creek'], ['holler','mill',1,'holler-to-mill'],
  ['mill','mill-market',1,'holler-to-mill'], ['crossroads','town',2,'crossroads-to-town'],
  ['crossroads','mill',1,'holler-to-mill']
];
let toastTimer;
function notify(message) {
  const el = $('#toast'); el.textContent = message; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}
function addFeed(message, tone = 'gold') {
  const feed = $('#feed');
  const time = `${String(Math.floor(state.minutes / 60) % 24).padStart(2,'0')}:${String(state.minutes % 60).padStart(2,'0')}`;
  const mark = tone === 'red' ? '✦' : tone === 'blue' ? '✝' : '✳';
  const item = document.createElement('div'); item.className = 'feed-item';
  item.innerHTML = `<span class="feed-time">${time}</span><span class="feed-mark ${tone}-mark">${mark}</span><span>${message}</span>`;
  feed.prepend(item);
  while (feed.children.length > 5) feed.lastElementChild.remove();
}
function fmtCash(){ $('#cash').textContent = state.cash; }
function sync() {
  fmtCash(); $('#stock').textContent = state.stock; $('#heat').textContent = state.heat;
  $('#rep').textContent = String(state.reputation).padStart(2,'0'); $('#actions').textContent = state.actions;
  $('#round-label').textContent = `RUN ${String(state.round).padStart(2,'0')} OF 08`;
  $('#round-pill').innerHTML = `${String(state.round).padStart(2,'0')} <i>/ 08</i>`;
  $('#heat-meter-fill').style.width = `${Math.min(100, state.heat)}%`;
  $('#heat-meter-fill').style.background = state.heat >= 70 ? '#d24e3d' : state.heat >= 40 ? '#d68c54' : '#bf765c';
  $('.action-pips').querySelectorAll('.pip').forEach((pip, i) => pip.classList.toggle('ready', i < state.actions));
  $('#action-note').textContent = state.actions === 2 ? 'Both hands free' : state.actions === 1 ? 'One move left' : 'No moves left';
  $('#delivery-copy').textContent = state.selected ? `Run to ${locations[state.selected].name}` : 'Plot a route on the map';
  const site = state.stills.has(state.position);
  const upgrade = $('[data-action="upgrade"]');
  upgrade.querySelector('.move-copy b').textContent = site ? 'Improve your rig' : 'Plant a new still';
  upgrade.querySelector('.move-copy small').textContent = site ? `Upgrade still · costs $${state.stillLevel === 1 ? 12 : 20}` : 'Claim this spot · costs $14';
  $('[data-action="brew"]').querySelector('.move-copy small').textContent = `Brew 2 jugs · costs $4${site ? '' : ' · find a still'} `;
  for (const button of document.querySelectorAll('.move-card')) {
    const action = button.dataset.action;
    let disabled = state.actions < 1 || state.gameOver;
    if (action === 'brew') disabled ||= !site || state.stock >= (state.stillLevel >= 2 ? 6 : 4) || state.cash < 4;
    if (action === 'upgrade') disabled ||= site ? (state.cash < (state.stillLevel === 1 ? 12 : 20) || state.stillLevel >= 3) : state.cash < 14 || state.stills.has(state.position);
    if (action === 'bribe') disabled ||= state.cash < 6;
    if (action === 'run') disabled ||= !state.selected || state.stock < 1;
    button.disabled = disabled;
  }
  $('#end-turn').disabled = state.gameOver;
  $('#patrol').setAttribute('transform', `translate(${locations[state.patrol].x} ${locations[state.patrol].y})`);
  for (const pin of document.querySelectorAll('.map-pin')) {
    const id = pin.dataset.location;
    pin.classList.toggle('selected-pin', state.selected === id);
    pin.classList.toggle('owned-still', state.stills.has(id));
  }
  placeWagon();
  if (state.selected && state.selected !== state.position) {
    const path = findPath(state.position, state.selected);
    document.querySelectorAll('.route-hit').forEach((route) => route.classList.toggle('selected-route', !!path && path.edges.some(e => e[3] === route.dataset.route)));
  } else document.querySelectorAll('.route-hit').forEach((route) => route.classList.remove('selected-route'));
}
function placeWagon() {
  let wagon = document.querySelector('.wagon-marker');
  if (!wagon) {
    wagon = document.createElementNS('http://www.w3.org/2000/svg','g'); wagon.setAttribute('class','wagon-marker');
    wagon.innerHTML = '<circle r="10"/><text text-anchor="middle" y="4">⌁</text>';
    $('#county-map').append(wagon);
  }
  const loc = locations[state.position]; wagon.setAttribute('transform',`translate(${loc.x} ${loc.y - 22})`);
}
function findPath(from, to) {
  const distances = {[from]: 0}, previous = {}, pending = new Set(Object.keys(locations));
  while (pending.size) {
    let current = null;
    for (const id of pending) if (current === null || (distances[id] ?? Infinity) < (distances[current] ?? Infinity)) current = id;
    if (current === null || distances[current] === undefined || current === to) break;
    pending.delete(current);
    for (const edge of edges) {
      if (edge[0] !== current && edge[1] !== current) continue;
      const next = edge[0] === current ? edge[1] : edge[0];
      const score = distances[current] + edge[2];
      if (score < (distances[next] ?? Infinity)) { distances[next] = score; previous[next] = { from: current, edge }; }
    }
  }
  if (from !== to && !previous[to]) return null;
  const used = []; let cursor = to;
  while (cursor !== from) { const step = previous[cursor]; if (!step) return null; used.unshift(step.edge); cursor = step.from; }
  return { distance: distances[to] || 0, edges: used };
}
function selectLocation(id) {
  if (id === state.position) { notify('You are already here. Pick another stop.'); return; }
  if (id === 'mill-market' && !findPath(state.position,id)) { notify('That road is cut off from here.'); return; }
  const path = findPath(state.position,id);
  if (!path) { notify('No safe road connects those stops.'); return; }
  state.selected = id;
  const place = locations[id], distance = path.distance;
  $('#route-name').textContent = `To ${place.name}`;
  $('#route-detail').textContent = `${distance === 1 ? 'Short' : distance === 2 ? 'Winding' : 'Long'} run · $${place.price} a jug · +${distance * 9}° heat`;
  $('#route-card').classList.add('visible'); $('#map-message').textContent = `${distance} leg${distance === 1 ? '' : 's'} plotted · ${place.name}`;
  sync();
}
function spendAction(){ state.actions--; state.minutes += 7; }
function checkWin(){ if (state.cash >= 75 && state.reputation >= 5) finish(true); }
function finish(win) {
  state.gameOver = true;
  $('#end-kicker').textContent = win ? 'THE COUNTY REMEMBERS' : 'THE LAW CAUGHT UP';
  $('#end-title').textContent = win ? 'You made a name.' : state.round > 8 ? 'Out of nights.' : 'Run is over.';
  $('#end-message').textContent = win ? `The county's yours: $${state.cash} in your pocket and ${state.reputation} runs to your name. Not bad for a kid from the holler.` : `You finished with $${state.cash}, ${state.reputation} reputation, and ${state.heat}° heat. The county will tell this story either way.`;
  $('#end-overlay').hidden = false;
}
function choosePatrol(){
  const candidates = ['crossroads','church','town','mill','dry-creek'];
  state.patrol = candidates[Math.floor(Math.random()*candidates.length)];
  const nearby = state.patrol === state.position || (findPath(state.position,state.patrol)?.distance === 1);
  if (nearby) { state.heat = Math.min(100,state.heat + 8); addFeed(`<b>Deputy Harlan</b> doubled back near ${locations[state.patrol].name}.`, 'red'); }
  else addFeed(`<b>Deputy Harlan</b> was seen near ${locations[state.patrol].name}.`, 'red');
  if (Math.random() < .33) {
    state.cash += 2; addFeed('<b>Old Man Rook</b> paid his tab. +$2 to you.', 'gold');
  }
  if (Math.random() < .24) addFeed('<b>Sister Mercy</b> sent word: the church road is quiet tonight.', 'blue');
}
function runDelivery(){
  if (!state.selected || !state.stock || state.actions < 1) return;
  const destination = state.selected, place = locations[destination], path = findPath(state.position,destination);
  if (!path) return;
  const distance = path.distance, patrolNearby = state.patrol === destination || state.patrol === state.position;
  const baseRisk = Math.min(.78, .13 + distance * .095 + state.heat * .003 + (patrolNearby ? .23 : 0) - (state.stillLevel >= 2 ? .05 : 0));
  const exposed = Math.random() < baseRisk;
  spendAction();
  if (exposed) {
    const seized = Math.min(state.stock, Math.max(1, Math.ceil(state.stock * (Math.random() < .5 ? .5 : 1))));
    state.stock -= seized; state.cash = Math.max(0, state.cash - Math.min(state.cash, 5 + distance * 2));
    state.heat = Math.min(100,state.heat + 18 + distance * 5); state.position = destination;
    addFeed(`<b>The law caught your trail.</b> ${seized} jug${seized===1?'':'s'} seized, paid $${Math.min(5 + distance * 2, state.cash + 5 + distance * 2)} in fines.`, 'red');
    notify('A deputy found your trail.');
  } else {
    const sold = state.stock, earnings = sold * place.price + (state.stillLevel >= 2 ? sold * 1 : 0);
    state.stock = 0; state.cash += earnings; state.reputation += 1; state.position = destination;
    state.heat = Math.min(100,state.heat + 5 + distance * 7);
    addFeed(`<b>Clean delivery to ${place.name}.</b> ${sold} jugs sold for $${earnings}.`, 'gold');
    notify(`Clean run! ${sold} jugs sold for $${earnings}.`);
  }
  state.selected = null; $('#route-card').classList.remove('visible'); $('#map-message').textContent = 'Pick a route, or build up your still.';
  sync(); checkWin();
}
function doAction(type){
  if (state.gameOver || state.actions < 1) return;
  if (type === 'brew') {
    if (!state.stills.has(state.position) || state.cash < 4 || state.stock >= (state.stillLevel >= 2 ? 6 : 4)) return;
    const cap = state.stillLevel >= 2 ? 6 : 4; state.cash -= 4; state.stock = Math.min(cap,state.stock+2); spendAction();
    addFeed(`<b>Still's singing.</b> Two jugs in the wagon.`, 'gold'); notify('Two jugs are ready for the road.');
  } else if (type === 'upgrade') {
    if (state.stills.has(state.position)) {
      if (state.stillLevel >= 3) return;
      const cost = state.stillLevel === 1 ? 12 : 20; if (state.cash < cost) return;
      state.cash -= cost; state.stillLevel++; spendAction();
      addFeed(`<b>You improved the rig.</b> Bigger batches, steadier roads.`, 'gold'); notify('Still upgraded: extra capacity and a safer run.');
    } else {
      if (state.cash < 14) return;
      state.cash -= 14; state.stills.add(state.position); spendAction();
      addFeed(`<b>A new still is up at ${locations[state.position].name}.</b>`, 'gold'); notify('New still built. You can brew here now.');
    }
  } else if (type === 'bribe') {
    if (state.cash < 6) return;
    state.cash -= 6; spendAction();
    const successChance = Math.max(.2, .68 - state.heat * .004);
    if (Math.random() < successChance) {
      state.heat = Math.max(0,state.heat - 25); addFeed('<b>Envelope accepted.</b> Harlan looks the other way. −25° heat.', 'gold'); notify('The deputy took the money. For now.');
    } else {
      state.heat = Math.min(100,state.heat + 22); addFeed('<b>Bad move.</b> Harlan took the cash and doubled the patrol.', 'red'); notify('Bribe backfired. Heat is up.');
    }
  } else if (type === 'run') runDelivery();
  sync(); checkWin();
}
function endTurn(){
  if (state.gameOver) return;
  state.minutes += 49;
  const cooled = Math.min(15, 5 + (state.stills.has(state.position) ? 5 : 0));
  state.heat = Math.max(0,state.heat - cooled); state.round++;
  if (state.round > 8) {
    sync();
    if (state.cash >= 75 && state.reputation >= 5) finish(true); else finish(false);
    return;
  }
  state.actions = 2; choosePatrol();
  addFeed(`<b>Night ${String(state.round).padStart(2,'0')} begins.</b> The county's waking up.`, 'blue');
  $('#map-message').textContent = `Night ${String(state.round).padStart(2,'0')} · ${cooled}° heat burned off`;
  sync();
  if (state.heat >= 100) finish(false);
}
document.querySelectorAll('.move-card').forEach(button => button.addEventListener('click', () => doAction(button.dataset.action)));
document.querySelectorAll('.map-pin').forEach(pin => pin.addEventListener('click', () => selectLocation(pin.dataset.location)));
document.querySelectorAll('.route-hit').forEach(route => route.addEventListener('click', () => {
  const target = route.dataset.route.split('-to-')[1];
  const id = target === 'dry-creek' ? 'dry-creek' : target;
  if (id && locations[id]) selectLocation(id);
}));
$('#select-route').addEventListener('click', runDelivery);
$('#end-turn').addEventListener('click', endTurn);
$('#rules-button').addEventListener('click', () => $('#rules-dialog').showModal());
$('.dialog-close').addEventListener('click', () => $('#rules-dialog').close());
$('#dialog-play').addEventListener('click', () => $('#rules-dialog').close());
$('#rules-dialog').addEventListener('click', e => { if(e.target === $('#rules-dialog')) $('#rules-dialog').close(); });
$('#play-again').addEventListener('click', () => location.reload());
document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#route-card').classList.remove('visible'); });
sync();
