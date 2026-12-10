export type MatchType = 'preliminary' | 'daily_final' | 'grand_final';
export type FinalCategory =
  | 'alto_final'
  | 'cruce_3a_2b'
  | 'cruce_4a_1b'
  | 'bajo_final'
  | 'cruce_12_56a_12b'
  | 'gold'
  | 'silver'
  | 'bronze'
  | 'copper'
  | 'wood'
  | 'qf'
  | 'sf'
  | 'final_1st'
  | 'final_3rd'
  | 'final_5th'
  | 'final_7th'
  | 'final_9th'
  | 'final_11th'
  | 'final_13th'
  | 'final_15th';

export type UserRole = 'player' | 'admin' | 'superadmin';

export type PlayerCategory = '4ta' | '5ta' | '6ta';
export type PlayerSubLevel = 'alta' | 'media' | 'baja';
export type PlayerGroup = 'high' | 'low';

export interface Player {
  id: string;
  name: string;
  firstName?: string;
  lastName?: string;
  nickname?: string;
  avatar?: string;
  phone?: string;
  email?: string;
  category?: PlayerCategory;
  subLevel?: PlayerSubLevel;
  initialCategoryScore?: number; // 9 (4ta alta) down to 1 (6ta baja)
  registeredAt: string;
  isActive: boolean;
  role?: UserRole;
  pin?: string;
  notes?: string;
  loginCount?: number;
  lastLoginAt?: string;
  activeClicks?: number;
  lastActiveAt?: string;
}

export interface PlayerRegistrationRequest {
  id: string;
  firstName?: string;
  lastName?: string;
  name: string;
  nickname?: string;
  phone: string;
  email?: string;
  avatar: string; // Base64 or image URL
  category?: PlayerCategory | 'otra';
  subLevel?: PlayerSubLevel;
  otherCategory?: string;
  notifyFutureTournament?: boolean;
  requestedAt: string;
  status: 'pending' | 'approved' | 'rejected';
  notes?: string;
}

export interface OutOfCategoryLead {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  nickname?: string;
  phone: string;
  avatar?: string;
  otherCategory: string;
  notifyFutureTournament: boolean;
  submittedAt: string;
  notes?: string;
}

export interface MatchdayRegistration {
  playerId: string;
  playerName: string;
  registeredAt: string; // ISO timestamp for exact tie-breaker order
  status: 'confirmed' | 'waitlist' | 'cancelled';
  cancelledAt?: string;
}

export type CancellationPenaltyType = 'day_before' | 'same_day' | 'two_hours_or_noshow';

export interface CancellationPenalty {
  id: string;
  playerId: string;
  playerName: string;
  dayId: string;
  dayName: string;
  date: string;
  type: CancellationPenaltyType;
  pointsDeducted: number; // 2, 5, or 10
  reason: string;
  waived?: boolean;
  createdAt: string;
}

export interface Team {
  player1Id: string;
  player2Id: string;
  player1Name: string;
  player2Name: string;
}

export interface MatchScore {
  scoreA: number; // games won by Team A (0 to 7)
  scoreB: number; // games won by Team B (0 to 7)
  tieBreakPointsA?: number; // if 3-3 tie-break (first to 7 by 2, cap at 10)
  tieBreakPointsB?: number;
  isCutoff?: boolean;
  completed: boolean;
  winner?: 'teamA' | 'teamB' | 'draw';
}

export interface Match {
  id: string;
  dayId: string;
  roundNumber: number; // 1, 2, 3 for prelims, 4 for daily final, or 100+ for grand final
  courtNumber: number; // 1 to 6
  courtName?: string;
  matchType: MatchType;
  finalCategory?: FinalCategory;
  group?: 'high' | 'low' | 'crossover';
  finalLabel?: string; // Descriptive label for finals / crossovers
  multiplierA?: number; // Default 1.0; e.g., 0.7 or 0.6 for Alto in crossover
  multiplierB?: number; // Default 1.0; e.g., 1.3 or 1.4 for Bajo in crossover
  teamAHandicap?: number; // Average pair handicap entering the matchday
  teamBHandicap?: number;
  teamA: Team;
  teamB: Team;
  score: MatchScore;
  createdAt: string;
  completedAt?: string;
}

export interface DailyRound {
  roundNumber: number;
  name: string;
  matches: Match[];
  isCompleted: boolean;
}

export interface DailyPlayerStanding {
  playerId: string;
  playerName: string;
  group?: PlayerGroup; // 'high' | 'low'
  groupRank?: number; // Rank within Grupo Alto or Grupo Bajo
  isCalibrating?: boolean; // True if player is on their 1st or 2nd matchday ever
  matchesPlayed: number;
  matchesWon: number;
  matchesLost: number;
  gamesWon: number;
  gamesLost: number;
  gameDiff: number;

  // Base points (sum of games won in 3 prelims)
  basePoints: number;

  // Margin Bonus decimals (+0.05 for 6-1/7-0 win, -0.05 for 1-6/0-7 loss)
  marginBonus: number;

  // Round Record Bonus decimals (+0.05 / +0.03 / +0.01 wins; -0.05 / -0.03 / -0.01 losses)
  roundRecordBonus: number;

  // Handicap upset bonus/penalty (+0.002 upset win, -0.001 upset loss) in prelims
  handicapUpsetBonus: number;

  // Registration order bonus (+0.0016 down to +0.0001)
  registrationOrder?: number;
  registrationBonus: number;

  // Daily Final match points (games * effective multiplier)
  finalWeightedPoints: number;
  finalMultiplierApplied: number;
  finalMarginBonus: number;

  // Legacy fields kept for compatibility
  finalMatchBonus: number;
  cleanSweepBonus: number;

