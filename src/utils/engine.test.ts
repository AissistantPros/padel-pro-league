import {
  calculateMarginBonus,
  calculateRoundRecordBonus,
  calculateHandicapUpsetBonus,
  calculateRegistrationOrderBonus,
  calculateEffectiveFinalMultiplier,
  getInitialCategoryScore,
  getCancellationPenaltyInfo,
  roundDecimal,
} from './tieBreakerEngine.ts';
import {
  splitPlayersIntoGroups,
  generateChelasPreliminaryRounds,
  generateRound3For16Players,
  generateDailyFinalRound,
} from './pairingEngine.ts';
import {
  calculateDailyPrelimStandings,
  calculateDailyFinalStandings,
  buildChampionshipIntelligence,
} from './intelligenceEngine.ts';
import type { Player, TournamentDay, TournamentConfig } from '../types/index.ts';

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string) {
  if (condition) {
    passed++;
    console.log(`  ✅ ${label}`);
  } else {
    failed++;
    console.error(`  ❌ FAIL: ${label}`);
  }
}

console.log('🍺🎾 --- VERIFICACIÓN DE MOTOR CHELAS OPEN PADEL TOUR ---\n');

// 1. Category initial seed scoring
console.log('1. Categorías iniciales (6ta–4ta Alta/Media/Baja):');
assert(getInitialCategoryScore('4ta', 'alta') === 9, '4ta Alta = 9');
assert(getInitialCategoryScore('4ta', 'baja') === 7, '4ta Baja = 7');
assert(getInitialCategoryScore('5ta', 'media') === 5, '5ta Media = 5');
assert(getInitialCategoryScore('6ta', 'baja') === 1, '6ta Baja = 1');

// 2. Margin bonus (6-1 or 7-0 => ±0.05)
console.log('\n2. Desempates por marcador abultado (6-1 / 7-0):');
assert(calculateMarginBonus(7, 0) === 0.05, 'Ganar 7-0 => +0.05');
assert(calculateMarginBonus(6, 1) === 0.05, 'Ganar 6-1 => +0.05');
assert(calculateMarginBonus(5, 2) === 0, 'Ganar 5-2 => 0');
assert(calculateMarginBonus(4, 3) === 0, 'Ganar 4-3 => 0');
assert(calculateMarginBonus(1, 6) === -0.05, 'Perder 1-6 => -0.05');
assert(calculateMarginBonus(0, 7) === -0.05, 'Perder 0-7 => -0.05');

// 3. Record bonus (3W=+0.05, 2W=+0.03, 1W=+0.01; 3L=-0.05, 2L=-0.03, 1L=-0.01)
console.log('\n3. Desempates por récord en 3 juegos iniciales:');
assert(calculateRoundRecordBonus(3, 3, 0) === 0.05, '3V-0D => +0.05');
assert(calculateRoundRecordBonus(2, 3, 1) === 0.02, '2V-1D => +0.03 - 0.01 = +0.02');
assert(calculateRoundRecordBonus(1, 3, 2) === -0.02, '1V-2D => +0.01 - 0.03 = -0.02');
assert(calculateRoundRecordBonus(0, 3, 3) === -0.05, '0V-3D => -0.05');

// 4. Handicap upset bonus (+0.002 / -0.001) & anti-sandbagging
console.log('\n4. Bono/castigo por diferencia de >= 2 puntos de Handicap:');
assert(calculateHandicapUpsetBonus(12, 15, true, false, false) === 0.002, 'Ganar con -3 handicap (calibrado) => +0.002');
assert(calculateHandicapUpsetBonus(12, 15, true, false, true) === 0, 'Ganar con -3 handicap (en calibración <2 fechas) => 0');
assert(calculateHandicapUpsetBonus(15, 12, false, true, false) === -0.001, 'Perder con +3 handicap (calibrado) => -0.001');
assert(calculateHandicapUpsetBonus(15, 14, false, true, false) === 0, 'Perder con +1 handicap (<2) => 0');

// 5. Registration order bonus (.0016 -> .0001)
console.log('\n5. Desempate por orden de registro (16 jugadores):');
assert(calculateRegistrationOrderBonus(1, 16) === 0.0016, '1° registrado => +0.0016');
assert(calculateRegistrationOrderBonus(2, 16) === 0.0015, '2° registrado => +0.0015');
assert(calculateRegistrationOrderBonus(16, 16) === 0.0001, '16° registrado => +0.0001');

// 6. Group Split & Newcomer anti-sandbagging (Date 3+)
console.log('\n6. División Grupo Alto / Bajo y regla de jugador nuevo en Fecha 3+:');
const players16: Player[] = Array.from({ length: 16 }, (_, i) => ({
  id: `p_${i + 1}`,
  name: `Jugador ${i + 1}`,
  category: i < 5 ? '4ta' : i < 11 ? '5ta' : '6ta',
  subLevel: i % 3 === 0 ? 'alta' : i % 3 === 1 ? 'media' : 'baja',
  initialCategoryScore: getInitialCategoryScore(
    i < 5 ? '4ta' : i < 11 ? '5ta' : '6ta',
    i % 3 === 0 ? 'alta' : i % 3 === 1 ? 'media' : 'baja'
  ),
  registeredAt: '2026-12-01',
  isActive: true,
}));

