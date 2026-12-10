import type {
  PlayerCategory,
  PlayerSubLevel,
  CancellationPenaltyType,
} from '../types/index.ts';

/**
 * High-precision rounding to 6 decimal places to avoid floating point math anomalies
 */
export function roundDecimal(num: number): number {
  return Math.round((num + Number.EPSILON) * 1000000) / 1000000;
}

/**
 * Maps initial registration category + sub-level into a numeric seed (1..9)
 * Used to split Grupo Alto / Grupo Bajo on the first 2 calibration matchdays
 * 4ta Alta = 9, 4ta Media = 8, 4ta Baja = 7
 * 5ta Alta = 6, 5ta Media = 5, 5ta Baja = 4
 * 6ta Alta = 3, 6ta Media = 2, 6ta Baja = 1
 */
export function getInitialCategoryScore(
  category?: PlayerCategory | string,
  subLevel?: PlayerSubLevel | string
): number {
  const catBase: Record<string, number> = {
    '4ta': 7,
    '5ta': 4,
    '6ta': 1,
  };
  const subOffset: Record<string, number> = {
    alta: 2,
    media: 1,
    baja: 0,
  };
  const base = catBase[category || ''] ?? 0;
  if (base === 0) return 0;
  const offset = subOffset[(subLevel || 'media').toLowerCase()] ?? 1;
  return base + offset;
}

/**
 * Human-readable category badge text e.g. "5ta Media"
 */
export function formatCategoryLabel(
  category?: PlayerCategory | string,
  subLevel?: PlayerSubLevel | string
): string {
  if (!category) return 'Sin categoría';
  const sub = subLevel
    ? subLevel.charAt(0).toUpperCase() + subLevel.slice(1).toLowerCase()
    : '';
  return sub ? `${category} ${sub}` : category;
}

/**
 * Chelas Open Padel Tour - Margin Bonus/Penalty:
 * - Win 6-1 or 7-0: +0.05
 * - Loss 1-6 or 0-7: -0.05
 * - Any other score (5-2, 4-3, 2-5, 3-4): 0
 */
export function calculateMarginBonus(
  myGames: number,
  oppGames: number,
  _isCutoff: boolean = false
): number {
  if (myGames > oppGames) {
    if ((myGames === 7 && oppGames === 0) || (myGames === 6 && oppGames === 1)) {
      return 0.05;
    }
    return 0;
  }
  if (myGames < oppGames) {
    if ((myGames === 0 && oppGames === 7) || (myGames === 1 && oppGames === 6)) {
      return -0.05;
    }
    return 0;
  }
  return 0;
}

/**
 * Chelas Open Padel Tour - Preliminary 3-Match Record Bonus/Penalty:
 * Wins:   3 -> +0.05 | 2 -> +0.03 | 1 -> +0.01 | 0 -> 0
 * Losses: 3 -> -0.05 | 2 -> -0.03 | 1 -> -0.01 | 0 -> 0
 * Combined on 3 completed games:
 *   3W-0L = +0.05
 *   2W-1L = +0.03 - 0.01 = +0.02
 *   1W-2L = +0.01 - 0.03 = -0.02
 *   0W-3L = -0.05
 */
export function calculateRoundRecordBonus(
  wins: number,
  totalPlayed: number,
  lossesExplicit?: number
): number {
  if (totalPlayed <= 0) return 0;
  const losses = lossesExplicit !== undefined ? lossesExplicit : Math.max(0, totalPlayed - wins);

  let winBonus = 0;
  if (wins >= 3) winBonus = 0.05;
  else if (wins === 2) winBonus = 0.03;
  else if (wins === 1) winBonus = 0.01;

  let lossPenalty = 0;
  if (losses >= 3) lossPenalty = -0.05;
  else if (losses === 2) lossPenalty = -0.03;
  else if (losses === 1) lossPenalty = -0.01;

  return roundDecimal(winBonus + lossPenalty);
}

/**
 * Chelas Open Padel Tour - Handicap Upset Bonus/Penalty (Preliminary 3 games):
 * - Losing when your pair has >= 2.0 handicap advantage over the rival pair: -0.001
 * - Winning when the rival pair exceeds your pair by >= 2.0 handicap: +0.002
 * - Anti-sandbagging: Players in their first 2 matchdays (isCalibrating) receive 0 (no extra bonus, no penalty).
 */
