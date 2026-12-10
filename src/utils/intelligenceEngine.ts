import type {
  Player,
  TournamentDay,
  DailyPlayerStanding,
  PlayerIntelligenceStats,
  PartnerSynergy,
  OpponentRivalry,
  DuoMatchup,
  RivalPairStat,
  Match,
  TournamentConfig,
  CancellationPenalty,
  PlayerGroup,
} from '../types/index.ts';
import {
  calculateMarginBonus,
  calculateRoundRecordBonus,
  calculateHandicapUpsetBonus,
  calculateRegistrationOrderBonus,
  calculateEffectiveFinalMultiplier,
  getInitialCategoryScore,
  roundDecimal,
} from './tieBreakerEngine.ts';

export interface DailyScoringContext {
  checkedInPlayerIds?: string[]; // Ordered list (index 0 = 1st registered -> highest registration bonus)
  highGroupPlayerIds?: string[];
  lowGroupPlayerIds?: string[];
  playerHandicapSnapshot?: Record<string, number>;
  playerPriorDaysSnapshot?: Record<string, number>;
}

/**
 * Calculates preliminary standings for a matchday after Games 1, 2 (for R3) or Games 1, 2, 3 (for Finals).
 * Implements all Chelas Open Padel Tour tiebreakers:
 *  - Base games won
 *  - Record bonus/penalty (+0.05/+0.03/+0.01 wins, -0.05/-0.03/-0.01 losses)
 *  - Margin bonus/penalty (+0.05 for 6-1/7-0 win, -0.05 for 1-6/0-7 loss)
 *  - Handicap upset bonus/penalty (+0.002 win vs +2 handicap pair, -0.001 loss with +2 handicap) [0 if calibrating]
 *  - Registration order bonus (+0.0016 down to +0.0001 for 16 players)
 */