const hMap = new Map<string, number>();
const priorMap = new Map<string, number>();
const regMap = new Map<string, number>();
players16.forEach((p, idx) => {
  // Make p_1 a newcomer (0 prior days, even though declared 4ta Alta!)
  if (idx === 0) {
    hMap.set(p.id, 0);
    priorMap.set(p.id, 0);
  } else {
    hMap.set(p.id, 25 - idx); // p_2 = 24, ..., p_16 = 10
    priorMap.set(p.id, 3);
  }
  regMap.set(p.id, idx + 1);
});

const splitDate3 = splitPlayersIntoGroups(players16, {
  isCalibrationDay: false,
  handicapMap: hMap,
  priorDaysMap: priorMap,
  registrationOrderMap: regMap,
});
assert(splitDate3.highGroup.length === 8 && splitDate3.lowGroup.length === 8, 'Mitad exacta: 8 Alto y 8 Bajo');
assert(
  splitDate3.lowGroup[splitDate3.lowGroup.length - 1].id === 'p_1',
  'Jugador nuevo (4ta Alta, 0 fechas) entra exactamente como #16 en Grupo Bajo'
);

// 7. 16-Player Rounds 1, 2, Dynamic Round 3 & Finals with Multipliers + Anti-Sandbagging
console.log('\n7. Ciclo completo 16 jugadores (R1, R2, R3 dinámico, Finales con 0.7/1.3 y 0.6/1.4):');
const r12 = generateChelasPreliminaryRounds('d3', splitDate3.highGroup, splitDate3.lowGroup, hMap);
assert(r12.length === 2, '16 jugadores genera R1 y R2 primero (R3 dinámico)');
assert(r12[0].matches.length === 4 && r12[1].matches.length === 4, '4 pistas en R1 y 4 pistas en R2');

// Simulate R1 & R2 completed
r12.forEach(r => {
  r.matches.forEach(m => {
    m.score = { scoreA: 5, scoreB: 2, completed: true, winner: 'teamA' };
  });
  r.isCompleted = true;
});

const dayContext = {
  checkedInPlayerIds: players16.map(p => p.id),
  highGroupPlayerIds: splitDate3.highGroup.map(p => p.id),
  lowGroupPlayerIds: splitDate3.lowGroup.map(p => p.id),
  playerHandicapSnapshot: Object.fromEntries(hMap),
  playerPriorDaysSnapshot: Object.fromEntries(priorMap),
};

const stAfterR2 = calculateDailyPrelimStandings(players16, [...r12[0].matches, ...r12[1].matches], dayContext);
const r3 = generateRound3For16Players('d3', r12[0], stAfterR2, players16, hMap);
assert(r3.matches.length === 4, 'R3 dinámico genera 4 pistas (Alto Top/Resto, Bajo Top/Resto)');

r3.matches.forEach(m => {
  m.score = { scoreA: 6, scoreB: 1, completed: true, winner: 'teamA' };
});
r3.isCompleted = true;

const stAfterR3 = calculateDailyPrelimStandings(
  players16,
  [...r12[0].matches, ...r12[1].matches, ...r3.matches],
  dayContext
);

const finals = generateDailyFinalRound('d3', stAfterR3, undefined, {
  highGroupPlayerIds: splitDate3.highGroup.map(p => p.id),
  lowGroupPlayerIds: splitDate3.lowGroup.map(p => p.id),
  players: players16,
  handicapMap: hMap,
});

assert(finals.matches.length === 4, 'Finales de 16 jugadores genera 4 partidos');
assert(finals.matches[0].multiplierA === 1.0 && finals.matches[0].multiplierB === 1.0, 'Final Alto: 1.0x vs 1.0x');
assert(finals.matches[1].multiplierA === 0.7 && finals.matches[1].multiplierB === 1.3, 'Cruce 3° Alto vs 2° Bajo: 0.7x vs 1.3x');
assert(finals.matches[2].multiplierA === 0.6 && finals.matches[2].multiplierB === 1.4, 'Cruce 4° Alto vs 1° Bajo: 0.6x vs 1.4x');
assert(finals.matches[3].multiplierA === 1.0 && finals.matches[3].multiplierB === 1.0, 'Final Bajo: 1.0x vs 1.0x');

// Test exact numerical example from Esteban:
// 4° Alto (0.6x) vs 1° Bajo (1.4x): 4° Alto loses 3-4 -> Alto gets 3*0.6 = 1.8; Bajo gets 4*1.4 = 5.6
// And if 4° Alto wins 7-0 -> Alto gets 7*0.6 = 4.2; if 4° Alto wins 4-3 -> 4*0.6 = 2.4
assert(roundDecimal(7 * 0.6) === 4.2, 'Ejemplo Esteban: 4° Alto gana 7-0 => 4.2 pts');
assert(roundDecimal(4 * 0.6) === 2.4, 'Ejemplo Esteban: 4° Alto gana 4-3 => 2.4 pts');
assert(roundDecimal(4 * 1.4) === 5.6, 'Ejemplo Esteban: 1° Bajo gana 4-3 => 5.6 pts');

