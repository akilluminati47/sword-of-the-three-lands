// The quest journal: every story, side job and the Beasts' Cradle, read straight off the game's own flags (nothing new
// to save but which one you track). Each quest is a list of steps; a step is done or not, and may point somewhere (the
// compass and the map's star follow the tracked one). main.js hands in Q, a view of the game (questCtx), and shows the
// journal (pause > QUESTS), Pip's hints, and the NEW QUEST / QUEST COMPLETE notes as quests start and finish.

const N = (a) => a.filter(Boolean).length;
const LANDS = ['Mossgrove', 'Sunscar', 'Frostreach'];
const BEAST = ['Barkback', 'Dunemaw', 'Frosthorn'];
const DEN_NAMES = ["Barkback's Wallow", "Dunemaw's Sink", "Frosthorn's Cairn"];
const step = (t, done, at = null) => ({ t, done: !!done, at });

export const KIND = { story: 'STORY', side: 'SIDE', cradle: 'CRADLE' };

// a land's chapter of the Cradle: its settler, their beast's tracks, what's in the den, the thanks, the feather
const landQuest = (id, k, title, giver, name) => ({ id, kind: 'cradle', title, giver: name, quiet: true,
  start: (Q) => Q.cr.ask[giver] || Q.dens[k] >= 1,
  steps: (Q) => [
    step(`Follow ${BEAST[k]}'s tracks from its shrine in ${LANDS[k]}`, Q.dens[k] >= 1, Q.denAt(k)),
    step(`Clear out whatever moved into ${DEN_NAMES[k]}`, Q.dens[k] === 2, Q.denAt(k)),
    step(`Tell ${name[0]}${name.slice(1).toLowerCase()} it's safe`, Q.cr.th[giver] || Q.gales[k].state > 0, Q.at(giver)),
    step(Q.G.hasHammer ? `Win the Gale Feather at the humming stones in ${LANDS[k]}` : 'Find something heavy enough for that peg', Q.gales[k].state === 2, Q.gales[k].at),
  ] });

