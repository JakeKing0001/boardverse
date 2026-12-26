/**
 * Compone il corso: 199 unità in public/course/v1 e l'elenco in src/data/learn/outline.json.
 * Uso: node scripts/learn/build.mjs problemi.ndjson   (il file lo crea features.mjs)
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';
import { createBasics, seededRandom } from './basics.mjs';
import { listUnits, SECTIONS } from './curriculum.mjs';
import { TOPICS } from './topics.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const OUTPUT = `${root}public/course/v1`;
const ENGINE = `${root}public/stockfish/19.0.2/stockfish-19-lite-single.js`;
const START = new Chess().fen();
const DISCOVER = 4;
const PRACTICE = 5;
const PRACTICES = 6;
const REVIEW = 6;
const TEST = 8;
const PER_UNIT = DISCOVER + PRACTICE * PRACTICES + TEST;
const PLACEMENT = 12;

const random = seededRandom(20261226);
const shuffle = (items) => items.map((item) => [random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item);

const puzzles = readFileSync(process.argv[2], 'utf8').split('\n').map(JSON.parse)
  // La promozione a un pezzo minore non si può scegliere negli esercizi.
  .filter((puzzle) => !puzzle.m.split(' ').some((move) => /[nbr]$/.test(move) && move.length === 5));

/* ---------- Spiegazioni ---------- */

const MOTIFS = [
  'smotheredMate', 'backRankMate', 'doubleCheck', 'discoveredCheck', 'discoveredAttack', 'skewer', 'pin', 'interference',
  'intermezzo', 'clearance', 'xRayAttack', 'capturingDefender', 'attraction', 'deflection', 'trappedPiece', 'zugzwang',
  'defensiveMove', 'quietMove', 'promotion', 'sacrifice', 'hangingPiece', 'exposedKing',
];
const TOPIC_MOTIFS = {
  pin: 'pin', skewer: 'skewer', discovered: 'discoveredAttack', discCheck: 'discoveredCheck', doubleCheck: 'doubleCheck', sacrifice: 'sacrifice',
  defense: 'defensiveMove', capDefender: 'capturingDefender', trapped: 'trappedPiece', deflection: 'deflection', attraction: 'attraction',
  interference: 'interference', clearance: 'clearance', intermezzo: 'intermezzo', xray: 'xRayAttack', quiet: 'quietMove', zugzwang: 'zugzwang',
  hanging: 'hangingPiece', promotion: 'promotion', smothered: 'smotheredMate', backRank: 'backRankMate', kingSafety: 'exposedKing',
};

function explain(puzzle, topic) {
  const why = [];
  if (puzzle.fork && !puzzle.mate) why.push(['fork', ...puzzle.fork]);
  const own = TOPIC_MOTIFS[topic];
  const motif = own && puzzle.T.includes(own) ? own : MOTIFS.find((theme) => puzzle.T.includes(theme));
  // Con una forchetta già spiegata basta il tema dell'argomento.
  if (motif && (!why.length || motif === own)) why.push([motif]);
  if (puzzle.mate) why.push(['mate', puzzle.lp, puzzle.ls]);
  else if (puzzle.g > 0) why.push(puzzle.g === 1 ? ['gainOne'] : ['gain', String(puzzle.g)]);
  return why.slice(0, 3);
}

/* ---------- Scelta dei problemi ---------- */

const used = new Set();
const poolCache = new Map();
/** Problemi adatti a un argomento; il filtro completo gira una volta sola. */
function topicPool(topic) {
  if (!poolCache.has(topic)) poolCache.set(topic, puzzles.filter(TOPICS[topic].pick));
  return poolCache.get(topic);
}

function choose(topic, count, center, spread, maxMoves) {
  for (let extra = 0; extra <= 700; extra += 50) {
    const longer = maxMoves + Math.floor(extra / 200);
    const found = topicPool(topic).filter((puzzle) => (
      !used.has(puzzle.i) && Math.abs(puzzle.r - center) <= spread + extra && puzzle.n <= longer
    ));
    if (found.length < count) continue;
    // Fra i più giocati, che hanno la difficoltà misurata meglio.
    const chosen = shuffle(found.sort((a, b) => b.q - a.q).slice(0, count * 4)).slice(0, count);
    chosen.forEach((puzzle) => used.add(puzzle.i));
    return chosen.sort((a, b) => a.r - b.r);
  }
  throw new Error(`Problemi insufficienti per ${topic}`);
}

const toLine = (topic) => (puzzle) => ({ k: 'line', f: puzzle.f, m: puzzle.m, why: explain(puzzle, topic) });

/* ---------- Partite ---------- */

