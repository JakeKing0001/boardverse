/**
 * Programma del corso: sette sezioni, ognuna con un livello di arrivo. Un argomento che torna
 * più avanti ha esercizi nuovi e più difficili. `band` è la difficoltà dei problemi Lichess.
 */
const list = (text) => text.trim().split(/\s+/);

export const SECTIONS = [
  { level: 200, band: [399, 650], maxMoves: 1, topics: list('pieces capture defend check mate first') },
  {
    level: 500, band: [450, 850], maxMoves: 2, topics: list(`
      values hanging forkN openPrinciples backRank pin mateQ skewer promotion forkQ exchanges discovered mateR
      kingSafety forkP pawnRace sacrifice battery defense backward development active mateIn2 basicMates mix`),
  },
  {
    level: 800, band: [700, 1050], maxMoves: 3, topics: list(`
      forkN capDefender openFile pinBreak mateIn2 discCheck opposition forcing bishopPower skewer castledKing knightPower
      passedPawn pin smothered queenPower trapped pawnPower doubleCheck rookEnding traps deflection mateN mix`),
  },
  {
    level: 1000, band: [950, 1200], maxMoves: 3, topics: list(`
      deflection nets attraction defense mateB intermezzo zugzwang sacrifice kingActive interference forkQ castledKing
      opposition capDefender mateIn3 xray rookPower quiet queenEnding forkP backRank basicMates comeback mix`),
  },
  {
    level: 1100, band: [1100, 1300], maxMoves: 3, topics: list(`
      mateN discCheck pawnRace mateR seventh sacrifice mateBR opposition trade mateQ battery zugzwang mateRN passedPawn
      forkN mateBB clearance active castledKing interference kingActive mateB rookEnding mix`),
  },
  {
    level: 1200, band: [1200, 1450], maxMoves: 4, topics: list(`
      defense discovered nets knightPower rookEnding sacrifice mateIn2 queenPower deflection bishopEnding exchanges castledKing
      development attraction rookPower pawnRace mateIn3 clearance seventh comeback mix forkQ kingActive knightEnding
      doubleCheck trapped queenEnding openFile pin smothered bishopPower intermezzo zugzwang mateRN capDefender mix
      skewer passedPawn mateBR traps xray kingSafety queenRookEnding combination advantage quiet mateIn3 mix`),
  },
  {
    level: 1500, band: [1400, 1700], maxMoves: 5, topics: list(`
      combination discovered rookEnding quiet attraction nets knightEnding sacrifice pawnPower mateIn3 trapped queenRookEnding
      advantage deflection opposition castledKing clearance knightPower mateIn4 defense bishopEnding interference pawnRace mix
      openPrinciples forkN doubleCheck queenEnding comeback mateIn3 capDefender passedPawn rookPower intermezzo zugzwang mix
      pin bishopPower combination knightEnding xray mateIn4 rookEnding trade sacrifice opposition advantage mix`),
  },
];

/** Tutte le unità in ordine: numero, sezione, argomento e quante volte l'argomento è già comparso. */
export function listUnits() {
  const seen = {};
  let number = 0;
  return SECTIONS.flatMap((section, sectionIndex) => section.topics.map((topic) => {
    number += 1;
    seen[topic] = (seen[topic] ?? 0) + 1;
    return { number, section: sectionIndex, topic, round: seen[topic] };
  }));
}
