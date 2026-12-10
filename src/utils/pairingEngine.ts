import type { Player, Match, DailyRound, DailyPlayerStanding } from '../types/index.ts';
import { getInitialCategoryScore, roundDecimal } from './tieBreakerEngine.ts';

export interface PlayerRankedSeed {
  player: Player;
  rank: number;
  score: number;
}

const DEFAULT_COURT_NAMES = [
  'Pista 1',
  'Pista 2',
  'Pista 3',
  'Pista 4',
  'Pista 5',
  'Pista 6',
];

export function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export interface GroupSplitResult {
  orderedPlayers: Player[];
  highGroup: Player[];
  lowGroup: Player[];
}

/**
 * Splits participating players into Grupo Alto (top half) and Grupo Bajo (bottom half):
 * - On the tournament's first 2 calibration matchdays (isCalibrationDay = true):
 *   Ranked by initial registration questionnaire (4ta Alta -> 6ta Baja), with Day 1 handicap as secondary sort if available.
 * - From matchday 3 onwards (isCalibrationDay = false):
 *   Players with >= 1 prior matchday are ranked strictly by Handicap (average points per matchday, with full decimals).
 *   New players (0 prior matchdays) are ALWAYS placed at the very bottom (anti-sandbagging rule).
 */
export function splitPlayersIntoGroups(
  players: Player[],
  options: {
    isCalibrationDay: boolean;
    handicapMap: Map<string, number>;
    priorDaysMap: Map<string, number>;
    registrationOrderMap: Map<string, number>;
  }
): GroupSplitResult {
  const { isCalibrationDay, handicapMap, priorDaysMap, registrationOrderMap } = options;

  const sorted = [...players].sort((a, b) => {
    const priorA = priorDaysMap.get(a.id) ?? 0;
    const priorB = priorDaysMap.get(b.id) ?? 0;
    const hA = handicapMap.get(a.id) ?? 0;
    const hB = handicapMap.get(b.id) ?? 0;
    const regA = registrationOrderMap.get(a.id) ?? 999;
    const regB = registrationOrderMap.get(b.id) ?? 999;
    const catA = a.initialCategoryScore ?? getInitialCategoryScore(a.category, a.subLevel);
    const catB = b.initialCategoryScore ?? getInitialCategoryScore(b.category, b.subLevel);

    if (isCalibrationDay) {
      // Dates 1 & 2: separate by registration questionnaire category/sub-level
      if (catB !== catA) return catB - catA;
      if (hB !== hA) return hB - hA;
      return regA - regB;
    }

    // Date 3+: newcomers (0 prior matchdays) go strictly to the bottom of the table
    const isNewA = priorA === 0;
    const isNewB = priorB === 0;
    if (isNewA !== isNewB) {
      return isNewA ? 1 : -1;
    }

    if (isNewA && isNewB) {
      // Both newcomers: order by registration order
      return regA - regB;
    }

    // Both have played at least 1 matchday: sort by Handicap (average points per day, including all decimals)
    if (hB !== hA) return hB - hA;
    return regA - regB;
  });

  const half = Math.floor(sorted.length / 2);
  return {
    orderedPlayers: sorted,
    highGroup: sorted.slice(0, half),
    lowGroup: sorted.slice(half),
  };
}

function makeMatch(params: {
  id: string;
  dayId: string;
  roundNumber: number;
  courtNumber: number;
  courtNames: string[];
  matchType: 'preliminary' | 'daily_final';
  group: 'high' | 'low' | 'crossover';
  teamA: [Player, Player];
  teamB: [Player, Player];
  handicapMap?: Map<string, number>;
  finalCategory?: Match['finalCategory'];
  finalLabel?: string;
  multiplierA?: number;
  multiplierB?: number;
}): Match {
  const {
    id,
    dayId,
    roundNumber,
    courtNumber,
    courtNames,
    matchType,
    group,
    teamA,
    teamB,
    handicapMap,
    finalCategory,
    finalLabel,
    multiplierA,
    multiplierB,
  } = params;

  const hA1 = handicapMap?.get(teamA[0].id) ?? 0;
  const hA2 = handicapMap?.get(teamA[1].id) ?? 0;
  const hB1 = handicapMap?.get(teamB[0].id) ?? 0;
  const hB2 = handicapMap?.get(teamB[1].id) ?? 0;

  return {
    id,
    dayId,
    roundNumber,
    courtNumber,
    courtName: courtNames[(courtNumber - 1) % courtNames.length] || `Pista ${courtNumber}`,
    matchType,
    group,
    finalCategory,
    finalLabel,
    multiplierA: multiplierA ?? 1.0,
    multiplierB: multiplierB ?? 1.0,
    teamAHandicap: hA1 > 0 && hA2 > 0 ? roundDecimal((hA1 + hA2) / 2) : 0,
    teamBHandicap: hB1 > 0 && hB2 > 0 ? roundDecimal((hB1 + hB2) / 2) : 0,
    teamA: {
      player1Id: teamA[0].id,
      player1Name: teamA[0].name,
      player2Id: teamA[1].id,
      player2Name: teamA[1].name,
    },
    teamB: {
      player1Id: teamB[0].id,
      player1Name: teamB[0].name,
      player2Id: teamB[1].id,
      player2Name: teamB[1].name,
    },
    score: {
      scoreA: 0,
      scoreB: 0,
      completed: false,
    },
    createdAt: new Date().toISOString(),
  };
}