export const QUESTS = [
  // ---------------------------------------------------------------- the story
  { id: 'seal', kind: 'story', title: 'THE SEALED SWORD', giver: 'ELDER BRAM',
    start: () => true,
    steps: (Q) => [
      step('Talk to Elder Bram in Hollowmere', Q.G.metBram, Q.at('bram')),
      step(`Find the three sigils (${N(Q.G.got)}/3). The compass marks them`, Q.G.got.every(Boolean)),
      step('Bring the sigils home to Elder Bram', Q.unlocked, Q.at('bram')),
      step('Something stirs at the stone in the village square', Q.G.bossDone, [0, 0]),
      step('Draw the sword from the stone', Q.G.swordDrawn, [0, 0]),
    ] },
  { id: 'beasts', kind: 'story', title: "GHARN'S BEASTS", giver: 'PIP',
    start: (Q) => Q.G.huntOn || Q.G.bossDone,
    steps: (Q) => [
      step(`Hunt the three beasts (${N(Q.G.beasts)}/3). The compass shows where`, Q.G.beastsDone),
      step('Tell Elder Bram the beasts are gone', Q.G.beastsDone && !Q.G.toBram, Q.at('bram')),
      step('Stop Lord Gharn and his black horse', Q.G.hasBow),
    ] },
  { id: 'keep', kind: 'story', title: 'THE HIVE KEEP', giver: 'ELDER BRAM',
    start: (Q) => Q.G.hasBow,
    steps: (Q) => [
      step('Get past the ghost sisters in the dining hall', Q.G.ghostsDone || Q.G.throneDone, Q.castle()),
      step('Face Lord Gharn on his throne', Q.G.throneDone, Q.castle()),
    ] },
  { id: 'sky', kind: 'story', title: 'THE SKY BASE', giver: 'ELDER BRAM',
    start: (Q) => Q.G.throneDone,
    steps: (Q) => [
      step('Talk to Elder Bram in Hollowmere', Q.G.skyOpen || Q.G.won, Q.at('bram')),
      step('Ride the beam up to the sky base', Q.G.wispDone || Q.G.shellDone || Q.G.won, Q.beam()),
      step('Put out the Storm Wisp', Q.G.wispDone || Q.G.won),
      step('Flip the Iron Shell', Q.G.shellDone || Q.G.won),
      step('Climb to the very top', Q.G.won),
    ] },
  { id: 'fort', kind: 'story', title: "GHARN'S LAST STAND", giver: 'ELDER BRAM',
    start: (Q) => Q.G.won,
    steps: (Q) => [
      step('Ask Elder Bram where Gharn went', Q.G.fortRevealed, Q.at('bram')),
      step("Find the way into Gharn's fortress", Q.G.fortDoorSeen, Q.fortDoor()),
      step('Ask Elder Bram about the great lock', (Q.G.keyQuest || 0) >= 1, Q.at('bram')),
      step("Ask Ollo about Gharn's key", (Q.G.keyQuest || 0) >= 2, Q.at('ollo')),
      step(Q.G.archeryWon ? "Buy Gharn's key from Ollo (999 gems for the champion)" : "Get Gharn's key: 1000 gems at Ollo's, or ask Oska for a deal",
        Q.G.fortKey, Q.G.tourneyAsk && !Q.G.archeryWon ? Q.at('saffron') : (Q.G.keyQuest || 0) >= 2 && !Q.G.tourneyAsk && !Q.G.archeryWon ? Q.at('oska') : Q.at('ollo')),
      step("Open Gharn's door", Q.G.fortOpen, Q.fortDoor()),
      step('Help the prisoner in the cells', Q.G.prisonerFree),
      step('Get your Chainshot back', Q.G.prisonerFree && !Q.G.chainAt && Q.G.hasChain, Q.G.chainAt === 'ollo' ? Q.at('ollo') : null),
      step('Beat Gharn in his own hall', Q.G.gharnDone, Q.fortDoor()),
    ] },

  // ---------------------------------------------------------------- the Beasts' Cradle (the Three Lands expansion)
  { id: 'knock', kind: 'cradle', title: 'THE KNOCK', giver: 'PIP', quiet: true,
    start: (Q) => Q.cr.open,
    steps: (Q) => [
      step('Ask Fern what\'s knocking in Mossgrove', Q.cr.ask.fern || Q.dens[0] === 2, Q.at('fern')),
      step('See who needs help in Sunscar', Q.cr.ask.saffron || Q.dens[1] === 2, Q.at('saffron')),
      step('And who can\'t sleep in Frostreach', Q.cr.ask.holly || Q.dens[2] === 2, Q.at('holly')),
    ] },
  landQuest('moss', 0, 'THE KNOCKING WOOD', 'fern', 'FERN'),
  landQuest('sand', 1, 'THE HUNGRY DUNES', 'saffron', 'SAFFRON'),
  landQuest('snow', 2, 'THE STOMP IN THE SNOW', 'holly', 'HOLLY'),
  { id: 'roost', kind: 'cradle', title: "THE BEASTS' ROOST", giver: 'WREN', quiet: true,
    start: (Q) => Q.dens.every((n) => n === 2) || Q.roost.state >= 1,
    steps: (Q) => [
      step('See what Wren has drawn on her map', Q.cr.h['wren:cr:roost'] || Q.roost.state >= 1, Q.at('wren')),
      step('Go where the den fires cross', Q.roost.state >= 1, Q.roostAt()),
      step(Q.G.hasChain ? 'Chainshot up to the floating rock' : 'Find a way up. Those gold rings want a chain', Q.roost.seen || Q.roost.state === 2, Q.roostAt()),
      step('Clear the Roost', Q.roost.state === 2, Q.roostAt()),
    ] },
  { id: 'vault', kind: 'cradle', title: 'THE WINDWORN VAULT', giver: 'ELDER BRAM', quiet: true,
    start: (Q) => !!Q.G.galeCharm && (Q.roost.state === 2 || Q.vault.risen),
    steps: (Q) => [
      step('Ask Elder Bram why your boots are humming', Q.cr.h['bram:cr:vault'] || Q.vault.risen, Q.at('bram')),
      step('Find the gatehouse by the Roost', Q.vault.risen, Q.vault.at()),
      step('Beat the warden at the bottom', Q.vault.won || Q.G.longChain, Q.vault.at()),
      step('Take the Long Chain', Q.G.longChain, Q.vault.at()),
    ] },
  { id: 'drift', kind: 'cradle', title: 'THE DRIFT', giver: 'PIP',
    start: (Q) => !!Q.G.longChain,
    steps: (Q) => [
      step('Go back to the Roost and look up', Q.drift.state >= 1, Q.roostAt()),
      step(`Chain up the rocks to the top (${Math.min(Q.drift.reached, Q.drift.n)}/${Q.drift.n})`, Q.drift.reached >= Q.drift.n || Q.drift.state === 2, Q.drift.state >= 1 ? Q.drift.at() : Q.roostAt()),
      step('Face what guards the nest', Q.drift.state === 2, Q.drift.state >= 1 ? Q.drift.at() : null),
    ] },
  { id: 'cradle', kind: 'cradle', title: "THE BEASTS' CRADLE", giver: 'ELDER BRAM', quiet: true,
    start: (Q) => Q.drift.state === 2,
    steps: (Q) => [
      step('Tell Elder Bram what you found in the nest', Q.G.cradleDone, Q.at('bram')),
      step('Take the four feathers up to the nest', Q.cr.hatched, Q.drift.at()),
    ] },

  // ---------------------------------------------------------------- side jobs
  { id: 'map', kind: 'side', title: "WREN'S MAP", giver: 'WREN',
    start: (Q) => Q.G.hasMap,
    steps: (Q) => [
      step(`Walk the blank parts of the map (${Math.min(100, Math.floor((Q.G.mapPct || 0) * 100))}%)`, (Q.G.mapPct || 0) >= 0.97 || Q.G.mapPaid),
      step('Show Wren the finished map', Q.G.mapPaid, Q.at('wren')),
    ] },
  { id: 'fish', kind: 'side', title: "TILDA'S FISH SUPPER", giver: 'TILDA',
    start: (Q) => (Q.G.tildaFish || 0) >= 1,
    steps: (Q) => [step(`Catch three fish from the grotto ponds (${Math.min(3, Q.G.tildaFishN || 0)}/3)`, Q.G.tildaFish === 2, Q.G.jars.includes('fish') ? Q.at('tilda') : null)] },
  { id: 'fairies', kind: 'side', title: "WREN'S FAIRIES", giver: 'WREN',
    start: (Q) => !!Q.G.tildaAsk,
    steps: (Q) => [step(`Jar fairies for the village (${Math.min(Q.fairyN, Q.G.tildaGiven || 0)}/${Q.fairyN})`, (Q.G.tildaGiven || 0) >= Q.fairyN, Q.G.jars.includes('pixie') ? Q.at('wren') : null)] },
  { id: 'oldsword', kind: 'side', title: "KIP'S OLD SWORD", giver: 'KIP',
    start: (Q) => Q.G.swordDrawn,
    steps: (Q) => [step('Kip has his eye on your old sword', Q.G.oldSword, Q.at('kip'))] },
  { id: 'steeds', kind: 'side', title: "OLLO'S STEEDS", giver: 'OLLO',
    start: (Q) => Q.G.won,
    steps: (Q) => [
      step('Buy the brown horse from Ollo', Q.G.hasHorse, Q.at('ollo')),
      step('Buy the winged horse', Q.G.hasPegasus, Q.at('ollo')),
      step("Let Kip mind the brown horse", Q.G.kipHay, Q.G.hasHorse && Q.G.hasPegasus ? Q.at('kip') : null),
    ] },
  { id: 'icefish', kind: 'side', title: 'THE FISH GROTTO', giver: 'TILDA',
    start: (Q) => !!Q.G.fishAsk,
    steps: (Q) => [step("Win Tilda's ice fishing", Q.G.fishWon, Q.at('tilda'))] },
  { id: 'tourney', kind: 'side', title: 'THE SUNSCAR TOURNAMENT', giver: 'OSKA',
    start: (Q) => !!Q.G.tourneyAsk,
    steps: (Q) => [step('Win the archery tournament. Saffron runs it', Q.G.archeryWon, Q.at('saffron'))] },
  { id: 'race', kind: 'side', title: 'THE HORSE RACE', giver: 'KIP',
    start: (Q) => !!Q.G.raceAsk,
    steps: (Q) => [step('Win a race. Bramble has the boat', Q.G.raceWon, Q.at('bramble'))] },
  { id: 'crew', kind: 'side', title: "KIT'S CREW", giver: 'KIT',
    start: (Q) => !!Q.G.kitAsk,
    steps: (Q) => [step('Help Kit with the black horse', Q.G.kitDone, Q.at('kit'))] },
  { id: 'bags', kind: 'side', title: "KIB'S GEM BAGS", giver: 'KIB',
    start: (Q) => !!Q.G.bag1,
    steps: (Q) => [
      step('Win a race on the black horse', Q.G.blackRaceWon || Q.G.bag2),
      step('See Kib about the giant bag', Q.G.bag2, Q.G.blackRaceWon ? Q.at('kib') : null),
    ] },
];

