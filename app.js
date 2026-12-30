const $ = (selector) => document.querySelector(selector);
const state = {
  cash: 18, corn: 5, yeast: 2, copper: 3, stock: 2, heat: 12, reputation: 1,
  energy: 12, day: 1, position: 'holler', selected: null,
  stills: { holler: 1 }, patrol: 'crossroads', gameOver: false, minutes: 6 * 60 + 1
};
const locations = {
  holler: { name: "Popcorn's Hollow", price: 0, x: 235, y: 301 },
  crossroads: { name: 'The Crossroads', price: 7, x: 355, y: 245 },
  church: { name: 'Mt. Olive Church', price: 10, x: 270, y: 175 },
  'dry-creek': { name: 'Dry Creek', price: 6, x: 91, y: 347 },
  mill: { name: 'Old Grist Mill', price: 8, x: 355, y: 117 },
  town: { name: 'Blackwater', price: 12, x: 714, y: 102 },
  'mill-market': { name: 'North Fork', price: 9, x: 466, y: 58 }
};
const edges = [
  ['holler', 'crossroads', 1, 'holler-to-crossroads'], ['holler', 'church', 1, 'holler-to-church'],
  ['holler', 'dry-creek', 1, 'holler-to-dry-creek'], ['holler', 'mill', 1, 'holler-to-mill'],
  ['mill', 'mill-market', 1, 'mill-to-mill-market'], ['crossroads', 'town', 2, 'crossroads-to-town'],
  ['crossroads', 'mill', 1, 'crossroads-to-mill'], ['church', 'crossroads', 1, 'church-to-crossroads'],
  ['dry-creek', 'crossroads', 2, 'dry-creek-to-crossroads'], ['town', 'mill-market', 2, 'town-to-mill-market']
];
const people = {
  holler: 'Popcorn checked the still and found a possum asleep in the mash barrel.',
  crossroads: 'Bessie Lou and Earl Ray are arguing over whose mule knows the way home.',
  church: 'Rev. Rattlesnake is taking prayer requests and overdue payments in the same notebook.',
  'dry-creek': 'Wrench Perkins says the scrap pile is “mostly rust with a little bit of promise.”',
  mill: 'Old Man Skeeter insists his third wife left because he snored in two-part harmony.',
  town: 'Miss Tilly Mae has a customer who says his doctor prescribed “one more jar.”',
  'mill-market': 'Grocery clerk Darlene Sue has yeast behind the flour, and gossip behind the yeast.'
};
let toastTimer;
function notify(message) {
  const el = $('#toast'); el.textContent = message; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}