export function calculateHandicapUpsetBonus(
  myPairHandicap: number,
  oppPairHandicap: number,
  won: boolean,
  lost: boolean,
  isCalibrating: boolean
): number {
  if (isCalibrating) return 0;
  if (myPairHandicap <= 0 || oppPairHandicap <= 0) return 0;

  const diff = myPairHandicap - oppPairHandicap;
  if (lost && diff >= 2) {
    return -0.001;
  }
  if (won && diff <= -2) {
    return 0.002;
  }
  return 0;
}

/**
 * Chelas Open Padel Tour - Registration Order Tie-Breaker Bonus:
 * For N=16 players: 1st = +0.0016, 2nd = +0.0015, ..., 16th = +0.0001
 * Formula: (totalParticipants - orderOneBased + 1) * 0.0001
 */
export function calculateRegistrationOrderBonus(
  orderOneBased: number,
  totalParticipants: number
): number {
  if (orderOneBased < 1 || totalParticipants < 1 || orderOneBased > totalParticipants) {
    return 0;
  }
  return roundDecimal((totalParticipants - orderOneBased + 1) * 0.0001);
}

/**
 * Effective multiplier in the Daily Final (Game 4):
 * - Normal calibrated players (>= 2 prior matchdays): use the match's multiplier (1.0, 0.7, 1.3, 0.6, 1.4).
 * - Calibrating players (< 2 prior matchdays): strictly 1.0x (anti-sandbagging: no extra points on climb, no rank punishment).
 */
export function calculateEffectiveFinalMultiplier(
  matchMultiplier: number | undefined,
  isCalibrating: boolean
): number {
  if (isCalibrating) return 1.0;
  return matchMultiplier ?? 1.0;
}

/**
 * Legacy helper kept for backward compatibility with older components/tests
 */
export function calculateFinalBonuses(
  _wonFinal: boolean,
  _totalDailyWins: number,
  _totalDailyMatches: number
): {
  finalMatchBonus: number;
  cleanSweepBonus: number;
} {
  return { finalMatchBonus: 0, cleanSweepBonus: 0 };
}

/**
 * Determines cancellation penalty based on event date/time vs cancellation time:
 * - <= 2 hours before start (or no-show): 10 points ('two_hours_or_noshow')
 * - Same calendar day (> 2 hours before): 5 points ('same_day')
 * - Day before event: 2 points ('day_before')
 * - 2+ days before event: null (0 points)
 */
export function getCancellationPenaltyInfo(
  eventDateStr: string,
  eventTimeStr: string = '20:00',
  now: Date = new Date()
): { type: CancellationPenaltyType; pointsDeducted: number; label: string } | null {
  try {
    const [year, month, day] = eventDateStr.split('-').map(Number);
    const [hour, minute] = (eventTimeStr || '20:00').split(':').map(Number);
    if (!year || !month || !day) return null;

    const eventStart = new Date(year, month - 1, day, isNaN(hour) ? 20 : hour, isNaN(minute) ? 0 : minute, 0);
    const msDiff = eventStart.getTime() - now.getTime();
    const hoursDiff = msDiff / (1000 * 60 * 60);

    // 2 hours before or already started (no-show)
    if (hoursDiff <= 2) {
      return {
        type: 'two_hours_or_noshow',
        pointsDeducted: 10,
        label: 'Cancelación ≤ 2h antes o inasistencia (-10 pts)',
      };
    }

    // Calendar date comparison (local time)
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const eventMidnight = new Date(year, month - 1, day).getTime();
    const calendarDaysDiff = Math.round((eventMidnight - todayMidnight) / (1000 * 60 * 60 * 24));

    if (calendarDaysDiff <= 0) {
      return {
        type: 'same_day',
        pointsDeducted: 5,
        label: 'Cancelación el mismo día del evento (-5 pts)',
      };
    }

    if (calendarDaysDiff === 1) {
      return {
        type: 'day_before',
        pointsDeducted: 2,
        label: 'Cancelación un día antes (-2 pts)',
      };
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Formats a score with games and decimals for clear presentation
 * Always preserves meaningful precision up to 4 decimals (e.g. "24.6514", "18.0216", "14")
 */
export function formatScoreDisplay(score: number): string {
  const rounded = roundDecimal(score || 0);
  const fixed = rounded.toFixed(4);
  const [intPart, decPart] = fixed.split('.');
  if (decPart === '0000') return intPart;
  // Keep at least 2 decimals if tenths/hundredths exist, or full 4 if ten-thousandths exist
  const trimmed = decPart.replace(/0+$/, '');
  return `${intPart}.${trimmed.length === 1 ? trimmed + '0' : trimmed}`;
}