export function calculateDailyPrelimStandings(
  players: Player[],
  preliminaryMatches: Match[],
  context?: DailyScoringContext
): DailyPlayerStanding[] {
  const orderedIds = context?.checkedInPlayerIds?.length
    ? context.checkedInPlayerIds
    : players.map(p => p.id);
  const totalParticipants = orderedIds.length;
  const regOrderMap = new Map<string, number>(orderedIds.map((id, idx) => [id, idx + 1]));

  const highSet = new Set(context?.highGroupPlayerIds || []);
  const lowSet = new Set(context?.lowGroupPlayerIds || []);
  const handicapSnap = context?.playerHandicapSnapshot || {};
  const priorDaysSnap = context?.playerPriorDaysSnapshot || {};

  const statsMap = new Map<
    string,
    {
      playerName: string;
      group?: PlayerGroup;
      isCalibrating: boolean;
      registrationOrder: number;
      registrationBonus: number;
      matchesPlayed: number;
      matchesWon: number;
      matchesLost: number;
      gamesWon: number;
      gamesLost: number;
      basePoints: number;
      marginBonus: number;
      handicapUpsetBonus: number;
    }
  >();

  players.forEach(p => {
    const regOrder = regOrderMap.get(p.id) || 0;
    const regBonus = regOrder > 0 ? calculateRegistrationOrderBonus(regOrder, totalParticipants) : 0;
    const priorDays = priorDaysSnap[p.id] ?? 0;
    const group: PlayerGroup | undefined = highSet.has(p.id)
      ? 'high'
      : lowSet.has(p.id)
      ? 'low'
      : undefined;

    statsMap.set(p.id, {
      playerName: p.name,
      group,
      isCalibrating: priorDays < 2,
      registrationOrder: regOrder,
      registrationBonus: regBonus,
      matchesPlayed: 0,
      matchesWon: 0,
      matchesLost: 0,
      gamesWon: 0,
      gamesLost: 0,
      basePoints: 0,
      marginBonus: 0,
      handicapUpsetBonus: 0,
    });
  });

  // Process completed preliminary matches (Rounds 1, 2, 3)
  preliminaryMatches
    .filter(m => m.score.completed)
    .forEach(match => {
      const { teamA, teamB, score } = match;
      const gA = score.scoreA;
      const gB = score.scoreB;
      const wonA = gA > gB || (gA === gB && score.winner === 'teamA');
      const wonB = gB > gA || (gA === gB && score.winner === 'teamB');

      // Compute pair handicaps (prefer snapshot stored on match, fallback to day snapshot)
      const hA1 = handicapSnap[teamA.player1Id] ?? 0;
      const hA2 = handicapSnap[teamA.player2Id] ?? 0;
      const hB1 = handicapSnap[teamB.player1Id] ?? 0;
      const hB2 = handicapSnap[teamB.player2Id] ?? 0;

      const pairHandicapA =
        match.teamAHandicap && match.teamAHandicap > 0
          ? match.teamAHandicap
          : hA1 > 0 && hA2 > 0
          ? roundDecimal((hA1 + hA2) / 2)
          : 0;

      const pairHandicapB =
        match.teamBHandicap && match.teamBHandicap > 0
          ? match.teamBHandicap
          : hB1 > 0 && hB2 > 0
          ? roundDecimal((hB1 + hB2) / 2)
          : 0;

      // Team A players
      [teamA.player1Id, teamA.player2Id].forEach(pId => {
        const stat = statsMap.get(pId);
        if (!stat) return;
        stat.matchesPlayed += 1;
        stat.gamesWon += gA;
        stat.gamesLost += gB;
        stat.basePoints += gA;
        if (wonA) stat.matchesWon += 1;
        else if (wonB) stat.matchesLost += 1;
        stat.marginBonus += calculateMarginBonus(gA, gB, score.isCutoff);
        stat.handicapUpsetBonus += calculateHandicapUpsetBonus(
          pairHandicapA,
          pairHandicapB,
          wonA,
          wonB,
          stat.isCalibrating
        );
      });

      // Team B players
      [teamB.player1Id, teamB.player2Id].forEach(pId => {
        const stat = statsMap.get(pId);
        if (!stat) return;
        stat.matchesPlayed += 1;
        stat.gamesWon += gB;
        stat.gamesLost += gA;
        stat.basePoints += gB;
        if (wonB) stat.matchesWon += 1;
        else if (wonA) stat.matchesLost += 1;
        stat.marginBonus += calculateMarginBonus(gB, gA, score.isCutoff);
        stat.handicapUpsetBonus += calculateHandicapUpsetBonus(
          pairHandicapB,
          pairHandicapA,
          wonB,
          wonA,
          stat.isCalibrating
        );
      });
    });

  const standings: DailyPlayerStanding[] = Array.from(statsMap.entries()).map(([playerId, stat]) => {
    const marginBonus = roundDecimal(stat.marginBonus);
    const roundRecordBonus = calculateRoundRecordBonus(
      stat.matchesWon,
      stat.matchesPlayed,
      stat.matchesLost
    );
    const handicapUpsetBonus = roundDecimal(stat.handicapUpsetBonus);
    const registrationBonus = roundDecimal(stat.registrationBonus);

    const prelimTotalScore = roundDecimal(
      stat.basePoints + marginBonus + roundRecordBonus + handicapUpsetBonus + registrationBonus
    );

    return {
      playerId,
      playerName: stat.playerName,
      group: stat.group,
      isCalibrating: stat.isCalibrating,
      matchesPlayed: stat.matchesPlayed,
      matchesWon: stat.matchesWon,
      matchesLost: stat.matchesLost,
      gamesWon: stat.gamesWon,
      gamesLost: stat.gamesLost,
      gameDiff: stat.gamesWon - stat.gamesLost,
      basePoints: stat.basePoints,
      marginBonus,
      roundRecordBonus,
      handicapUpsetBonus,
      registrationOrder: stat.registrationOrder || undefined,
      registrationBonus,
      finalWeightedPoints: 0,
      finalMultiplierApplied: 1.0,
      finalMarginBonus: 0,
      finalMatchBonus: 0,
      cleanSweepBonus: 0,
      prelimTotalScore,
      totalDailyScore: prelimTotalScore,
      prelimRank: 0,
    };
  });

  // Sort overall prelim standings
  standings.sort((a, b) => {
    if (b.prelimTotalScore !== a.prelimTotalScore) {
      return b.prelimTotalScore - a.prelimTotalScore;
    }
    if (b.gamesWon !== a.gamesWon) {
      return b.gamesWon - a.gamesWon;
    }
    return b.gameDiff - a.gameDiff;
  });

  // Assign overall prelimRank and per-group groupRank
  let highIdx = 0;
  let lowIdx = 0;
  standings.forEach((s, idx) => {
    s.prelimRank = idx + 1;
    if (s.group === 'high') {
      highIdx += 1;
      s.groupRank = highIdx;
    } else if (s.group === 'low') {
      lowIdx += 1;
      s.groupRank = lowIdx;
    }
  });

  return standings;
}