/**
 * Generates initial preliminary rounds for Chelas Open Padel Tour:
 * - 16 players (4 courts: 2 Grupo Alto + 2 Grupo Bajo):
 *   Generates Round 1 & Round 2 immediately (same court, all 4 players swap partners in R2).
 *   Round 3 is generated dynamically once R1 & R2 finish via `generateRound3For16Players`.
 * - 12 players (3 courts):
 *   Generates exact 3-round rotation specified for 12 players:
 *     R1: (1+4 vs 2+3), (5+8 vs 6+7), (9+12 vs 10+11)
 *     R2: (1+3 vs 2+4), (5+7 vs 6+8), (9+10 vs 12+11)
 *     R3: (1+2 vs 3+4), (5+6 vs 7+8), (9+11 vs 10+12)
 * - 8 players (2 courts: 1 Grupo Alto + 1 Grupo Bajo):
 *   Generates all 3 internal rounds per court.
 * - 24 players (6 courts: 3 Grupo Alto + 3 Grupo Bajo):
 *   Generates R1 & R2 per court (R3 crosses top/bottom across the 3 courts of each group).
 */
export function generateChelasPreliminaryRounds(
  dayId: string,
  highGroup: Player[],
  lowGroup: Player[],
  handicapMap: Map<string, number>,
  courtNames: string[] = DEFAULT_COURT_NAMES
): DailyRound[] {
  const total = highGroup.length + lowGroup.length;
  const all = [...highGroup, ...lowGroup];

  if (![8, 12, 16, 24].includes(total)) {
    throw new Error(
      `Chelas Open Padel Tour soporta jornadas de 8, 12, 16 o 24 jugadores. Actual: ${total}`
    );
  }

  // =========================================================================
  // CASE 1: 16 PLAYERS (4 COURTS: 2 ALTO + 2 BAJO) -> R1 & R2 now, R3 dynamic
  // =========================================================================
  if (total === 16) {
    // Balanced serpentine courts inside Grupo Alto (0..7) and Grupo Bajo (0..7)
    // Court 1 (Alto A): seeds 1, 4, 5, 8 -> [0, 3, 4, 7]
    // Court 2 (Alto B): seeds 2, 3, 6, 7 -> [1, 2, 5, 6]
    const c1 = [highGroup[0], highGroup[3], highGroup[4], highGroup[7]];
    const c2 = [highGroup[1], highGroup[2], highGroup[5], highGroup[6]];
    const c3 = [lowGroup[0], lowGroup[3], lowGroup[4], lowGroup[7]];
    const c4 = [lowGroup[1], lowGroup[2], lowGroup[5], lowGroup[6]];

    // Round 1: Balanced pair (0+3 vs 1+2 inside each court, i.e. 1+8 vs 4+5)
    const r1Matches: Match[] = [
      makeMatch({ id: `${dayId}_r1_m1`, dayId, roundNumber: 1, courtNumber: 1, courtNames, matchType: 'preliminary', group: 'high', teamA: [c1[0], c1[3]], teamB: [c1[1], c1[2]], handicapMap }),
      makeMatch({ id: `${dayId}_r1_m2`, dayId, roundNumber: 1, courtNumber: 2, courtNames, matchType: 'preliminary', group: 'high', teamA: [c2[0], c2[3]], teamB: [c2[1], c2[2]], handicapMap }),
      makeMatch({ id: `${dayId}_r1_m3`, dayId, roundNumber: 1, courtNumber: 3, courtNames, matchType: 'preliminary', group: 'low', teamA: [c3[0], c3[3]], teamB: [c3[1], c3[2]], handicapMap }),
      makeMatch({ id: `${dayId}_r1_m4`, dayId, roundNumber: 1, courtNumber: 4, courtNames, matchType: 'preliminary', group: 'low', teamA: [c4[0], c4[3]], teamB: [c4[1], c4[2]], handicapMap }),
    ];

    // Round 2: Same court, everyone switches partner (0+2 vs 1+3, i.e. Pedro+José vs Juan+Pablo)
    const r2Matches: Match[] = [
      makeMatch({ id: `${dayId}_r2_m1`, dayId, roundNumber: 2, courtNumber: 1, courtNames, matchType: 'preliminary', group: 'high', teamA: [c1[0], c1[2]], teamB: [c1[1], c1[3]], handicapMap }),
      makeMatch({ id: `${dayId}_r2_m2`, dayId, roundNumber: 2, courtNumber: 2, courtNames, matchType: 'preliminary', group: 'high', teamA: [c2[0], c2[2]], teamB: [c2[1], c2[3]], handicapMap }),
      makeMatch({ id: `${dayId}_r2_m3`, dayId, roundNumber: 2, courtNumber: 3, courtNames, matchType: 'preliminary', group: 'low', teamA: [c3[0], c3[2]], teamB: [c3[1], c3[3]], handicapMap }),
      makeMatch({ id: `${dayId}_r2_m4`, dayId, roundNumber: 2, courtNumber: 4, courtNames, matchType: 'preliminary', group: 'low', teamA: [c4[0], c4[2]], teamB: [c4[1], c4[3]], handicapMap }),
    ];

    return [
      { roundNumber: 1, name: 'Juego 1 • Grupos Alto y Bajo', matches: r1Matches, isCompleted: false },
      { roundNumber: 2, name: 'Juego 2 • Cambio de Parejas', matches: r2Matches, isCompleted: false },
    ];
  }

  // =========================================================================
  // CASE 2: 12 PLAYERS (3 COURTS: Exact 3-round sumatoria format)
  // =========================================================================
  if (total === 12) {
    const p = all; // 0..11 (1..12)

    const r1Matches: Match[] = [
      makeMatch({ id: `${dayId}_r1_m1`, dayId, roundNumber: 1, courtNumber: 1, courtNames, matchType: 'preliminary', group: 'high', teamA: [p[0], p[3]], teamB: [p[1], p[2]], handicapMap }),
      makeMatch({ id: `${dayId}_r1_m2`, dayId, roundNumber: 1, courtNumber: 2, courtNames, matchType: 'preliminary', group: 'crossover', teamA: [p[4], p[7]], teamB: [p[5], p[6]], handicapMap }),
      makeMatch({ id: `${dayId}_r1_m3`, dayId, roundNumber: 1, courtNumber: 3, courtNames, matchType: 'preliminary', group: 'low', teamA: [p[8], p[11]], teamB: [p[9], p[10]], handicapMap }),
    ];

    const r2Matches: Match[] = [
      makeMatch({ id: `${dayId}_r2_m1`, dayId, roundNumber: 2, courtNumber: 1, courtNames, matchType: 'preliminary', group: 'high', teamA: [p[0], p[2]], teamB: [p[1], p[3]], handicapMap }),
      makeMatch({ id: `${dayId}_r2_m2`, dayId, roundNumber: 2, courtNumber: 2, courtNames, matchType: 'preliminary', group: 'crossover', teamA: [p[4], p[6]], teamB: [p[5], p[7]], handicapMap }),
      makeMatch({ id: `${dayId}_r2_m3`, dayId, roundNumber: 2, courtNumber: 3, courtNames, matchType: 'preliminary', group: 'low', teamA: [p[8], p[9]], teamB: [p[11], p[10]], handicapMap }),
    ];

    const r3Matches: Match[] = [
      makeMatch({ id: `${dayId}_r3_m1`, dayId, roundNumber: 3, courtNumber: 1, courtNames, matchType: 'preliminary', group: 'high', teamA: [p[0], p[1]], teamB: [p[2], p[3]], handicapMap }),
      makeMatch({ id: `${dayId}_r3_m2`, dayId, roundNumber: 3, courtNumber: 2, courtNames, matchType: 'preliminary', group: 'crossover', teamA: [p[4], p[5]], teamB: [p[6], p[7]], handicapMap }),
      makeMatch({ id: `${dayId}_r3_m3`, dayId, roundNumber: 3, courtNumber: 3, courtNames, matchType: 'preliminary', group: 'low', teamA: [p[8], p[10]], teamB: [p[9], p[11]], handicapMap }),
    ];

    return [
      { roundNumber: 1, name: 'Juego 1 • Modalidad 12 Jugadores', matches: r1Matches, isCompleted: false },
      { roundNumber: 2, name: 'Juego 2 • Modalidad 12 Jugadores', matches: r2Matches, isCompleted: false },
      { roundNumber: 3, name: 'Juego 3 • Modalidad 12 Jugadores', matches: r3Matches, isCompleted: false },
    ];
  }

  // =========================================================================
  // CASE 3: 8 PLAYERS (2 COURTS: 4 ALTO + 4 BAJO)
  // =========================================================================
  if (total === 8) {
    const h = highGroup;
    const l = lowGroup;

    const r1Matches: Match[] = [
      makeMatch({ id: `${dayId}_r1_m1`, dayId, roundNumber: 1, courtNumber: 1, courtNames, matchType: 'preliminary', group: 'high', teamA: [h[0], h[3]], teamB: [h[1], h[2]], handicapMap }),
      makeMatch({ id: `${dayId}_r1_m2`, dayId, roundNumber: 1, courtNumber: 2, courtNames, matchType: 'preliminary', group: 'low', teamA: [l[0], l[3]], teamB: [l[1], l[2]], handicapMap }),
    ];

    const r2Matches: Match[] = [
      makeMatch({ id: `${dayId}_r2_m1`, dayId, roundNumber: 2, courtNumber: 1, courtNames, matchType: 'preliminary', group: 'high', teamA: [h[0], h[2]], teamB: [h[1], h[3]], handicapMap }),
      makeMatch({ id: `${dayId}_r2_m2`, dayId, roundNumber: 2, courtNumber: 2, courtNames, matchType: 'preliminary', group: 'low', teamA: [l[0], l[2]], teamB: [l[1], l[3]], handicapMap }),
    ];

    const r3Matches: Match[] = [
      makeMatch({ id: `${dayId}_r3_m1`, dayId, roundNumber: 3, courtNumber: 1, courtNames, matchType: 'preliminary', group: 'high', teamA: [h[0], h[1]], teamB: [h[2], h[3]], handicapMap }),
      makeMatch({ id: `${dayId}_r3_m2`, dayId, roundNumber: 3, courtNumber: 2, courtNames, matchType: 'preliminary', group: 'low', teamA: [l[0], l[1]], teamB: [l[2], l[3]], handicapMap }),
    ];

    return [
      { roundNumber: 1, name: 'Juego 1 • Grupos Alto y Bajo', matches: r1Matches, isCompleted: false },
      { roundNumber: 2, name: 'Juego 2 • Cambio de Parejas', matches: r2Matches, isCompleted: false },
      { roundNumber: 3, name: 'Juego 3 • Definición de Grupo', matches: r3Matches, isCompleted: false },
    ];
  }

  // =========================================================================
  // CASE 4: 24 PLAYERS (6 COURTS: 12 ALTO + 12 BAJO)
  // =========================================================================
  const hCourts = [
    [highGroup[0], highGroup[5], highGroup[6], highGroup[11]],
    [highGroup[1], highGroup[4], highGroup[7], highGroup[10]],
    [highGroup[2], highGroup[3], highGroup[8], highGroup[9]],
  ];
  const lCourts = [
    [lowGroup[0], lowGroup[5], lowGroup[6], lowGroup[11]],
    [lowGroup[1], lowGroup[4], lowGroup[7], lowGroup[10]],
    [lowGroup[2], lowGroup[3], lowGroup[8], lowGroup[9]],
  ];

  const r1Matches: Match[] = [
    ...hCourts.map((c, idx) =>
      makeMatch({ id: `${dayId}_r1_m${idx + 1}`, dayId, roundNumber: 1, courtNumber: idx + 1, courtNames, matchType: 'preliminary', group: 'high', teamA: [c[0], c[3]], teamB: [c[1], c[2]], handicapMap })
    ),
    ...lCourts.map((c, idx) =>
      makeMatch({ id: `${dayId}_r1_m${idx + 4}`, dayId, roundNumber: 1, courtNumber: idx + 4, courtNames, matchType: 'preliminary', group: 'low', teamA: [c[0], c[3]], teamB: [c[1], c[2]], handicapMap })
    ),
  ];

  const r2Matches: Match[] = [
    ...hCourts.map((c, idx) =>
      makeMatch({ id: `${dayId}_r2_m${idx + 1}`, dayId, roundNumber: 2, courtNumber: idx + 1, courtNames, matchType: 'preliminary', group: 'high', teamA: [c[0], c[2]], teamB: [c[1], c[3]], handicapMap })
    ),
    ...lCourts.map((c, idx) =>
      makeMatch({ id: `${dayId}_r2_m${idx + 4}`, dayId, roundNumber: 2, courtNumber: idx + 4, courtNames, matchType: 'preliminary', group: 'low', teamA: [c[0], c[2]], teamB: [c[1], c[3]], handicapMap })
    ),
  ];

  const r3Matches: Match[] = [
    ...hCourts.map((c, idx) =>
      makeMatch({ id: `${dayId}_r3_m${idx + 1}`, dayId, roundNumber: 3, courtNumber: idx + 1, courtNames, matchType: 'preliminary', group: 'high', teamA: [c[0], c[1]], teamB: [c[2], c[3]], handicapMap })
    ),
    ...lCourts.map((c, idx) =>
      makeMatch({ id: `${dayId}_r3_m${idx + 4}`, dayId, roundNumber: 3, courtNumber: idx + 4, courtNames, matchType: 'preliminary', group: 'low', teamA: [c[0], c[1]], teamB: [c[2], c[3]], handicapMap })
    ),
  ];

  return [
    { roundNumber: 1, name: 'Juego 1 • 6 Pistas (Alto y Bajo)', matches: r1Matches, isCompleted: false },
    { roundNumber: 2, name: 'Juego 2 • Cambio de Parejas', matches: r2Matches, isCompleted: false },
    { roundNumber: 3, name: 'Juego 3 • Cierre Preliminar', matches: r3Matches, isCompleted: false },
  ];
}