const MATCH_FILTERS = {
  keep: (puzzle) => !puzzle.mate && puzzle.g >= 3 && puzzle.lead >= 3 && puzzle.size > 12,
  mate: (puzzle) => !puzzle.mate && puzzle.lead >= 8 && puzzle.size < 16,
  promote: (puzzle) => !puzzle.mate && puzzle.T.includes('endgame') && puzzle.size < 14 && puzzle.lead >= 1 && puzzle.lead < 6
    && !/q/i.test(puzzle.end.split(' ')[0]) && (puzzle.c === 'w' ? /P/ : /p/).test(puzzle.end.split(' ')[0]),
};
const ENOUGH = { keep: 350, mate: 700, promote: 400 };

function createEngine() {
  const child = spawn(process.execPath, [ENGINE]);
  let buffer = '';
  let score = 0;
  let settle = null;
  child.stdout.on('data', (chunk) => {
    buffer += chunk;
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      const match = line.match(/score (cp|mate) (-?\d+)/);
      if (match) score = match[1] === 'cp' ? Number(match[2]) : Math.sign(Number(match[2]) || -1) * 10000;
      if (line.startsWith('bestmove')) settle?.(score);
    }
  });
  return {
    ask: (fen, depth) => new Promise((resolve) => {
      settle = resolve;
      child.stdin.write(`position fen ${fen}\ngo depth ${depth}\n`);
    }),
    stop: () => child.kill(),
  };
}

async function chooseMatches(units) {
  const jobs = units.filter((unit) => ['keep', 'mate', 'promote'].includes(unit.goal));
  const matches = new Map();
  await Promise.all(Array.from({ length: 8 }, async () => {
    const engine = createEngine();
    for (let unit = jobs.pop(); unit; unit = jobs.pop()) {
      const filter = MATCH_FILTERS[unit.goal];
      const ownTopic = shuffle(topicPool(unit.topic).filter(filter)).slice(0, 60);
      const others = shuffle(puzzles.slice(0, 60000).filter(filter)).slice(0, 200);
      for (const puzzle of [...ownTopic, ...others]) {
        if (used.has(puzzle.i) || new Chess(puzzle.end).isGameOver()) continue;
        used.add(puzzle.i);
        // Dopo l'ultima mossa tocca all'avversario: per lui la posizione deve essere persa.
        if (await engine.ask(puzzle.end, 14) > -ENOUGH[unit.goal]) continue;
        matches.set(unit.number, { f: puzzle.end, me: puzzle.c, goal: unit.goal });
        break;
      }
      if (!matches.has(unit.number)) throw new Error(`Nessuna partita per l'unità ${unit.number}`);
    }
    engine.stop();
  }));
  return matches;
}

/* ---------- Prima sezione ---------- */