// Anti-sandbagging partner asymmetry check:
assert(
  calculateEffectiveFinalMultiplier(1.4, true) === 1.0 && calculateEffectiveFinalMultiplier(1.4, false) === 1.4,
  'Anti-sandbagging: jugador nuevo en 1° Bajo suma 1.0x, su pareja calibrada suma 1.4x'
);

// 8. 12-Player exact format verification
console.log('\n8. Modalidad 12 jugadores (3 pistas):');
const p12 = players16.slice(0, 12);
const r12Mode = generateChelasPreliminaryRounds('d12', p12.slice(0, 6), p12.slice(6, 12), hMap);
assert(r12Mode.length === 3, '12 jugadores genera las 3 rondas fijas');
assert(
  r12Mode[0].matches[0].teamA.player1Id === 'p_1' && r12Mode[0].matches[0].teamA.player2Id === 'p_4',
  '12p R1 Pista 1: 1+4 vs 2+3'
);
assert(
  r12Mode[2].matches[2].teamA.player1Id === 'p_9' && r12Mode[2].matches[2].teamA.player2Id === 'p_11',
  '12p R3 Pista 3: 9+11 vs 10+12'
);

// 9. Cancellation Penalties (-2, -5, -10)
console.log('\n9. Multas por cancelación / No-Show:');
const pen1Day = getCancellationPenaltyInfo('2026-12-20', '20:00', new Date(2026, 11, 19, 15, 0));
const penSameDay = getCancellationPenaltyInfo('2026-12-20', '20:00', new Date(2026, 11, 20, 14, 0));
const pen2Hours = getCancellationPenaltyInfo('2026-12-20', '20:00', new Date(2026, 11, 20, 18, 30));
assert(pen1Day?.pointsDeducted === 2, 'Cancelar 1 día antes => -2 pts');
assert(penSameDay?.pointsDeducted === 5, 'Cancelar mismo día => -5 pts');
assert(pen2Hours?.pointsDeducted === 10, 'Cancelar ≤2h antes / No-Show => -10 pts');

// 10. Championship Intelligence & Penalty deduction
finals.matches.forEach(m => {
  m.score = { scoreA: 4, scoreB: 3, completed: true, winner: 'teamA' };
});
finals.isCompleted = true;
const finalDaySt = calculateDailyFinalStandings(stAfterR3, finals.matches, dayContext);
const mockDay: TournamentDay = {
  id: 'd3',
  name: 'Tercera Fecha',
  date: '2026-12-20',
  status: 'completed',
  checkedInPlayerIds: players16.map(p => p.id),
  highGroupPlayerIds: splitDate3.highGroup.map(p => p.id),
  lowGroupPlayerIds: splitDate3.lowGroup.map(p => p.id),
  playerHandicapSnapshot: Object.fromEntries(hMap),
  playerPriorDaysSnapshot: Object.fromEntries(priorMap),
  penalties: [
    {
      id: 'pen_1',
      playerId: 'p_2',
      playerName: 'Jugador 2',
      dayId: 'd3',
      dayName: 'Tercera Fecha',
      date: '2026-12-20',
      type: 'same_day',
      pointsDeducted: 5,
      reason: 'Cancelación mismo día',
      createdAt: '2026-12-20T12:00:00Z',
    },
  ],
  rounds: [...r12, r3, finals],
  prelimStandings: stAfterR3,
  finalStandings: finalDaySt,
  createdAt: '2026-12-20T18:00:00Z',
};

const mockConfig: TournamentConfig = {
  tournamentName: 'Chelas Open Padel Tour',
  editionNumber: 1,
  editionName: 'Temporada 1',
  courtNames: ['Pista 1', 'Pista 2', 'Pista 3', 'Pista 4'],
  adminPin: 'CHELA',
  superAdminPin: 'EST99',
  rankingSystem: 'total_points',
  bayesianFactorK: 4,
  attendanceBonusPoints: 0.5,
  tieBreakMaxPoints: 10,
};

const intel = buildChampionshipIntelligence(players16, [mockDay], mockConfig);
const p2Intel = intel.find(s => s.playerId === 'p_2')!;
const p2DayScore = finalDaySt.find(s => s.playerId === 'p_2')!.totalDailyScore;
assert(p2Intel.totalPenaltyPoints === 5, 'Penalización de -5 pts registrada para p_2');
assert(
  roundDecimal(p2Intel.totalChampionshipPoints) === roundDecimal(p2DayScore - 5),
  'Total campeonato descuenta penalización (-5 pts) pero Handicap conserva rendimiento en cancha'
);
assert(
  roundDecimal(p2Intel.handicap) === roundDecimal(p2DayScore),
  'Handicap = promedio de puntos en cancha por fecha jugada (sin distorsión por multa)'
);

console.log(`\n📊 RESULTADO: ${passed} pruebas aprobadas, ${failed} fallidas.`);
if (failed > 0) {
  process.exit(1);
}