/**
 * Dynamically generates Round 3 for 16 players based on each court's cumulative points after Rounds 1 & 2:
 * - Pista 1 (Alto Top): Top 2 of Court 1 vs Top 2 of Court 2 (even if partners repeat)
 * - Pista 2 (Alto Resto): From the 4 remaining players of Alto (Bottom 2 of C1 + Bottom 2 of C2),
 *                         Top 2 highest scores (3rd Alto pair) vs Bottom 2 lowest scores (4th Alto pair)
 * - Pista 3 (Bajo Top): Top 2 of Court 3 vs Top 2 of Court 4
 * - Pista 4 (Bajo Resto): From the 4 remaining players of Bajo (Bottom 2 of C3 + Bottom 2 of C4),
 *                         Top 2 highest scores vs Bottom 2 lowest scores
 */
export function generateRound3For16Players(
  dayId: string,
  round1: DailyRound,
  standingsAfterR2: DailyPlayerStanding[],
  players: Player[],
  handicapMap: Map<string, number>,
  courtNames: string[] = DEFAULT_COURT_NAMES
): DailyRound {
  const playerMap = new Map(players.map(p => [p.id, p]));
  const standingMap = new Map(standingsAfterR2.map(s => [s.playerId, s]));

  const sortIdsByR2Score = (ids: string[]): Player[] => {
    return [...ids]
      .sort((a, b) => {
        const sA = standingMap.get(a);
        const sB = standingMap.get(b);
        const scoreA = sA?.prelimTotalScore ?? 0;
        const scoreB = sB?.prelimTotalScore ?? 0;
        if (scoreB !== scoreA) return scoreB - scoreA;
        const gA = sA?.gamesWon ?? 0;
        const gB = sB?.gamesWon ?? 0;
        if (gB !== gA) return gB - gA;
        return (sB?.gameDiff ?? 0) - (sA?.gameDiff ?? 0);
      })
      .map(id => playerMap.get(id)!)
      .filter(Boolean);
  };

  const getCourtPlayerIds = (courtNum: number): string[] => {
    const m = round1.matches.find(match => match.courtNumber === courtNum);
    if (!m) return [];
    return [m.teamA.player1Id, m.teamA.player2Id, m.teamB.player1Id, m.teamB.player2Id];
  };

  const c1Ranked = sortIdsByR2Score(getCourtPlayerIds(1));
  const c2Ranked = sortIdsByR2Score(getCourtPlayerIds(2));
  const c3Ranked = sortIdsByR2Score(getCourtPlayerIds(3));
  const c4Ranked = sortIdsByR2Score(getCourtPlayerIds(4));

  // Alto remaining 4 players ranked by score: top 2 = 3rd pair, bottom 2 = 4th pair
  const altoRestoRanked = sortIdsByR2Score([
    c1Ranked[2].id,
    c1Ranked[3].id,
    c2Ranked[2].id,
    c2Ranked[3].id,
  ]);

  // Bajo remaining 4 players ranked by score: top 2 = 3rd pair, bottom 2 = 4th pair
  const bajoRestoRanked = sortIdsByR2Score([
    c3Ranked[2].id,
    c3Ranked[3].id,
    c4Ranked[2].id,
    c4Ranked[3].id,
  ]);

  const matches: Match[] = [
    makeMatch({
      id: `${dayId}_r3_m1`,
      dayId,
      roundNumber: 3,
      courtNumber: 1,
      courtNames,
      matchType: 'preliminary',
      group: 'high',
      finalLabel: 'Grupo Alto • #1 Pista 1 vs #1 Pista 2',
      teamA: [c1Ranked[0], c1Ranked[1]],
      teamB: [c2Ranked[0], c2Ranked[1]],
      handicapMap,
    }),
    makeMatch({
      id: `${dayId}_r3_m2`,
      dayId,
      roundNumber: 3,
      courtNumber: 2,
      courtNames,
      matchType: 'preliminary',
      group: 'high',
      finalLabel: 'Grupo Alto • 3° vs 4° Pareja',
      teamA: [altoRestoRanked[0], altoRestoRanked[1]],
      teamB: [altoRestoRanked[2], altoRestoRanked[3]],
      handicapMap,
    }),
    makeMatch({
      id: `${dayId}_r3_m3`,
      dayId,
      roundNumber: 3,
      courtNumber: 3,
      courtNames,
      matchType: 'preliminary',
      group: 'low',
      finalLabel: 'Grupo Bajo • #1 Pista 3 vs #1 Pista 4',
      teamA: [c3Ranked[0], c3Ranked[1]],
      teamB: [c4Ranked[0], c4Ranked[1]],
      handicapMap,
    }),
    makeMatch({
      id: `${dayId}_r3_m4`,
      dayId,
      roundNumber: 3,
      courtNumber: 4,
      courtNames,
      matchType: 'preliminary',
      group: 'low',
      finalLabel: 'Grupo Bajo • 3° vs 4° Pareja',
      teamA: [bajoRestoRanked[0], bajoRestoRanked[1]],
      teamB: [bajoRestoRanked[2], bajoRestoRanked[3]],
      handicapMap,
    }),
  ];

  return {
    roundNumber: 3,
    name: 'Juego 3 • Cruce de Pistas por Puntos',
    matches,
    isCompleted: false,
  };
}