/**
 * Calculates final day standings after Round 4 (Daily Finals / Crossovers) is completed.
 * Applies exact Chelas Open Padel Tour multipliers:
 *  - Alto 1-2 & Bajo 3-4: 1.0x
 *  - 3° Alto vs 2° Bajo: 0.7x vs 1.3x
 *  - 4° Alto vs 1° Bajo: 0.6x vs 1.4x
 *  - Anti-sandbagging: players in their first 2 matchdays (isCalibrating) ALWAYS use 1.0x,
 *    while their calibrated partner still receives the full multiplier!
 */
export function calculateDailyFinalStandings(
  prelimStandings: DailyPlayerStanding[],
  finalMatches: Match[],
  context?: DailyScoringContext
): DailyPlayerStanding[] {
  const priorDaysSnap = context?.playerPriorDaysSnapshot || {};
  const standingsMap = new Map<string, DailyPlayerStanding>(
    prelimStandings.map(s => [s.playerId, { ...s }])
  );

  finalMatches
    .filter(m => m.score.completed)
    .forEach(match => {
      const { teamA, teamB, score } = match;
      const gA = score.scoreA;
      const gB = score.scoreB;
      const wonA = gA > gB || (gA === gB && score.winner === 'teamA');
      const wonB = gB > gA || (gA === gB && score.winner === 'teamB');

      // Team A
      [teamA.player1Id, teamA.player2Id].forEach(pId => {
        const st = standingsMap.get(pId);
        if (!st) return;
        const isCalibrating =
          st.isCalibrating !== undefined ? st.isCalibrating : (priorDaysSnap[pId] ?? 0) < 2;
        const effMult = calculateEffectiveFinalMultiplier(match.multiplierA, isCalibrating);
        const weightedPts = roundDecimal(gA * effMult);
        const finalMargin = calculateMarginBonus(gA, gB, score.isCutoff);

        st.matchesPlayed += 1;
        st.gamesWon += gA;
        st.gamesLost += gB;
        st.gameDiff = st.gamesWon - st.gamesLost;
        if (wonA) st.matchesWon += 1;
        else if (wonB) st.matchesLost += 1;

        st.finalMultiplierApplied = effMult;
        st.finalWeightedPoints = weightedPts;
        st.finalMarginBonus = finalMargin;
        st.totalDailyScore = roundDecimal(st.prelimTotalScore + weightedPts + finalMargin);
      });

      // Team B
      [teamB.player1Id, teamB.player2Id].forEach(pId => {
        const st = standingsMap.get(pId);
        if (!st) return;
        const isCalibrating =
          st.isCalibrating !== undefined ? st.isCalibrating : (priorDaysSnap[pId] ?? 0) < 2;
        const effMult = calculateEffectiveFinalMultiplier(match.multiplierB, isCalibrating);
        const weightedPts = roundDecimal(gB * effMult);
        const finalMargin = calculateMarginBonus(gB, gA, score.isCutoff);

        st.matchesPlayed += 1;
        st.gamesWon += gB;
        st.gamesLost += gA;
        st.gameDiff = st.gamesWon - st.gamesLost;
        if (wonB) st.matchesWon += 1;
        else if (wonA) st.matchesLost += 1;

        st.finalMultiplierApplied = effMult;
        st.finalWeightedPoints = weightedPts;
        st.finalMarginBonus = finalMargin;
        st.totalDailyScore = roundDecimal(st.prelimTotalScore + weightedPts + finalMargin);
      });
    });

  const finalStandings = Array.from(standingsMap.values());

  finalStandings.sort((a, b) => {
    if (b.totalDailyScore !== a.totalDailyScore) {
      return b.totalDailyScore - a.totalDailyScore;
    }
    if (b.gamesWon !== a.gamesWon) {
      return b.gamesWon - a.gamesWon;
    }
    return b.gameDiff - a.gameDiff;
  });

  finalStandings.forEach((s, idx) => {
    s.finalDailyRank = idx + 1;
  });

  return finalStandings;
}

/**
 * Aggregates all days chronologically and builds complete Chelas Open Padel Tour standings,
 * player Handicaps (average points per matchday played), cancellation penalties, and Padel Intelligence synergies.
 */