  // Total score with all decimals (for exact sorting and historical accumulation)
  prelimTotalScore: number;
  totalDailyScore: number;

  prelimRank: number;
  finalDailyRank?: number;
}

export interface TournamentDay {
  id: string;
  date: string;
  eventTime?: string; // HH:mm e.g. '20:00'
  name: string; // e.g. "Fecha 1"
  status: 'registration' | 'draft' | 'checkin' | 'preliminaries' | 'finals' | 'completed';
  targetPlayers?: number; // 16 (default), 12, 8, or 24
  checkedInPlayerIds: string[]; // Ordered list of participating player IDs (order = registration order!)
  registrations?: MatchdayRegistration[]; // Includes confirmed + waitlist + cancelled
  highGroupPlayerIds?: string[]; // Grupo Alto for the day
  lowGroupPlayerIds?: string[]; // Grupo Bajo for the day
  playerHandicapSnapshot?: Record<string, number>; // Handicap entering this day
  playerPriorDaysSnapshot?: Record<string, number>; // Prior days attended before this day
  penalties?: CancellationPenalty[];
  isCalibrationDay?: boolean; // True for tournament's first 2 matchdays
  rounds: DailyRound[]; // Round 1, 2, 3 (prelims) & Round 4 (finals)
  prelimStandings: DailyPlayerStanding[];
  finalStandings: DailyPlayerStanding[];
  createdAt: string;
  completedAt?: string;
}

export interface PartnerSynergy {
  partnerId: string;
  partnerName: string;
  matchesTogether: number;
  winsTogether: number;
  lossesTogether: number;
  winRate: number;
  gamesWonTogether: number;
  gamesLostTogether: number;
}

export interface OpponentRivalry {
  opponentId: string;
  opponentName: string;
  matchesAgainst: number;
  winsAgainst: number;
  lossesAgainst: number;
  winRateAgainst: number;
  gamesWonAgainst: number;
  gamesLostAgainst: number;
}

export interface DuoMatchup {
  partnerId: string;
  partnerName: string;
  opponent1Id: string;
  opponent1Name: string;
  opponent2Id: string;
  opponent2Name: string;
  matches: number;
  wins: number;
  losses: number;
}

export interface RivalPairStat {
  pairKey: string;
  player1Id: string;
  player1Name: string;
  player2Id: string;
  player2Name: string;
  matchesAgainst: number;
  winsAgainst: number;
  lossesAgainst: number;
  winRateAgainst: number;
}

export interface PlayerIntelligenceStats {
  playerId: string;
  playerName: string;
  nickname?: string;
  avatar?: string;
  category?: PlayerCategory;
  subLevel?: PlayerSubLevel;
  initialCategoryScore?: number;

  // Participation
  daysAttended: number;
  isCalibrating: boolean; // True while daysAttended < 2
  totalMatchesPlayed: number;
  totalMatchesWon: number;
  totalMatchesLost: number;
  winRatePercentage: number;

  // Games
  totalGamesWon: number;
  totalGamesLost: number;
  gameDifference: number;

  // Scoring
  totalBasePoints: number;
  totalFinalWeightedPoints: number;
  totalDecimalBonus: number;
  totalRegistrationBonus: number;
  totalHandicapUpsetBonus: number;
  totalPenaltyPoints: number; // Deducted due to cancellations/no-shows
  penalties: CancellationPenalty[];
  totalChampionshipPoints: number; // Court points + bonuses - penalties

  // Handicap (Average points per matchday played — used to split Grupo Alto / Grupo Bajo!)
  handicap: number;

  // Advanced Ratings
  bayesianRating: number;
  avgPointsPerMatch: number;
  avgPointsPerDay: number;

  // Rankings
  currentRank: number;
  previousRank?: number;
  rankChange?: number;

  // Synergies & Analytics
  partners: PartnerSynergy[];
  bestPartner?: PartnerSynergy;
  worstPartner?: PartnerSynergy;

  opponents: OpponentRivalry[];
  nemesisOpponent?: OpponentRivalry;
  worstRivalPair?: RivalPairStat;
  favoriteOpponent?: OpponentRivalry;
  bestRivalPair?: RivalPairStat;

  duoMatchups: DuoMatchup[];

  matchHistory: {
    matchId: string;
    dayId: string;
    dayName: string;
    date: string;
    roundNumber: number;
    partnerName: string;
    opponentNames: string[];
    result: 'W' | 'L' | 'D';
    scoreText: string;
    pointsEarned: number;
    decimalEarned: number;
    multiplierApplied?: number;
  }[];
}

export interface TournamentConfig {
  tournamentName: string;
  editionNumber: number;
  editionName: string;
  tournamentLogoUrl?: string;
  courtNames: string[];
  adminPin: string;
  superAdminPin: string;
  telegramBotToken?: string;
  telegramChatId?: string;
  telegramUsername?: string;
  rankingSystem: 'bayesian' | 'total_points' | 'avg_points' | 'handicap';
  bayesianFactorK: number;
  attendanceBonusPoints: number;
  tieBreakMaxPoints: number;
}

export interface GrandFinaleSeed {
  seed: number;
  playerId: string;
  playerName: string;
  championshipPoints: number;
  rating: number;
}

export interface GrandFinaleBracket {
  id: string;
  name: string;
  status: 'draft' | 'in_progress' | 'completed';
  seeds: GrandFinaleSeed[];
  rounds: DailyRound[];
  podium: {
    firstPlace?: { player1: string; player2: string };
    secondPlace?: { player1: string; player2: string };
    thirdPlace?: { player1: string; player2: string };
    fourthPlace?: { player1: string; player2: string };
  };
}