function buildBasics() {
  const easy = puzzles.filter((puzzle) => puzzle.r < 700);
  const g = createBasics(random, easy, puzzles);
  const many = (count, ...makers) => Array.from({ length: count }, (_, index) => makers[index % makers.length]());
  const tour = (piece, options) => () => g.tour(piece, options);
  const attack = (piece, enemies) => tour(piece, { ask: 'captureAll', enemies, min: enemies.length, max: enemies.length });
  const mateIn1 = easy.filter((puzzle) => puzzle.mate && puzzle.n === 1 && puzzle.size < 20).sort((a, b) => a.size - b.size);
  const mates = shuffle(mateIn1.slice(0, 160));
  const mateLine = () => {
    const puzzle = mates.pop();
    used.add(puzzle.i);
    return toLine('mate')(puzzle);
  };
  const castles = g.castling(14);
  const castle = () => castles.pop();
  const lesson = (cards, x) => ({ ...(cards && { cards }), x });

  return [
    [
      lesson(['board', 'rook'], [...many(2, tour('r', { min: 1, max: 1 })), ...many(3, tour('r', { min: 2, max: 2, walls: 2 }))]),
      lesson(['bishop'], [...many(2, tour('b', { min: 1, max: 1 })), ...many(3, tour('b', { min: 2, max: 3, walls: 2 }))]),
      lesson(['queen'], [...many(2, tour('q', { min: 1, max: 1 })), ...many(3, tour('q', { min: 2, max: 3, walls: 3, goals: 2 }))]),
      lesson(['king'], [...many(2, tour('k', { min: 2, max: 2 })), ...many(3, tour('k', { min: 3, max: 5, goals: 2 }))]),
      lesson(['knight'], [...many(2, tour('n', { min: 1, max: 1 })), ...many(3, tour('n', { min: 2, max: 2 }))]),
      lesson(['pawn'], [...many(2, tour('p', { min: 3, max: 6 })), ...many(3, attack('p', ['n', 'p']))]),
      lesson(null, [...many(2, tour('n', { min: 3, max: 3 })), ...many(3, tour('n', { min: 3, max: 5, goals: 2, walls: 2 }))]),
      lesson(null, many(5, () => g.tapMoves('b', 2), () => g.tapMoves('n', 2), () => g.tapMoves('r', 4), () => g.tapMoves('k'), () => g.tapMoves('n'))),
      lesson(null, many(6, tour('r', { min: 2, max: 3, walls: 4 }), tour('n', { min: 2, max: 4 }), tour('q', { min: 3, max: 4, goals: 3, walls: 3 }), tour('b', { min: 2, max: 3, walls: 3 }), tour('k', { min: 4, max: 6 }), attack('p', ['b', 'n', 'p']))),
      lesson(null, many(8, tour('r', { min: 2, max: 3, walls: 4 }), () => g.tapMoves('n', 2), tour('b', { min: 2, max: 3, walls: 3 }), attack('p', ['r', 'n']), () => g.tapMoves('k', 1), tour('q', { min: 2, max: 3, goals: 2, walls: 2 }), tour('n', { min: 3, max: 4 }), () => g.tapMoves('b', 3))),
    ],
    [
      lesson(['take'], [...many(2, attack('r', ['p', 'p'])), ...many(2, attack('b', ['p', 'n']))]),
      lesson(null, many(5, attack('q', ['p', 'p', 'n']), attack('n', ['p', 'p']), attack('r', ['p', 'n', 'p']))),
      lesson(null, many(5, g.canCapture)),
      lesson(['points'], many(5, g.whoLeads)),
      lesson(null, many(5, g.captureBest)),
      lesson(['trade'], many(5, g.captureFree)),
      lesson(null, many(5, attack('n', ['p', 'b', 'p']), attack('q', ['p', 'n', 'p', 'b']), attack('b', ['p', 'p', 'n']))),
      lesson(null, many(5, g.captureFree, g.captureBest)),
      lesson(null, many(6, tour('n', { min: 3, max: 4 }), g.canCapture, tour('b', { min: 2, max: 3, walls: 4 }))),
      lesson(null, many(8, g.captureFree, g.canCapture, g.captureBest, g.whoLeads)),
    ],
    [
      lesson(['danger'], many(4, tour('k', { avoid: true, enemies: ['r'], min: 2, max: 4 }))),
      lesson(null, many(5, tour('q', { avoid: true, enemies: ['r', 'b'], min: 2, max: 3 }), tour('n', { avoid: true, enemies: ['b', 'p'], min: 2, max: 4 }))),
      lesson(['guard'], many(5, g.isDefended)),
      lesson(null, many(5, g.undefended)),
      lesson(['ways'], many(5, g.savePiece)),
      lesson(null, many(5, tour('r', { avoid: true, enemies: ['b', 'n'], min: 2, max: 4, goals: 2 }), tour('k', { avoid: true, enemies: ['r', 'b'], min: 3, max: 6 }))),
      lesson(null, many(5, g.savePiece)),
      lesson(null, many(5, g.isDefended, g.undefended, g.savePiece)),
      lesson(null, many(6, g.captureFree, g.whoLeads, g.canCapture)),
      lesson(null, many(8, g.savePiece, g.undefended, g.savePiece, g.isDefended)),
    ],
    [
      lesson(['inCheck'], many(4, g.inCheck)),
      lesson(null, many(5, g.checkers)),
      lesson(['escape'], many(5, g.leaveCheck)),
      lesson(['giveCheck'], many(5, g.giveCheck)),
      lesson(null, many(5, g.leaveCheck)),
      lesson(null, many(5, g.inCheck, g.checkers)),
      lesson(null, many(5, g.giveCheck)),
      lesson(null, many(5, g.leaveCheck, g.giveCheck)),
      lesson(null, many(6, g.captureFree, g.savePiece, g.undefended)),
      lesson(null, many(8, g.leaveCheck, g.inCheck, g.giveCheck, g.checkers)),
    ],
    [
      lesson(['mate'], many(4, () => g.mateOne(['q', 'r']), () => g.mateOne(['r', 'r']))),
      lesson(['stalemate'], many(5, g.checkOrMate)),
      lesson(null, many(5, () => g.mateOne(['q']), () => g.mateOne(['q', 'b']))),
      lesson(null, many(5, mateLine)),
      { cards: ['ladder'], match: { f: '8/8/8/3k4/8/8/8/QR2K3 w - - 0 1', me: 'w', goal: 'mate' } },
      lesson(null, many(5, g.checkOrMate)),
      lesson(null, many(5, mateLine)),
      lesson(null, many(5, () => g.mateOne(['r', 'b', 'n']), mateLine)),
      lesson(null, many(6, g.leaveCheck, g.captureFree, g.giveCheck)),
      lesson(null, many(8, mateLine, g.checkOrMate)),
    ],
    [
      lesson(['squares'], many(4, g.nextSquare)),
      lesson(['center'], [g.firstMove(), ...many(4, g.develop)]),
      lesson(['castle'], many(5, castle)),
      lesson(['special'], many(5, g.promote, g.enPassant)),
      { cards: ['firstGame'], match: { f: START, me: 'w', goal: 'game' } },
      lesson(null, many(5, g.develop, castle)),
      lesson(null, many(5, g.enPassant, g.promote)),
      lesson(null, many(5, g.nextSquare)),
      lesson(null, many(6, mateLine, g.savePiece, g.captureFree)),
      lesson(null, many(8, g.develop, castle, g.promote, g.enPassant)),
    ],
  ];
}