export function buildChampionshipIntelligence(
  players: Player[],
  days: TournamentDay[],
  config: TournamentConfig
): PlayerIntelligenceStats[] {
  // Sort days chronologically so calibration (< 2 prior days) and running handicaps stay exact
  const chronologicalDays = [...days].sort((a, b) => {
    const tA = new Date(a.createdAt || a.date).getTime();
    const tB = new Date(b.createdAt || b.date).getTime();
    return tA - tB;
  });

  const activePlayerIds = new Set(players.map(p => p.id));

  // Global match average for legacy Bayesian PI metric
  let globalTotalPoints = 0;
  let globalTotalMatches = 0;
  chronologicalDays.forEach(day => {
    day.rounds.forEach(round => {
      round.matches
        .filter(m => m.score.completed)
        .forEach(m => {
          globalTotalPoints += m.score.scoreA + m.score.scoreB;
          globalTotalMatches += 2;
        });
    });
  });
  const globalAvgPointsPerMatch = globalTotalMatches > 0 ? globalTotalPoints / globalTotalMatches : 3.5;
  const K = config.bayesianFactorK || 4;
  const attendanceBonus = config.attendanceBonusPoints || 0.5;

  // Running trackers per player across chronological days
  const runningPriorDays = new Map<string, number>();
  const runningCourtPoints = new Map<string, number>();

  interface AccPlayer {
    daysAttended: number;
    totalMatchesPlayed: number;
    totalMatchesWon: number;
    totalMatchesLost: number;
    totalGamesWon: number;
    totalGamesLost: number;
    totalBasePoints: number;
    totalFinalWeightedPoints: number;
    totalDecimalBonus: number;
    totalRegistrationBonus: number;
    totalHandicapUpsetBonus: number;
    totalCourtPoints: number;
    totalPenaltyPoints: number;
    penalties: CancellationPenalty[];
    partnerMap: Map<string, { name: string; played: number; won: number; lost: number; gamesWon: number; gamesLost: number }>;
    opponentMap: Map<string, { name: string; played: number; won: number; lost: number; gamesWon: number; gamesLost: number }>;
    duoMap: Map<string, { partnerId: string; partnerName: string; opp1Id: string; opp1Name: string; opp2Id: string; opp2Name: string; wins: number; losses: number }>;
    rivalPairMap: Map<string, { pairKey: string; p1Id: string; p1Name: string; p2Id: string; p2Name: string; matches: number; wins: number; losses: number }>;
    matchHistory: PlayerIntelligenceStats['matchHistory'];
  }

  const accMap = new Map<string, AccPlayer>();
  players.forEach(p => {
    runningPriorDays.set(p.id, 0);
    runningCourtPoints.set(p.id, 0);
    accMap.set(p.id, {
      daysAttended: 0,
      totalMatchesPlayed: 0,
      totalMatchesWon: 0,
      totalMatchesLost: 0,
      totalGamesWon: 0,
      totalGamesLost: 0,
      totalBasePoints: 0,
      totalFinalWeightedPoints: 0,
      totalDecimalBonus: 0,
      totalRegistrationBonus: 0,
      totalHandicapUpsetBonus: 0,
      totalCourtPoints: 0,
      totalPenaltyPoints: 0,
      penalties: [],
      partnerMap: new Map(),
      opponentMap: new Map(),
      duoMap: new Map(),
      rivalPairMap: new Map(),
      matchHistory: [],
    });
  });

  // Process each day in chronological order
  chronologicalDays.forEach(day => {
    // 1. Always collect cancellation / no-show penalties for this day (even if day is still in registration)
    (day.penalties || []).forEach(pen => {
      const acc = accMap.get(pen.playerId);
      if (!acc) return;
      acc.penalties.push(pen);
      if (!pen.waived) {
        acc.totalPenaltyPoints = roundDecimal(acc.totalPenaltyPoints + (pen.pointsDeducted || 0));
      }
    });

    const hasCompletedMatches = day.rounds.some(r => r.matches.some(m => m.score.completed));
    if (!hasCompletedMatches && day.status !== 'completed') {
      return;
    }

    // Build context for this day using stored snapshots or chronological running state
    const priorDaysSnap: Record<string, number> = { ...(day.playerPriorDaysSnapshot || {}) };
    const handicapSnap: Record<string, number> = { ...(day.playerHandicapSnapshot || {}) };

    day.checkedInPlayerIds.forEach(pId => {
      if (priorDaysSnap[pId] === undefined) {
        priorDaysSnap[pId] = runningPriorDays.get(pId) ?? 0;
      }
      if (handicapSnap[pId] === undefined) {
        const pd = runningPriorDays.get(pId) ?? 0;
        const cp = runningCourtPoints.get(pId) ?? 0;
        handicapSnap[pId] = pd > 0 ? roundDecimal(cp / pd) : 0;
      }
    });

    const dayContext: DailyScoringContext = {
      checkedInPlayerIds: day.checkedInPlayerIds,
      highGroupPlayerIds: day.highGroupPlayerIds,
      lowGroupPlayerIds: day.lowGroupPlayerIds,
      playerHandicapSnapshot: handicapSnap,
      playerPriorDaysSnapshot: priorDaysSnap,
    };

    const participatingPlayers = players.filter(p => day.checkedInPlayerIds.includes(p.id));
    const prelimMatches = day.rounds.filter(r => r.roundNumber <= 3).flatMap(r => r.matches);
    const finalMatches = day.rounds.filter(r => r.roundNumber === 4).flatMap(r => r.matches);

    const computedPrelim = calculateDailyPrelimStandings(participatingPlayers, prelimMatches, dayContext);
    const computedFinal =
      finalMatches.some(m => m.score.completed)
        ? calculateDailyFinalStandings(computedPrelim, finalMatches, dayContext)
        : computedPrelim;

    const dayStandingMap = new Map(computedFinal.map(s => [s.playerId, s]));

    // Update each participating player's accumulated stats from computed daily standings
    participatingPlayers.forEach(p => {
      const acc = accMap.get(p.id);
      const st = dayStandingMap.get(p.id);
      if (!acc || !st) return;

      if (st.matchesPlayed > 0 || day.status === 'completed') {
        acc.daysAttended += 1;
        acc.totalBasePoints = roundDecimal(acc.totalBasePoints + st.basePoints);
        acc.totalFinalWeightedPoints = roundDecimal(acc.totalFinalWeightedPoints + st.finalWeightedPoints);
        acc.totalRegistrationBonus = roundDecimal(acc.totalRegistrationBonus + st.registrationBonus);
        acc.totalHandicapUpsetBonus = roundDecimal(acc.totalHandicapUpsetBonus + st.handicapUpsetBonus);

        const dayDecimals = roundDecimal(
          st.marginBonus +
            st.roundRecordBonus +
            st.handicapUpsetBonus +
            st.registrationBonus +
            st.finalMarginBonus
        );
        acc.totalDecimalBonus = roundDecimal(acc.totalDecimalBonus + dayDecimals);
        acc.totalCourtPoints = roundDecimal(acc.totalCourtPoints + st.totalDailyScore);

        runningPriorDays.set(p.id, (runningPriorDays.get(p.id) ?? 0) + 1);
        runningCourtPoints.set(p.id, roundDecimal((runningCourtPoints.get(p.id) ?? 0) + st.totalDailyScore));
      }
    });

    // Build detailed match history and synergy/rivalry graphs
    day.rounds.forEach(round => {
      round.matches
        .filter(m => m.score.completed)
        .forEach(match => {
          const allFour = [
            { id: match.teamA.player1Id, side: 'A' as const },
            { id: match.teamA.player2Id, side: 'A' as const },
            { id: match.teamB.player1Id, side: 'B' as const },
            { id: match.teamB.player2Id, side: 'B' as const },
          ];

          allFour.forEach(({ id: playerId, side }) => {
            const acc = accMap.get(playerId);
            if (!acc) return;

            const isTeamA = side === 'A';
            const myTeam = isTeamA ? match.teamA : match.teamB;
            const oppTeam = isTeamA ? match.teamB : match.teamA;
            const partnerId = myTeam.player1Id === playerId ? myTeam.player2Id : myTeam.player1Id;
            const partnerName = myTeam.player1Id === playerId ? myTeam.player2Name : myTeam.player1Name;

            if (partnerId && !activePlayerIds.has(partnerId)) return;
            if (oppTeam.player1Id && !activePlayerIds.has(oppTeam.player1Id)) return;
            if (oppTeam.player2Id && !activePlayerIds.has(oppTeam.player2Id)) return;

            const myScore = isTeamA ? match.score.scoreA : match.score.scoreB;
            const oppScore = isTeamA ? match.score.scoreB : match.score.scoreA;
            const won = myScore > oppScore || (myScore === oppScore && match.score.winner === (isTeamA ? 'teamA' : 'teamB'));
            const draw = !won && myScore === oppScore;

            acc.totalMatchesPlayed += 1;
            acc.totalGamesWon += myScore;
            acc.totalGamesLost += oppScore;
            if (won) acc.totalMatchesWon += 1;
            else if (!draw) acc.totalMatchesLost += 1;

            const isCalibrating = (priorDaysSnap[playerId] ?? 0) < 2;
            const effMult =
              match.matchType === 'daily_final'
                ? calculateEffectiveFinalMultiplier(isTeamA ? match.multiplierA : match.multiplierB, isCalibrating)
                : 1.0;

            const pointsEarned = roundDecimal(myScore * effMult);
            const margin = calculateMarginBonus(myScore, oppScore, match.score.isCutoff);

            // Partner Synergy
            if (partnerId && activePlayerIds.has(partnerId)) {
              const pStat = acc.partnerMap.get(partnerId) || {
                name: partnerName,
                played: 0,
                won: 0,
                lost: 0,
                gamesWon: 0,
                gamesLost: 0,
              };
              pStat.played += 1;
              pStat.gamesWon += myScore;
              pStat.gamesLost += oppScore;
              if (won) pStat.won += 1;
              else if (!draw) pStat.lost += 1;
              acc.partnerMap.set(partnerId, pStat);
            }

            // Opponents
            [
              { id: oppTeam.player1Id, name: oppTeam.player1Name },
              { id: oppTeam.player2Id, name: oppTeam.player2Name },
            ].forEach(opp => {
              if (!opp.id || !activePlayerIds.has(opp.id)) return;
              const oStat = acc.opponentMap.get(opp.id) || {
                name: opp.name,
                played: 0,
                won: 0,
                lost: 0,
                gamesWon: 0,
                gamesLost: 0,
              };
              oStat.played += 1;
              oStat.gamesWon += myScore;
              oStat.gamesLost += oppScore;
              if (won) oStat.won += 1;
              else if (!draw) oStat.lost += 1;
              acc.opponentMap.set(opp.id, oStat);
            });

            // Rival Pair
            const [rp1, rp2] = [
              { id: oppTeam.player1Id, name: oppTeam.player1Name },
              { id: oppTeam.player2Id, name: oppTeam.player2Name },
            ].sort((a, b) => a.id.localeCompare(b.id));

            if (rp1.id && rp2.id && activePlayerIds.has(rp1.id) && activePlayerIds.has(rp2.id)) {
              const pairKey = `${rp1.id}&${rp2.id}`;
              const rStat = acc.rivalPairMap.get(pairKey) || {
                pairKey,
                p1Id: rp1.id,
                p1Name: rp1.name,
                p2Id: rp2.id,
                p2Name: rp2.name,
                matches: 0,
                wins: 0,
                losses: 0,
              };
              rStat.matches += 1;
              if (won) rStat.wins += 1;
              else if (!draw) rStat.losses += 1;
              acc.rivalPairMap.set(pairKey, rStat);
            }

            // Duo vs Duo
            if (partnerId && activePlayerIds.has(partnerId) && activePlayerIds.has(oppTeam.player1Id) && activePlayerIds.has(oppTeam.player2Id)) {
              const oppKey = [oppTeam.player1Id, oppTeam.player2Id].sort().join('&');
              const duoKey = `${partnerId}_vs_${oppKey}`;
              const dStat = acc.duoMap.get(duoKey) || {
                partnerId,
                partnerName,
                opp1Id: oppTeam.player1Id,
                opp1Name: oppTeam.player1Name,
                opp2Id: oppTeam.player2Id,
                opp2Name: oppTeam.player2Name,
                wins: 0,
                losses: 0,
              };
              if (won) dStat.wins += 1;
              else if (!draw) dStat.losses += 1;
              acc.duoMap.set(duoKey, dStat);
            }

            acc.matchHistory.push({
              matchId: match.id,
              dayId: day.id,
              dayName: day.name,
              date: day.date,
              roundNumber: round.roundNumber,
              partnerName,
              opponentNames: [oppTeam.player1Name, oppTeam.player2Name],
              result: won ? 'W' : draw ? 'D' : 'L',
              scoreText: `${myScore} - ${oppScore}${match.score.isCutoff ? ' (Corte)' : ''}`,
              pointsEarned,
              decimalEarned: roundDecimal(margin),
              multiplierApplied: effMult,
            });
          });
        });
    });
  });

  // Assemble final PlayerIntelligenceStats[]
  const playerStatsList: PlayerIntelligenceStats[] = players.map(player => {
    const acc = accMap.get(player.id)!;
    const totalChampionshipPoints = roundDecimal(acc.totalCourtPoints - acc.totalPenaltyPoints);
    const handicap = acc.daysAttended > 0 ? roundDecimal(acc.totalCourtPoints / acc.daysAttended) : 0;

    const winRatePercentage =
      acc.totalMatchesPlayed > 0
        ? Math.round((acc.totalMatchesWon / acc.totalMatchesPlayed) * 1000) / 10
        : 0;

    const avgPointsPerMatch =
      acc.totalMatchesPlayed > 0
        ? roundDecimal((acc.totalBasePoints + acc.totalFinalWeightedPoints) / acc.totalMatchesPlayed)
        : 0;

    const avgPointsPerDay = handicap;

    const bayesianRating = roundDecimal(
      (acc.totalGamesWon + K * globalAvgPointsPerMatch) / (acc.totalMatchesPlayed + K) +
        acc.daysAttended * attendanceBonus +
        acc.totalDecimalBonus
    );

    const partners: PartnerSynergy[] = Array.from(acc.partnerMap.entries())
      .map(([pId, st]) => ({
        partnerId: pId,
        partnerName: st.name,
        matchesTogether: st.played,
        winsTogether: st.won,
        lossesTogether: st.lost,
        winRate: st.played > 0 ? Math.round((st.won / st.played) * 100) : 0,
        gamesWonTogether: st.gamesWon,
        gamesLostTogether: st.gamesLost,
      }))
      .sort((a, b) => (b.winsTogether !== a.winsTogether ? b.winsTogether - a.winsTogether : b.winRate - a.winRate));

    const bestPartner = partners.filter(p => p.winsTogether > 0)[0];
    const worstPartner = [...partners]
      .filter(p => p.lossesTogether > 0)
      .sort((a, b) => (b.lossesTogether !== a.lossesTogether ? b.lossesTogether - a.lossesTogether : a.winRate - b.winRate))[0];

    const opponents: OpponentRivalry[] = Array.from(acc.opponentMap.entries())
      .map(([oId, st]) => ({
        opponentId: oId,
        opponentName: st.name,
        matchesAgainst: st.played,
        winsAgainst: st.won,
        lossesAgainst: st.lost,
        winRateAgainst: st.played > 0 ? Math.round((st.won / st.played) * 100) : 0,
        gamesWonAgainst: st.gamesWon,
        gamesLostAgainst: st.gamesLost,
      }))
      .sort((a, b) => (b.lossesAgainst !== a.lossesAgainst ? b.lossesAgainst - a.lossesAgainst : a.winRateAgainst - b.winRateAgainst));

    const nemesisOpponent = opponents.filter(o => o.lossesAgainst > 0)[0];
    const favoriteOpponent = [...opponents]
      .filter(o => o.winsAgainst > 0)
      .sort((a, b) => (b.winsAgainst !== a.winsAgainst ? b.winsAgainst - a.winsAgainst : b.winRateAgainst - a.winRateAgainst))[0];

    const rivalPairs: RivalPairStat[] = Array.from(acc.rivalPairMap.values()).map(r => ({
      pairKey: r.pairKey,
      player1Id: r.p1Id,
      player1Name: r.p1Name,
      player2Id: r.p2Id,
      player2Name: r.p2Name,
      matchesAgainst: r.matches,
      winsAgainst: r.wins,
      lossesAgainst: r.losses,
      winRateAgainst: r.matches > 0 ? Math.round((r.wins / r.matches) * 100) : 0,
    }));

    const worstRivalPair = rivalPairs
      .filter(r => r.lossesAgainst > 0)
      .sort((a, b) => (b.lossesAgainst !== a.lossesAgainst ? b.lossesAgainst - a.lossesAgainst : a.winRateAgainst - b.winRateAgainst))[0];

    const bestRivalPair = rivalPairs
      .filter(r => r.winsAgainst > 0)
      .sort((a, b) => (b.winsAgainst !== a.winsAgainst ? b.winsAgainst - a.winsAgainst : b.winRateAgainst - a.winRateAgainst))[0];

    const duoMatchups: DuoMatchup[] = Array.from(acc.duoMap.values()).map(d => ({
      partnerId: d.partnerId,
      partnerName: d.partnerName,
      opponent1Id: d.opp1Id,
      opponent1Name: d.opp1Name,
      opponent2Id: d.opp2Id,
      opponent2Name: d.opp2Name,
      matches: d.wins + d.losses,
      wins: d.wins,
      losses: d.losses,
    }));

    return {
      playerId: player.id,
      playerName: player.name,
      nickname: player.nickname,
      avatar: player.avatar,
      category: player.category,
      subLevel: player.subLevel,
      initialCategoryScore: player.initialCategoryScore ?? getInitialCategoryScore(player.category, player.subLevel),
      daysAttended: acc.daysAttended,
      isCalibrating: acc.daysAttended < 2,
      totalMatchesPlayed: acc.totalMatchesPlayed,
      totalMatchesWon: acc.totalMatchesWon,
      totalMatchesLost: acc.totalMatchesLost,
      winRatePercentage,
      totalGamesWon: acc.totalGamesWon,
      totalGamesLost: acc.totalGamesLost,
      gameDifference: acc.totalGamesWon - acc.totalGamesLost,
      totalBasePoints: acc.totalBasePoints,
      totalFinalWeightedPoints: acc.totalFinalWeightedPoints,
      totalDecimalBonus: acc.totalDecimalBonus,
      totalRegistrationBonus: acc.totalRegistrationBonus,
      totalHandicapUpsetBonus: acc.totalHandicapUpsetBonus,
      totalPenaltyPoints: acc.totalPenaltyPoints,
      penalties: acc.penalties,
      totalChampionshipPoints,
      handicap,
      bayesianRating,
      avgPointsPerMatch,
      avgPointsPerDay,
      currentRank: 0,
      partners,
      bestPartner,
      worstPartner,
      opponents,
      favoriteOpponent,
      nemesisOpponent,
      worstRivalPair,
      bestRivalPair,
      duoMatchups,
      matchHistory: acc.matchHistory,
    };
  });

  // Sort overall standings
  playerStatsList.sort((a, b) => {
    if (config.rankingSystem === 'handicap') {
      if (b.handicap !== a.handicap) return b.handicap - a.handicap;
      return b.totalChampionshipPoints - a.totalChampionshipPoints;
    } else if (config.rankingSystem === 'bayesian') {
      return b.bayesianRating - a.bayesianRating;
    } else if (config.rankingSystem === 'avg_points') {
      if (b.avgPointsPerMatch !== a.avgPointsPerMatch) return b.avgPointsPerMatch - a.avgPointsPerMatch;
      return b.totalChampionshipPoints - a.totalChampionshipPoints;
    } else {
      // Default: total championship points (with accumulated decimals & penalties)
      if (b.totalChampionshipPoints !== a.totalChampionshipPoints) {
        return b.totalChampionshipPoints - a.totalChampionshipPoints;
      }
      if (b.handicap !== a.handicap) return b.handicap - a.handicap;
      return b.gameDifference - a.gameDifference;
    }
  });

  playerStatsList.forEach((stat, idx) => {
    stat.currentRank = idx + 1;
  });

  return playerStatsList;
}