/**
 * Generates Round 4 (Daily Finals) according to Chelas Open Padel Tour rules:
 *
 * 16 Players (8 Alto, 8 Bajo):
 *   Pista 1 (Final Grupo Alto 1°-2°): Alto #1 + #4 vs Alto #2 + #3  (1.0x vs 1.0x)
 *   Pista 2 (Cruce 3° Alto vs 2° Bajo): Alto #5 + #6 vs Bajo #3 + #4 (0.7x vs 1.3x)
 *   Pista 3 (Cruce 4° Alto vs 1° Bajo): Alto #7 + #8 vs Bajo #1 + #2 (0.6x vs 1.4x)
 *   Pista 4 (Final Grupo Bajo 3°-4°): Bajo #5 + #8 vs Bajo #6 + #7  (1.0x vs 1.0x)
 *
 * 12 Players (6 Alto, 6 Bajo):
 *   Pista 1 (Final Alta - Top 4 de 1-6): Alto #1 + #4 vs Alto #2 + #3 (1.0x vs 1.0x)
 *   Pista 2 (Cruce 5°-6° Alto vs 1°-2° Bajo): Alto #5 + #6 vs Bajo #1 + #2 (0.6x vs 1.4x)
 *   Pista 3 (Final Baja - Últimos 4 de 7-12): Bajo #3 + #6 vs Bajo #4 + #5 (1.0x vs 1.0x)
 *
 * 8 Players (4 Alto, 4 Bajo):
 *   Pista 1 (Cruce Alto Top vs Bajo Top): Alto #1 + #2 vs Bajo #1 + #2 (0.7x vs 1.3x)
 *   Pista 2 (Cruce Alto Fondo vs Bajo Fondo): Alto #3 + #4 vs Bajo #3 + #4 (0.6x vs 1.4x)
 */