// a quest as it stands: started or not, its steps, the step it's on, done
export function questState(q, Q) {
  let started = false, steps = [];
  try { started = !!q.start(Q); steps = started ? q.steps(Q) : []; } catch { started = false; }
  const cur = steps.find((s) => !s.done) || null;
  return { q, started, steps, cur, done: started && steps.length > 0 && !cur };
}
export const allStates = (Q) => QUESTS.map((q) => questState(q, Q));

// where the tracked quest points (its current step), if it points anywhere
export function trackedPoint(id, Q) {
  const q = QUESTS.find((x) => x.id === id);
  if (!q) return null;
  const s = questState(q, Q);
  const at = s.started && !s.done && s.cur?.at;
  return Array.isArray(at) && at.every(Number.isFinite) ? at : null;
}

// Pip's word on what to do next: the tracked quest, else the first Cradle step under way
export function questHint(Q, tracked) {
  const sts = allStates(Q);
  const tr = sts.find((s) => s.q.id === tracked && s.started && !s.done);
  const pick = tr || sts.find((s) => s.q.kind === 'cradle' && s.started && !s.done);
  return pick?.cur ? `${pick.cur.t}!` : '';   // (in Pip's voice: the step itself, no title in capitals)
}

// the NEW QUEST / QUEST COMPLETE notes: what changed since last looked (the first look after a boot or a load is silent)
export class QuestWatch {
  constructor() { this.seen = null; }
  reset() { this.seen = null; }
  diff(Q) {
    const out = [], now = new Map();
    for (const s of allStates(Q)) now.set(s.q.id, s.done ? 2 : s.started ? 1 : 0);
    if (this.seen) {
      for (const q of QUESTS) {
        const a = this.seen.get(q.id) || 0, b = now.get(q.id);
        if (b > a) out.push({ q, kind: b === 2 ? 'done' : 'new' });
      }
    }
    this.seen = now;
    return out;
  }
}