/**
 * Predicts win probability for Team A vs Team B using Handicaps and Synergies
 */
export function predictMatchWinProbability(
  teamAPlayerIds: [string, string],
  teamBPlayerIds: [string, string],
  statsList: PlayerIntelligenceStats[]
): {
  probTeamA: number;
  probTeamB: number;
  strengthA: number;
  strengthB: number;
  insight: string;
} {
  const getPlayerRating = (id: string) => {
    const s = statsList.find(item => item.playerId === id);
    if (!s) return 10;
    return s.handicap > 0 ? s.handicap : (s.initialCategoryScore || 5) * 2;
  };

  const rA1 = getPlayerRating(teamAPlayerIds[0]);
  const rA2 = getPlayerRating(teamAPlayerIds[1]);
  const rB1 = getPlayerRating(teamBPlayerIds[0]);
  const rB2 = getPlayerRating(teamBPlayerIds[1]);

  const strengthA = (rA1 + rA2) / 2;
  const strengthB = (rB1 + rB2) / 2;

  const diff = strengthA - strengthB;
  const probTeamA = Math.round((1 / (1 + Math.exp(-diff * 0.25))) * 100);
  const probTeamB = 100 - probTeamA;

  let insight = 'Duelo sumamente equilibrado.';
  if (probTeamA >= 65) {
    insight = 'Pareja A parte como favorita por handicap.';
  } else if (probTeamB >= 65) {
    insight = 'Pareja B parte como favorita por handicap.';
  } else if (Math.abs(probTeamA - 50) <= 5) {
    insight = 'Partido parejísimo, probable tie-break 3-3.';
  }

  return {
    probTeamA,
    probTeamB,
    strengthA: Math.round(strengthA * 100) / 100,
    strengthB: Math.round(strengthB * 100) / 100,
    insight,
  };
}