export function generateDailyFinalRound(
  dayId: string,
  prelimStandings: DailyPlayerStanding[],
  courtNames: string[] = DEFAULT_COURT_NAMES,
  options?: {
    highGroupPlayerIds?: string[];
    lowGroupPlayerIds?: string[];
    players?: Player[];
    handicapMap?: Map<string, number>;
  }
): DailyRound {
  const sortStandings = (list: DailyPlayerStanding[]) =>
    [...list].sort((a, b) => {
      if (b.prelimTotalScore !== a.prelimTotalScore) {
        return b.prelimTotalScore - a.prelimTotalScore;
      }
      if (b.gamesWon !== a.gamesWon) {
        return b.gamesWon - a.gamesWon;
      }
      return b.gameDiff - a.gameDiff;
    });

  const sortedAll = sortStandings(prelimStandings);
  const half = Math.floor(sortedAll.length / 2);

  const highSet = options?.highGroupPlayerIds?.length
    ? new Set(options.highGroupPlayerIds)
    : new Set(sortedAll.slice(0, half).map(s => s.playerId));

  const highRanked = sortStandings(sortedAll.filter(s => highSet.has(s.playerId)));
  const lowRanked = sortStandings(sortedAll.filter(s => !highSet.has(s.playerId)));

  const toPlayer = (st: DailyPlayerStanding): Player => {
    const found = options?.players?.find(p => p.id === st.playerId);
    if (found) return found;
    return {
      id: st.playerId,
      name: st.playerName,
      registeredAt: '',
      isActive: true,
    };
  };

  const hMap = options?.handicapMap;
  const total = sortedAll.length;
  const matches: Match[] = [];

  if (total === 16 && highRanked.length === 8 && lowRanked.length === 8) {
    // 1. Final Grupo Alto: 1 y 4 vs 2 y 3 (1.0x vs 1.0x)
    matches.push(
      makeMatch({
        id: `${dayId}_r4_m1`,
        dayId,
        roundNumber: 4,
        courtNumber: 1,
        courtNames,
        matchType: 'daily_final',
        group: 'high',
        finalCategory: 'alto_final',
        finalLabel: '🏆 Final Grupo Alto (1° y 2°)',
        multiplierA: 1.0,
        multiplierB: 1.0,
        teamA: [toPlayer(highRanked[0]), toPlayer(highRanked[3])],
        teamB: [toPlayer(highRanked[1]), toPlayer(highRanked[2])],
        handicapMap: hMap,
      })
    );

    // 2. Cruce Caliente A: 3° Alto (5 y 6) vs 2° Bajo (3 y 4) (0.7x vs 1.3x)
    matches.push(
      makeMatch({
        id: `${dayId}_r4_m2`,
        dayId,
        roundNumber: 4,
        courtNumber: 2,
        courtNames,
        matchType: 'daily_final',
        group: 'crossover',
        finalCategory: 'cruce_3a_2b',
        finalLabel: '🔥 Cruce 3° Alto vs 2° Bajo',
        multiplierA: 0.7,
        multiplierB: 1.3,
        teamA: [toPlayer(highRanked[4]), toPlayer(highRanked[5])],
        teamB: [toPlayer(lowRanked[2]), toPlayer(lowRanked[3])],
        handicapMap: hMap,
      })
    );

    // 3. Cruce Caliente B: 4° Alto (7 y 8) vs 1° Bajo (1 y 2) (0.6x vs 1.4x)
    matches.push(
      makeMatch({
        id: `${dayId}_r4_m3`,
        dayId,
        roundNumber: 4,
        courtNumber: 3,
        courtNames,
        matchType: 'daily_final',
        group: 'crossover',
        finalCategory: 'cruce_4a_1b',
        finalLabel: '⚡ Gran Cruce 4° Alto vs 1° Bajo',
        multiplierA: 0.6,
        multiplierB: 1.4,
        teamA: [toPlayer(highRanked[6]), toPlayer(highRanked[7])],
        teamB: [toPlayer(lowRanked[0]), toPlayer(lowRanked[1])],
        handicapMap: hMap,
      })
    );

    // 4. Final Grupo Bajo: 5 y 8 vs 6 y 7 (1.0x vs 1.0x)
    matches.push(
      makeMatch({
        id: `${dayId}_r4_m4`,
        dayId,
        roundNumber: 4,
        courtNumber: 4,
        courtNames,
        matchType: 'daily_final',
        group: 'low',
        finalCategory: 'bajo_final',
        finalLabel: '🛡️ Final Grupo Bajo (3° y 4°)',
        multiplierA: 1.0,
        multiplierB: 1.0,
        teamA: [toPlayer(lowRanked[4]), toPlayer(lowRanked[7])],
        teamB: [toPlayer(lowRanked[5]), toPlayer(lowRanked[6])],
        handicapMap: hMap,
      })
    );
  } else if (total === 12 && highRanked.length === 6 && lowRanked.length === 6) {
    // 12 Players Finals:
    // 1. Top 4 of Alto (1-6): 1+4 vs 2+3 (1.0x vs 1.0x)
    matches.push(
      makeMatch({
        id: `${dayId}_r4_m1`,
        dayId,
        roundNumber: 4,
        courtNumber: 1,
        courtNames,
        matchType: 'daily_final',
        group: 'high',
        finalCategory: 'alto_final',
        finalLabel: '🏆 Final Grupo Alto (Top 4)',
        multiplierA: 1.0,
        multiplierB: 1.0,
        teamA: [toPlayer(highRanked[0]), toPlayer(highRanked[3])],
        teamB: [toPlayer(highRanked[1]), toPlayer(highRanked[2])],
        handicapMap: hMap,
      })
    );
    // 2. Crossover: 5° y 6° Alto vs 1° y 2° Bajo (0.6x vs 1.4x)
    matches.push(
      makeMatch({
        id: `${dayId}_r4_m2`,
        dayId,
        roundNumber: 4,
        courtNumber: 2,
        courtNames,
        matchType: 'daily_final',
        group: 'crossover',
        finalCategory: 'cruce_12_56a_12b',
        finalLabel: '⚡ Cruce 5°-6° Alto vs 1°-2° Bajo',
        multiplierA: 0.6,
        multiplierB: 1.4,
        teamA: [toPlayer(highRanked[4]), toPlayer(highRanked[5])],
        teamB: [toPlayer(lowRanked[0]), toPlayer(lowRanked[1])],
        handicapMap: hMap,
      })
    );
    // 3. Bottom 4 of Bajo (7-12): 3+6 vs 4+5 of Bajo (1.0x vs 1.0x)
    matches.push(
      makeMatch({
        id: `${dayId}_r4_m3`,
        dayId,
        roundNumber: 4,
        courtNumber: 3,
        courtNames,
        matchType: 'daily_final',
        group: 'low',
        finalCategory: 'bajo_final',
        finalLabel: '🛡️ Final Grupo Bajo (Últimos 4)',
        multiplierA: 1.0,
        multiplierB: 1.0,
        teamA: [toPlayer(lowRanked[2]), toPlayer(lowRanked[5])],
        teamB: [toPlayer(lowRanked[3]), toPlayer(lowRanked[4])],
        handicapMap: hMap,
      })
    );
  } else if (total === 8 && highRanked.length === 4 && lowRanked.length === 4) {
    // 8 Players Finals:
    matches.push(
      makeMatch({
        id: `${dayId}_r4_m1`,
        dayId,
        roundNumber: 4,
        courtNumber: 1,
        courtNames,
        matchType: 'daily_final',
        group: 'crossover',
        finalCategory: 'cruce_3a_2b',
        finalLabel: '🔥 Final Cruce 1°-2° Alto vs 1°-2° Bajo',
        multiplierA: 0.7,
        multiplierB: 1.3,
        teamA: [toPlayer(highRanked[0]), toPlayer(highRanked[1])],
        teamB: [toPlayer(lowRanked[0]), toPlayer(lowRanked[1])],
        handicapMap: hMap,
      })
    );
    matches.push(
      makeMatch({
        id: `${dayId}_r4_m2`,
        dayId,
        roundNumber: 4,
        courtNumber: 2,
        courtNames,
        matchType: 'daily_final',
        group: 'crossover',
        finalCategory: 'cruce_4a_1b',
        finalLabel: '⚡ Final Cruce 3°-4° Alto vs 3°-4° Bajo',
        multiplierA: 0.6,
        multiplierB: 1.4,
        teamA: [toPlayer(highRanked[2]), toPlayer(highRanked[3])],
        teamB: [toPlayer(lowRanked[2]), toPlayer(lowRanked[3])],
        handicapMap: hMap,
      })
    );
  } else {
    // General fallback (e.g. 24 players: 6 courts)
    const courts = Math.floor(total / 4);
    for (let c = 0; c < courts; c++) {
      const idx = c * 4;
      const p1 = sortedAll[idx];
      const p2 = sortedAll[idx + 1];
      const p3 = sortedAll[idx + 2];
      const p4 = sortedAll[idx + 3];
      matches.push(
        makeMatch({
          id: `${dayId}_r4_m${c + 1}`,
          dayId,
          roundNumber: 4,
          courtNumber: c + 1,
          courtNames,
          matchType: 'daily_final',
          group: c < courts / 2 ? 'high' : 'low',
          finalLabel: `Final Pista ${c + 1}`,
          multiplierA: 1.0,
          multiplierB: 1.0,
          teamA: [toPlayer(p1), toPlayer(p4)],
          teamB: [toPlayer(p2), toPlayer(p3)],
          handicapMap: hMap,
        })
      );
    }
  }

  return {
    roundNumber: 4,
    name: 'Juego 4 • Finales y Cruces del Día',
    matches,
    isCompleted: false,
  };
}

/**
 * Legacy export kept so older test imports stay compatible
 */
export function generatePreliminaryRounds(
  dayId: string,
  players: Player[],
  isFirstDay: boolean = false,
  rankingOrder?: Map<string, number>,
  courtNames: string[] = DEFAULT_COURT_NAMES
): DailyRound[] {
  const regMap = new Map<string, number>(players.map((p, idx) => [p.id, idx + 1]));
  const hMap = rankingOrder || new Map<string, number>();
  const priorMap = new Map<string, number>(players.map(p => [p.id, isFirstDay ? 0 : 2]));
  const { highGroup, lowGroup } = splitPlayersIntoGroups(players, {
    isCalibrationDay: isFirstDay,
    handicapMap: hMap,
    priorDaysMap: priorMap,
    registrationOrderMap: regMap,
  });
  return generateChelasPreliminaryRounds(dayId, highGroup, lowGroup, hMap, courtNames);
}