/* ---------- Tutto il corso ---------- */

const units = listUnits().map((unit) => ({ ...unit, goal: TOPICS[unit.topic]?.match }));
const basics = buildBasics();
const later = units.filter((unit) => unit.section > 0);

const own = new Map();
for (const unit of later) {
  const section = SECTIONS[unit.section];
  const position = section.topics.length > 1 ? (unit.number - units.find(({ section: s }) => s === unit.section).number) / (section.topics.length - 1) : 0;
  unit.center = section.band[0] + (section.band[1] - section.band[0]) * (0.2 + 0.6 * position);
  unit.spread = (section.band[1] - section.band[0]) * 0.3;
}
// Prima gli argomenti con pochi problemi, così quelli comuni non li consumano.
for (const unit of [...later].sort((a, b) => topicPool(a.topic).length - topicPool(b.topic).length)) {
  if (unit.topic === 'mix') continue;
  own.set(unit.number, choose(unit.topic, PER_UNIT, unit.center, unit.spread, SECTIONS[unit.section].maxMoves).map(toLine(unit.topic)));
}

/** Problemi degli argomenti già incontrati, uno per argomento. */
function fromEarlier(unit, count) {
  const earlier = [...new Set(units.filter((other) => other.section > 0 && other.number < unit.number && other.topic !== 'mix').map(({ topic }) => topic))];
  const topics = earlier.length ? shuffle(earlier) : ['hanging'];
  return Array.from({ length: count }, (_, index) => topics[index % topics.length])
    .flatMap((topic) => choose(topic, 1, unit.center, unit.spread, SECTIONS[unit.section].maxMoves).map(toLine(topic)));
}

const matches = await chooseMatches([...later]);
mkdirSync(OUTPUT, { recursive: true });
const contents = units.map((unit) => {
  if (unit.section === 0) return { lessons: basics[unit.number - 1] };
  const x = own.get(unit.number) ?? fromEarlier(unit, PER_UNIT);
  // La prova prende un esercizio ogni cinque, così ha la stessa difficoltà dell'unità.
  const test = x.filter((_, index) => index % 5 === 4).slice(0, TEST);
  const rest = x.filter((exercise) => !test.includes(exercise));
  const practices = Array.from({ length: PRACTICES }, (_, index) => ({ x: rest.slice(DISCOVER + index * PRACTICE, DISCOVER + (index + 1) * PRACTICE) }));
  const match = matches.get(unit.number) ?? { f: START, me: unit.number % 2 ? 'w' : 'b', goal: unit.goal };
  return {
    lessons: [
      { x: rest.slice(0, DISCOVER) }, ...practices.slice(0, 3), { match }, ...practices.slice(3),
      { x: fromEarlier(unit, REVIEW) }, { x: test },
    ],
  };
});

if (contents.some((content) => content.lessons.some(({ x }) => x?.some((exercise) => !exercise)))) throw new Error('Esercizi mancanti');
contents.forEach((content, index) => writeFileSync(`${OUTPUT}/u${index + 1}.json`, JSON.stringify(content)));
SECTIONS.forEach((_, section) => {
  if (section === 0) return;
  const tests = units.filter((unit) => unit.section === section - 1).map((unit) => contents[unit.number - 1].lessons.at(-1).x);
  const x = Array.from({ length: PLACEMENT }, (_, index) => {
    const test = tests[Math.floor((index * tests.length) / PLACEMENT)];
    return test[(index * 3) % test.length];
  });
  writeFileSync(`${OUTPUT}/s${section + 1}.json`, JSON.stringify({ lessons: [{ x }] }));
});
writeFileSync(`${root}src/data/learn/outline.json`, `[\n${SECTIONS.map(({ level, topics }) => `  ${JSON.stringify({ level, topics })}`).join(',\n')}\n]\n`);
const exercises = contents.flatMap((content) => content.lessons).flatMap((lesson) => lesson.x ?? []).length;
console.log(`${contents.length} unità, ${contents.length * 10} lezioni, ${exercises} esercizi, ${matches.size} posizioni di partita verificate`);