function addFeed(message, tone = 'gold') {
  const feed = $('#feed');
  const time = `${String(Math.floor(state.minutes / 60) % 24).padStart(2, '0')}:${String(state.minutes % 60).padStart(2, '0')}`;
  const mark = tone === 'red' ? '✦' : tone === 'blue' ? '✝' : '✳';
  const item = document.createElement('div'); item.className = 'feed-item';
  item.innerHTML = `<span class="feed-time">${time}</span><span class="feed-mark ${tone}-mark">${mark}</span><span>${message}</span>`;
  feed.prepend(item);
  while (feed.children.length > 5) feed.lastElementChild.remove();
}
function stillLevel() { return state.stills[state.position] || 0; }
function totalStills() { return Object.values(state.stills).reduce((sum, n) => sum + n, 0); }
function findPath(from, to) {
  const distances = { [from]: 0 }, previous = {}, pending = new Set(Object.keys(locations));
  while (pending.size) {
    let current = null;
    for (const id of pending) if (current === null || (distances[id] ?? Infinity) < (distances[current] ?? Infinity)) current = id;
    if (current === null || distances[current] === undefined || current === to) break;
    pending.delete(current);
    for (const edge of edges) {
      if (edge[0] !== current && edge[1] !== current) continue;
      const next = edge[0] === current ? edge[1] : edge[0], score = distances[current] + edge[2];
      if (score < (distances[next] ?? Infinity)) { distances[next] = score; previous[next] = { from: current, edge }; }
    }
  }
  if (from !== to && !previous[to]) return null;
  const used = []; let cursor = to;
  while (cursor !== from) { const step = previous[cursor]; if (!step) return null; used.unshift(step.edge); cursor = step.from; }
  return { distance: distances[to] || 0, edges: used };
}
function sync() {
  $('#cash').textContent = state.cash; $('#corn').textContent = state.corn; $('#yeast').textContent = state.yeast;
  $('#copper').textContent = state.copper; $('#stock').textContent = state.stock; $('#heat').textContent = state.heat;
  $('#rep').textContent = String(state.reputation).padStart(2, '0'); $('#actions').textContent = state.energy;
  $('#round-label').textContent = `DAWN ${String(state.day).padStart(2, '0')} OF 08`;
  $('#round-pill').innerHTML = `${String(state.day).padStart(2, '0')} <i>/ 08</i>`;
  $('#time-label').textContent = state.energy === 0 ? 'Workday done' : state.minutes < 12 * 60 ? 'Morning work' : 'Afternoon';
  $('#time-detail').textContent = `${state.energy} energy left · ${totalStills()} still${totalStills() === 1 ? '' : 's'} running`;
  $('#heat-meter-fill').style.width = `${Math.min(100, state.heat)}%`;
  $('#heat-meter-fill').style.background = state.heat >= 70 ? '#d24e3d' : state.heat >= 40 ? '#d68c54' : '#bf765c';
  const pips = $('.action-pips').querySelectorAll('.pip');
  pips.forEach((pip, i) => pip.classList.toggle('ready', state.energy > i * 4));
  $('#action-note').textContent = state.energy === 12 ? 'Fully rested' : state.energy === 0 ? 'Sleep to recover' : 'Keep an eye on energy';
  $('#run-copy').textContent = state.selected ? (state.stock ? `Run to ${locations[state.selected].name}` : `Travel to ${locations[state.selected].name}`) : 'Choose a stop on the map';
  const localLevel = stillLevel();
  $('[data-action="build"] .move-copy b').textContent = localLevel ? 'Improve this still' : 'Build a new still';
  $('[data-action="build"] .move-copy small').textContent = localLevel ? `Raise level · 5 copper + $10 (level ${localLevel}/3)` : '5 copper + $10 at this site';
  $('[data-action="brew"] .move-copy small').textContent = localLevel ? `4 corn + 1 yeast → ${localLevel * 2} jugs` : 'Find or build a still first';
  for (const button of document.querySelectorAll('.move-card')) {
    const action = button.dataset.action, cost = action === 'farm' ? 3 : action === 'shop' ? 2 : action === 'steal' ? 4 : action === 'brew' ? 3 : action === 'build' ? 5 : 2;
    let disabled = state.gameOver || state.energy < cost;
    if (action === 'shop') disabled ||= state.cash < 3;
    if (action === 'brew') disabled ||= !localLevel || state.corn < 4 || state.yeast < 1 || state.stock >= 12;
    if (action === 'build') disabled ||= state.copper < 5 || state.cash < 10 || (localLevel >= 3);
    if (action === 'run') disabled ||= !state.selected;
    button.disabled = disabled;
  }
  $('#end-turn').disabled = state.gameOver;
  $('#patrol').setAttribute('transform', `translate(${locations[state.patrol].x} ${locations[state.patrol].y})`);
  for (const pin of document.querySelectorAll('.map-pin')) {
    const id = pin.dataset.location;
    pin.classList.toggle('selected-pin', state.selected === id);
    pin.classList.toggle('owned-still', !!state.stills[id]);
  }
  let wagon = document.querySelector('.wagon-marker');
  if (!wagon) {
    wagon = document.createElementNS('http://www.w3.org/2000/svg', 'g'); wagon.setAttribute('class', 'wagon-marker');
    wagon.innerHTML = '<circle r="10"/><text text-anchor="middle" y="4">⌁</text>'; $('#county-map').append(wagon);
  }
  const loc = locations[state.position]; wagon.setAttribute('transform', `translate(${loc.x} ${loc.y - 22})`);
  if (state.selected && state.selected !== state.position) {
    const path = findPath(state.position, state.selected);
    document.querySelectorAll('.route-hit').forEach(route => route.classList.toggle('selected-route', !!path && path.edges.some(edge => edge[3] === route.dataset.route)));
  } else document.querySelectorAll('.route-hit').forEach(route => route.classList.remove('selected-route'));
  if (state.heat >= 100 && !state.gameOver) finish(false, 'The sheriff ran Popcorn out of the county.');
}
function selectLocation(id) {
  if (id === state.position) { notify('You are already here. Pick another stop.'); return; }
  const path = findPath(state.position, id);
  if (!path) { notify('No road connects those stops.'); return; }
  state.selected = id;
  const place = locations[id], distance = path.distance;
  $('#route-name').textContent = `To ${place.name}`;
  $('#route-detail').textContent = state.stock ? `${distance} leg${distance === 1 ? '' : 's'} · $${place.price} per jug · ${state.stock} jugs aboard` : `${distance} leg${distance === 1 ? '' : 's'} · travel only · no jugs aboard`;
  $('#select-route').textContent = state.stock ? 'Make this Run ↗' : 'Travel this road ↗';
  $('#route-card').classList.add('visible'); $('#map-message').textContent = `${distance} leg${distance === 1 ? '' : 's'} plotted · ${place.name}`;
  sync();
}
function spendEnergy(amount) { state.energy -= amount; state.minutes += amount * 25; }
function checkWin() { if (state.cash >= 125 && state.reputation >= 8) finish(true); }
function finish(win, message = '') {
  if (state.gameOver) return;
  state.gameOver = true;
  $('#end-kicker').textContent = win ? 'THE COUNTY REMEMBERS' : state.heat >= 100 ? 'THE LAW CAUGHT UP' : 'THE HARVEST IS OVER';
  $('#end-title').textContent = win ? 'Popcorn made a name.' : state.heat >= 100 ? 'Run is over.' : 'Out of days.';
  $('#end-message').textContent = message || (win ? `Eight days, ${totalStills()} still${totalStills() === 1 ? '' : 's'}, and $${state.cash} in the till. The county will be telling Popcorn stories for years.` : `Popcorn finished with $${state.cash}, ${state.reputation} reputation, and ${state.heat}° heat. The county will tell this story either way.`);
  $('#end-overlay').hidden = false;
}
function choosePatrol() {
  const candidates = ['crossroads', 'church', 'town', 'mill', 'dry-creek'];
  state.patrol = candidates[Math.floor(Math.random() * candidates.length)];
  const nearby = state.patrol === state.position || findPath(state.position, state.patrol)?.distance === 1;
  if (nearby) { state.heat = Math.min(100, state.heat + 5); addFeed(`<b>Sheriff Big Ears Barlow</b> heard a suspicious clank near ${locations[state.patrol].name}.`, 'red'); }
  else addFeed(`<b>Deputy Cletus “Coughin'”</b> is patrolling ${locations[state.patrol].name}; you can hear him coming.`, 'red');
  if (Math.random() < .33) { state.cash += 2; addFeed('<b>Old Man Skeeter</b> paid his tab. +$2, which he claims was “mostly interest.”', 'gold'); }
  if (Math.random() < .24) addFeed('<b>Rev. Rattlesnake</b> says the church road is quiet, but the collection plate is not.', 'blue');
}
function makeRun() {
  if (!state.selected || state.energy < 2 || state.gameOver) return;
  const destination = state.selected, place = locations[destination], path = findPath(state.position, destination);
  if (!path) return;
  const distance = path.distance, cargo = state.stock;
  const patrolNearby = state.patrol === destination || state.patrol === state.position;
  const baseRisk = Math.min(.78, .08 + distance * .07 + state.heat * .0025 + (patrolNearby ? .18 : 0));
  const exposed = Math.random() < baseRisk;
  spendEnergy(2); state.position = destination;
  if (cargo && exposed) {
    const seized = Math.min(state.stock, Math.max(1, Math.ceil(state.stock * (Math.random() < .45 ? .5 : 1))));
    state.stock -= seized;
    const fine = Math.min(state.cash, 3 + distance * 2); state.cash -= fine;
    state.heat = Math.min(100, state.heat + 15 + distance * 4);
    addFeed(`<b>The law caught your trail.</b> ${seized} jug${seized === 1 ? '' : 's'} seized; Popcorn paid a $${fine} fine.`, 'red');
    notify('A deputy found your trail.');
  } else if (cargo) {
    const earnings = cargo * place.price + (state.stills[destination] ? cargo : 0);
    state.stock = 0; state.cash += earnings; state.reputation += 1;
    state.heat = Math.min(100, state.heat + 3 + distance * 3);
    addFeed(`<b>Clean Run to ${place.name}.</b> ${cargo} jugs sold for $${earnings}. ${people[destination]}`, 'gold');
    notify(`Clean run! ${cargo} jugs sold for $${earnings}.`);
  } else {
    state.heat = Math.min(100, state.heat + (patrolNearby ? 4 : 1));
    addFeed(`<b>Popcorn rode to ${place.name}.</b> ${people[destination]}`, 'blue');
    notify(`Made it to ${place.name}. Find a good spot for a still.`);
  }
  state.selected = null; $('#route-card').classList.remove('visible'); $('#map-message').textContent = 'Choose work or plan a Run.';
  sync(); checkWin();
}
function doAction(type) {
  if (state.gameOver) return;
  const costs = { farm: 3, shop: 2, steal: 4, brew: 3, build: 5 };
  if (type === 'run') { makeRun(); return; }
  const cost = costs[type];
  if (!cost || state.energy < cost) { notify('Not enough energy. Sleep till tomorrow to recover.'); return; }
  if (type === 'farm') {
    spendEnergy(cost); state.corn += 4;
    addFeed('<b>Popcorn worked the patch.</b> Four ears of corn are ready, though one has a suspicious bite in it.');
    notify('+4 corn. The patch is looking mighty fine.');
  } else if (type === 'shop') {
    if (state.cash < 3) { notify('You need $3 for a packet of yeast.'); return; }
    spendEnergy(cost); state.cash -= 3; state.yeast += 1;
    addFeed('<b>Darlene Sue sold you a packet of yeast</b> for $3 and three minutes of unsolicited advice.', 'blue');
    notify('Bought 1 yeast for $3.');
  } else if (type === 'steal') {
    spendEnergy(cost);
    const watched = state.patrol === state.position || findPath(state.position, state.patrol)?.distance === 1;
    const chance = Math.max(.25, .76 - state.heat * .004 - (watched ? .2 : 0));
    if (Math.random() < chance) {
      const scrap = 3 + Math.floor(Math.random() * 3); state.copper += scrap;
      state.heat = Math.min(100, state.heat + (watched ? 12 : 6));
      addFeed(`<b>Popcorn pinched ${scrap} copper scraps</b> from a junked truck. Wrench Perkins says it was “already mostly missing.”`, 'gold');
      notify(`Got ${scrap} copper. Keep your head down.`);
    } else {
      state.heat = Math.min(100, state.heat + 20);
      addFeed('<b>Deputy Cletus caught the clanking.</b> Popcorn got away, but left a boot and some dignity behind.', 'red');
      notify('Busted! Heat went up.');
    }
  } else if (type === 'brew') {
    const level = stillLevel(), output = level * 2;
    if (!level || state.corn < 4 || state.yeast < 1 || state.stock + output > 12) { notify('Need a still, 4 corn, 1 yeast, and room in the wagon.'); return; }
    spendEnergy(cost); state.corn -= 4; state.yeast -= 1; state.stock += output;
    addFeed(`<b>The still is singing.</b> ${output} jugs are ready after using 4 corn and 1 yeast.`, 'gold');
    notify(`${output} jugs are ready for the road.`);
  } else if (type === 'build') {
    const level = stillLevel();
    if (state.copper < 5 || state.cash < 10 || level >= 3) { notify('Need 5 copper and $10; a still tops out at level 3.'); return; }
    spendEnergy(cost); state.copper -= 5; state.cash -= 10;
    if (level) state.stills[state.position]++;
    else state.stills[state.position] = 1;
    addFeed(level ? `<b>Popcorn improved the still at ${locations[state.position].name}.</b> This rig can brew a bigger batch.` : `<b>Popcorn built a new still at ${locations[state.position].name}.</b> The neighbors have questions.`, 'gold');
    notify(level ? `Still upgraded to level ${level + 1}.` : 'Still built. Brew here from now on.');
  }
  sync(); checkWin();
}
function endDay() {
  if (state.gameOver) return;
  if (state.day >= 8) { finish(state.cash >= 125 && state.reputation >= 8); return; }
  state.minutes = 6 * 60 + 1; state.day++; state.energy = 12;
  const cooled = Math.min(15, 7 + (stillLevel() ? 3 : 0)); state.heat = Math.max(0, state.heat - cooled);
  choosePatrol();
  addFeed(`<b>Day ${String(state.day).padStart(2, '0')} begins.</b> Popcorn's up with the roosters and already behind schedule.`, 'blue');
  $('#map-message').textContent = `Day ${String(state.day).padStart(2, '0')} · ${cooled}° heat cooled overnight`;
  sync(); checkWin();
}
document.querySelectorAll('.move-card').forEach(button => button.addEventListener('click', () => doAction(button.dataset.action)));
document.querySelectorAll('.map-pin').forEach(pin => pin.addEventListener('click', () => selectLocation(pin.dataset.location)));
document.querySelectorAll('.route-hit').forEach(route => route.addEventListener('click', () => {
  const id = route.dataset.route.split('-to-')[1];
  if (locations[id]) selectLocation(id);
}));
$('#select-route').addEventListener('click', makeRun);
$('#end-turn').addEventListener('click', endDay);
$('#rules-button').addEventListener('click', () => $('#rules-dialog').showModal());
$('.dialog-close').addEventListener('click', () => $('#rules-dialog').close());
$('#dialog-play').addEventListener('click', () => $('#rules-dialog').close());
$('#rules-dialog').addEventListener('click', event => { if (event.target === $('#rules-dialog')) $('#rules-dialog').close(); });
$('#play-again').addEventListener('click', () => location.reload());
document.addEventListener('keydown', event => { if (event.key === 'Escape') $('#route-card').classList.remove('visible'); });
sync();
