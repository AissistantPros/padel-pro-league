import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  Play,
  CheckCircle,
  Trophy,
  Flame,
  Plus,
  Search,
  ChevronRight,
  ArrowLeft,
  UserPlus,
  X,
  FileText,
  Clock,
  Users,
  AlertTriangle,
  UserCheck,
  UserMinus,
  Zap,
  Shield,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import type {
  Player,
  TournamentDay,
  Match,
  MatchScore,
  PlayerIntelligenceStats,
  TournamentConfig,
  MatchdayRegistration,
  CancellationPenalty,
  CancellationPenaltyType,
} from '../types/index.ts';
import { MatchCard } from './MatchCard.tsx';
import { ScoreModal } from './ScoreModal.tsx';
import { MatchdayReportModal } from './MatchdayReportModal.tsx';
import {
  splitPlayersIntoGroups,
  generateChelasPreliminaryRounds,
  generateRound3For16Players,
  generateDailyFinalRound,
} from '../utils/pairingEngine.ts';
import {
  calculateDailyPrelimStandings,
  calculateDailyFinalStandings,
  type DailyScoringContext,
} from '../utils/intelligenceEngine.ts';
import {
  formatScoreDisplay,
  formatCategoryLabel,
  calculateRegistrationOrderBonus,
  getCancellationPenaltyInfo,
} from '../utils/tieBreakerEngine.ts';
import { StorageService } from '../services/storageService.ts';

export const getOrdinalDateName = (index: number): string => {
  const ordinals = [
    'Primera Fecha',
    'Segunda Fecha',
    'Tercera Fecha',
    'Cuarta Fecha',
    'Quinta Fecha',
    'Sexta Fecha',
    'Séptima Fecha',
    'Octava Fecha',
    'Novena Fecha',
    'Décima Fecha',
    'Undécima Fecha',
    'Duodécima Fecha',
  ];
  return ordinals[index] || `Fecha #${index + 1}`;
};

export const formatSpanishDate = (dateStr: string): string => {
  try {
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const day = parseInt(parts[2], 10);
    if (!year || !month || !day) return dateStr;
    const months = [
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
    ];
    return `${day} de ${months[month - 1]} de ${year}`;
  } catch {
    return dateStr;
  }
};

interface MatchdayLiveProps {
  days: TournamentDay[];
  players: Player[];
  statsList: PlayerIntelligenceStats[];
  config: TournamentConfig;
  isAdmin: boolean;
  currentPlayer?: Player | null;
  onSaveDays: (updatedDays: TournamentDay[]) => void;
  onRequestAdmin: () => void;
  onSavePlayers?: (players: Player[]) => void;
}

export const MatchdayLive: React.FC<MatchdayLiveProps> = ({
  days,
  players,
  statsList,
  config,
  isAdmin,
  currentPlayer = null,
  onSaveDays,
  onSavePlayers,
}) => {
  const activeDay = days.find(d => d.status !== 'completed');
  const [selectedDayId, setSelectedDayId] = useState<string>(activeDay ? activeDay.id : '');
  const [activeRoundTab, setActiveRoundTab] = useState<number>(1);
  const [activeScoreMatch, setActiveScoreMatch] = useState<Match | null>(null);
  const [reportModalDay, setReportModalDay] = useState<TournamentDay | null>(null);

  // New Date / Convocatoria Wizard State
  const [isCreatingNewDay, setIsCreatingNewDay] = useState(false);
  const [wizardMode, setWizardMode] = useState<'convocatoria' | 'direct'>('convocatoria');
  const [targetPlayerCount, setTargetPlayerCount] = useState<number>(16);
  const [newDayDate, setNewDayDate] = useState(new Date().toISOString().split('T')[0]);
  const [newDayTime, setNewDayTime] = useState('20:00');
  const [checkedInIds, setCheckedInIds] = useState<string[]>([]);
  const [playerSearchQuery, setPlayerSearchQuery] = useState('');

  // Collapsible groups strip for minimalist mobile UX
  const [showGroupsExpanded, setShowGroupsExpanded] = useState(false);

  // Admin add player to open convocatoria search
  const [convSearch, setConvSearch] = useState('');
  const [showAdminPenaltyModal, setShowAdminPenaltyModal] = useState<{
    playerId: string;
    playerName: string;
    isNoShow?: boolean;
  } | null>(null);

  // Inline Player Creation in Wizard
  const [isAddingPlayerInline, setIsAddingPlayerInline] = useState(false);
  const [inlinePlayerName, setInlinePlayerName] = useState('');
  const [inlinePlayerNickname, setInlinePlayerNickname] = useState('');
  const [inlinePlayerPhone, setInlinePlayerPhone] = useState('');

  useEffect(() => {
    if (activeDay && !selectedDayId) {
      setSelectedDayId(activeDay.id);
    }
  }, [activeDay]);

  const currentDay = days.find(d => d.id === selectedDayId) || null;

  // Build maps for Handicap and Prior Days from statsList
  const { handicapMap, priorDaysMap, completedDaysCount } = useMemo(() => {
    const hMap = new Map<string, number>();
    const pMap = new Map<string, number>();
    statsList.forEach(s => {
      hMap.set(s.playerId, s.handicap);
      pMap.set(s.playerId, s.daysAttended);
    });
    const completedCount = days.filter(d => d.status === 'completed').length;
    return { handicapMap: hMap, priorDaysMap: pMap, completedDaysCount: completedCount };
  }, [statsList, days]);

  const getDayContext = (day: TournamentDay): DailyScoringContext => ({
    checkedInPlayerIds: day.checkedInPlayerIds,
    highGroupPlayerIds: day.highGroupPlayerIds,
    lowGroupPlayerIds: day.lowGroupPlayerIds,
    playerHandicapSnapshot: day.playerHandicapSnapshot,
    playerPriorDaysSnapshot: day.playerPriorDaysSnapshot,
  });

  const handleOpenWizard = () => {
    setIsCreatingNewDay(true);
    setWizardMode('convocatoria');
    setNewDayDate(new Date().toISOString().split('T')[0]);
    setNewDayTime('20:00');
    setIsAddingPlayerInline(false);
    setTargetPlayerCount(16);
    setCheckedInIds([]);
  };

  const handleToggleCheckin = (playerId: string) => {
    setCheckedInIds(prev => {
      if (prev.includes(playerId)) {
        return prev.filter(id => id !== playerId);
      } else {
        if (prev.length >= targetPlayerCount) return prev;
        return [...prev, playerId];
      }
    });
  };

  const handleSelectTopByRanking = () => {
    const sorted = [...players]
      .filter(p => p.isActive)
      .sort((a, b) => {
        const stA = statsList.find(s => s.playerId === a.id)?.currentRank ?? 999;
        const stB = statsList.find(s => s.playerId === b.id)?.currentRank ?? 999;
        return stA - stB;
      });
    setCheckedInIds(sorted.slice(0, targetPlayerCount).map(p => p.id));
  };

  const handleCreateInlinePlayer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlinePlayerName.trim()) return;

    const newPlayer: Player = {
      id: `p_${Date.now()}`,
      name: inlinePlayerName.trim(),
      nickname: inlinePlayerNickname.trim() || undefined,
      phone: inlinePlayerPhone.trim() || undefined,
      category: '5ta',
      subLevel: 'media',
      initialCategoryScore: 5,
      registeredAt: new Date().toISOString().split('T')[0],
      isActive: true,
      role: 'player',
    };

    const updatedPlayers = [...players, newPlayer];
    if (onSavePlayers) onSavePlayers(updatedPlayers);
    else StorageService.savePlayers(updatedPlayers);

    if (checkedInIds.length < targetPlayerCount) {
      setCheckedInIds(prev => [...prev, newPlayer.id]);
    }

    setInlinePlayerName('');
    setInlinePlayerNickname('');
    setInlinePlayerPhone('');
    setIsAddingPlayerInline(false);
  };

  // Start either an Open Convocatoria OR a Direct Matchday
  const handleCreateDayFromWizard = () => {
    const dayId = `jornada_${Date.now()}`;
    const fixedDayName = getOrdinalDateName(days.length);
    const isCalibrationDay = completedDaysCount < 2;

    if (wizardMode === 'convocatoria') {
      const initialRegs: MatchdayRegistration[] = checkedInIds.map((pid, idx) => {
        const p = players.find(pl => pl.id === pid);
        return {
          playerId: pid,
          playerName: p?.name || pid,
          registeredAt: new Date(Date.now() + idx * 1000).toISOString(),
          status: idx < targetPlayerCount ? 'confirmed' : 'waitlist',
        };
      });

      const newDay: TournamentDay = {
        id: dayId,
        name: fixedDayName,
        date: newDayDate,
        eventTime: newDayTime,
        status: 'registration',
        targetPlayers: targetPlayerCount,
        checkedInPlayerIds: initialRegs.filter(r => r.status === 'confirmed').map(r => r.playerId),
        registrations: initialRegs,
        isCalibrationDay,
        penalties: [],
        rounds: [],
        prelimStandings: [],
        finalStandings: [],
        createdAt: new Date().toISOString(),
      };

      onSaveDays([...days, newDay]);
      setSelectedDayId(dayId);
      setIsCreatingNewDay(false);
      return;
    }

    // Direct Start Mode
    if (checkedInIds.length !== targetPlayerCount) {
      alert(`Debes seleccionar exactamente ${targetPlayerCount} jugadores. Actualmente tienes ${checkedInIds.length}.`);
      return;
    }

    const launchedDay = buildStartedMatchday({
      dayId,
      name: fixedDayName,
      date: newDayDate,
      eventTime: newDayTime,
      orderedPlayerIds: checkedInIds,
      registrations: checkedInIds.map((pid, idx) => ({
        playerId: pid,
        playerName: players.find(p => p.id === pid)?.name || pid,
        registeredAt: new Date(Date.now() + idx * 1000).toISOString(),
        status: 'confirmed',
      })),
      penalties: [],
      isCalibrationDay,
    });

    onSaveDays([...days, launchedDay]);
    setSelectedDayId(dayId);
    setIsCreatingNewDay(false);
    setActiveRoundTab(1);
  };

  // Helper that freezes Handicaps, splits Alto/Bajo, generates Rounds 1 & 2 (or 1,2,3) and initial standings
  const buildStartedMatchday = (params: {
    dayId: string;
    name: string;
    date: string;
    eventTime?: string;
    orderedPlayerIds: string[];
    registrations: MatchdayRegistration[];
    penalties: CancellationPenalty[];
    isCalibrationDay: boolean;
    createdAt?: string;
  }): TournamentDay => {
    const participatingPlayers = params.orderedPlayerIds
      .map(id => players.find(p => p.id === id))
      .filter((p): p is Player => Boolean(p));

    const regOrderMap = new Map<string, number>(params.orderedPlayerIds.map((id, idx) => [id, idx + 1]));

    const { highGroup, lowGroup } = splitPlayersIntoGroups(participatingPlayers, {
      isCalibrationDay: params.isCalibrationDay,
      handicapMap,
      priorDaysMap,
      registrationOrderMap: regOrderMap,
    });

    const highGroupPlayerIds = highGroup.map(p => p.id);
    const lowGroupPlayerIds = lowGroup.map(p => p.id);

    const playerHandicapSnapshot: Record<string, number> = {};
    const playerPriorDaysSnapshot: Record<string, number> = {};
    participatingPlayers.forEach(p => {
      playerHandicapSnapshot[p.id] = handicapMap.get(p.id) ?? 0;
      playerPriorDaysSnapshot[p.id] = priorDaysMap.get(p.id) ?? 0;
    });

    const rounds = generateChelasPreliminaryRounds(
      params.dayId,
      highGroup,
      lowGroup,
      handicapMap,
      config.courtNames
    );

    const ctx: DailyScoringContext = {
      checkedInPlayerIds: params.orderedPlayerIds,
      highGroupPlayerIds,
      lowGroupPlayerIds,
      playerHandicapSnapshot,
      playerPriorDaysSnapshot,
    };

    const initialPrelimStandings = calculateDailyPrelimStandings(participatingPlayers, [], ctx);

    return {
      id: params.dayId,
      name: params.name,
      date: params.date,
      eventTime: params.eventTime,
      status: 'preliminaries',
      targetPlayers: participatingPlayers.length,
      checkedInPlayerIds: params.orderedPlayerIds,
      registrations: params.registrations,
      highGroupPlayerIds,
      lowGroupPlayerIds,
      playerHandicapSnapshot,
      playerPriorDaysSnapshot,
      penalties: params.penalties,
      isCalibrationDay: params.isCalibrationDay,
      rounds,
      prelimStandings: initialPrelimStandings,
      finalStandings: [],
      createdAt: params.createdAt || new Date().toISOString(),
    };
  };

  // =========================================================================
  // CONVOCATORIA ACTIONS (Register, Waitlist, Cancel with Penalty, Launch)
  // =========================================================================
  const handleRegisterPlayerInConvocatoria = (day: TournamentDay, player: Player) => {
    const regs = [...(day.registrations || [])];
    const existingActive = regs.find(r => r.playerId === player.id && r.status !== 'cancelled');
    if (existingActive) return;

    const maxSlots = day.targetPlayers || 16;
    const confirmedCount = regs.filter(r => r.status === 'confirmed').length;
    const newStatus: 'confirmed' | 'waitlist' = confirmedCount < maxSlots ? 'confirmed' : 'waitlist';

    const newReg: MatchdayRegistration = {
      playerId: player.id,
      playerName: player.name,
      registeredAt: new Date().toISOString(),
      status: newStatus,
    };

    // Keep previous cancelled entry history removed so re-register puts them at current timestamp
    const updatedRegs = [...regs.filter(r => r.playerId !== player.id), newReg];
    const confirmedIds = updatedRegs.filter(r => r.status === 'confirmed').map(r => r.playerId);

    const updatedDay: TournamentDay = {
      ...day,
      registrations: updatedRegs,
      checkedInPlayerIds: confirmedIds,
    };

    onSaveDays(days.map(d => (d.id === day.id ? updatedDay : d)));
    if (newStatus === 'confirmed') {
      confetti({ particleCount: 40, spread: 55, origin: { y: 0.7 } });
    }
  };

  const handleCancelRegistration = (
    day: TournamentDay,
    playerId: string,
    playerName: string,
    forcedPenaltyType?: CancellationPenaltyType | 'none'
  ) => {
    const regs = [...(day.registrations || [])];
    const targetReg = regs.find(r => r.playerId === playerId && r.status !== 'cancelled');
    if (!targetReg) return;

    const wasConfirmed = targetReg.status === 'confirmed';

    // Determine penalty (waitlist withdrawals have NO penalty!)
    let penaltyToAdd: CancellationPenalty | null = null;
    if (wasConfirmed) {
      if (forcedPenaltyType && forcedPenaltyType !== 'none') {
        const mapPts: Record<CancellationPenaltyType, { pts: number; label: string }> = {
          day_before: { pts: 2, label: 'Cancelación un día antes (-2 pts)' },
          same_day: { pts: 5, label: 'Cancelación el mismo día (-5 pts)' },
          two_hours_or_noshow: { pts: 10, label: 'Cancelación ≤ 2h antes o inasistencia (-10 pts)' },
        };
        const info = mapPts[forcedPenaltyType];
        penaltyToAdd = {
          id: `pen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          playerId,
          playerName,
          dayId: day.id,
          dayName: day.name,
          date: day.date,
          type: forcedPenaltyType,
          pointsDeducted: info.pts,
          reason: info.label,
          createdAt: new Date().toISOString(),
        };
      } else if (forcedPenaltyType !== 'none') {
        const autoPenalty = getCancellationPenaltyInfo(day.date, day.eventTime || '20:00');
        if (autoPenalty) {
          penaltyToAdd = {
            id: `pen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            playerId,
            playerName,
            dayId: day.id,
            dayName: day.name,
            date: day.date,
            type: autoPenalty.type,
            pointsDeducted: autoPenalty.pointsDeducted,
            reason: autoPenalty.label,
            createdAt: new Date().toISOString(),
          };
        }
      }
    }

    // Mark as cancelled
    const updatedRegs: MatchdayRegistration[] = regs.map(r =>
      r.playerId === playerId && r.status !== 'cancelled'
        ? { ...r, status: 'cancelled' as const, cancelledAt: new Date().toISOString() }
        : r
    );

    // Auto-promote first waitlisted player if a confirmed slot opened up!
    if (wasConfirmed) {
      const firstWaitlistIdx = updatedRegs.findIndex(r => r.status === 'waitlist');
      if (firstWaitlistIdx !== -1) {
        updatedRegs[firstWaitlistIdx] = {
          ...updatedRegs[firstWaitlistIdx],
          status: 'confirmed',
        };
      }
    }

    const confirmedIds = updatedRegs.filter(r => r.status === 'confirmed').map(r => r.playerId);
    const updatedPenalties = penaltyToAdd ? [...(day.penalties || []), penaltyToAdd] : day.penalties || [];

    const updatedDay: TournamentDay = {
      ...day,
      registrations: updatedRegs,
      checkedInPlayerIds: confirmedIds,
      penalties: updatedPenalties,
    };

    onSaveDays(days.map(d => (d.id === day.id ? updatedDay : d)));
  };

  const handleChangeConvocatoriaCap = (day: TournamentDay, newCap: number) => {
    const activeRegs = (day.registrations || []).filter(r => r.status !== 'cancelled');
    const cancelledRegs = (day.registrations || []).filter(r => r.status === 'cancelled');

    const rebalancedActive: MatchdayRegistration[] = activeRegs.map((r, idx) => ({
      ...r,
      status: idx < newCap ? 'confirmed' : 'waitlist',
    }));

    const updatedDay: TournamentDay = {
      ...day,
      targetPlayers: newCap,
      registrations: [...rebalancedActive, ...cancelledRegs],
      checkedInPlayerIds: rebalancedActive.filter(r => r.status === 'confirmed').map(r => r.playerId),
    };

    onSaveDays(days.map(d => (d.id === day.id ? updatedDay : d)));
  };

  const handleLaunchFromConvocatoria = (day: TournamentDay) => {
    const confirmedRegs = (day.registrations || []).filter(r => r.status === 'confirmed');
    const count = confirmedRegs.length;
    if (![8, 12, 16, 24].includes(count)) {
      alert(`Para iniciar la jornada necesitas exactamente 8, 12, 16 o 24 jugadores confirmados. Actualmente hay ${count}.`);
      return;
    }

    const launched = buildStartedMatchday({
      dayId: day.id,
      name: day.name,
      date: day.date,
      eventTime: day.eventTime,
      orderedPlayerIds: confirmedRegs.map(r => r.playerId),
      registrations: day.registrations || [],
      penalties: day.penalties || [],
      isCalibrationDay: day.isCalibrationDay ?? completedDaysCount < 2,
      createdAt: day.createdAt,
    });

    onSaveDays(days.map(d => (d.id === day.id ? launched : d)));
    setActiveRoundTab(1);
    confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
  };

  const handleAddDirectPenalty = (
    day: TournamentDay,
    playerId: string,
    playerName: string,
    type: CancellationPenaltyType
  ) => {
    const mapPts: Record<CancellationPenaltyType, { pts: number; label: string }> = {
      day_before: { pts: 2, label: 'Cancelación un día antes (-2 pts)' },
      same_day: { pts: 5, label: 'Cancelación el mismo día (-5 pts)' },
      two_hours_or_noshow: { pts: 10, label: 'Cancelación ≤ 2h antes o inasistencia (-10 pts)' },
    };
    const info = mapPts[type];
    const newPen: CancellationPenalty = {
      id: `pen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      playerId,
      playerName,
      dayId: day.id,
      dayName: day.name,
      date: day.date,
      type,
      pointsDeducted: info.pts,
      reason: info.label,
      createdAt: new Date().toISOString(),
    };
    const updatedDay: TournamentDay = {
      ...day,
      penalties: [...(day.penalties || []), newPen],
    };
    onSaveDays(days.map(d => (d.id === day.id ? updatedDay : d)));
  };

  const handleToggleWaivePenalty = (day: TournamentDay, penaltyId: string) => {
    const updatedPenalties = (day.penalties || []).map(p =>
      p.id === penaltyId ? { ...p, waived: !p.waived } : p
    );
    const updatedDay: TournamentDay = { ...day, penalties: updatedPenalties };
    onSaveDays(days.map(d => (d.id === day.id ? updatedDay : d)));
  };

  // =========================================================================
  // MATCH SCORING, DYNAMIC ROUND 3 (16p), FINALS & CLOSE DAY
  // =========================================================================
  const handleSaveMatchScore = (matchId: string, score: MatchScore) => {
    if (!currentDay) return;

    const updatedRounds = currentDay.rounds.map(round => {
      const matchIndex = round.matches.findIndex(m => m.id === matchId);
      if (matchIndex === -1) return round;

      const updatedMatches = [...round.matches];
      updatedMatches[matchIndex] = {
        ...updatedMatches[matchIndex],
        score,
        completedAt: new Date().toISOString(),
      };

      return {
        ...round,
        matches: updatedMatches,
        isCompleted: updatedMatches.every(m => m.score.completed),
      };
    });

    const ctx = getDayContext(currentDay);
    const prelimMatches = updatedRounds.filter(r => r.roundNumber <= 3).flatMap(r => r.matches);
    const participatingPlayers = players.filter(p => currentDay.checkedInPlayerIds.includes(p.id));
    const newPrelimStandings = calculateDailyPrelimStandings(participatingPlayers, prelimMatches, ctx);

    const finalRound = updatedRounds.find(r => r.roundNumber === 4);
    const newFinalStandings = finalRound
      ? calculateDailyFinalStandings(newPrelimStandings, finalRound.matches, ctx)
      : currentDay.finalStandings;

    const updatedDay: TournamentDay = {
      ...currentDay,
      rounds: updatedRounds,
      prelimStandings: newPrelimStandings,
      finalStandings: newFinalStandings,
    };

    onSaveDays(days.map(d => (d.id === currentDay.id ? updatedDay : d)));

    // Auto-switch to Tab 3 when R1 & R2 finish for 16 players so Admin can generate Round 3
    const r1Done = updatedRounds.find(r => r.roundNumber === 1)?.matches.every(m => m.score.completed);
    const r2Done = updatedRounds.find(r => r.roundNumber === 2)?.matches.every(m => m.score.completed);
    const hasR3 = Boolean(updatedRounds.find(r => r.roundNumber === 3));
    if (r1Done && r2Done && !hasR3 && currentDay.checkedInPlayerIds.length === 16) {
      setActiveRoundTab(3);
      return;
    }

    // Auto-switch to Tab 4 (Finals) once all 3 prelim rounds are completed
    const allPrelimsDone = [1, 2, 3].every(rNum => {
      const r = updatedRounds.find(round => round.roundNumber === rNum);
      return r && r.matches.every(m => m.score.completed);
    });
    if (allPrelimsDone && currentDay.status === 'preliminaries') {
      setActiveRoundTab(4);
    }
  };

  const handleGenerateRound3 = () => {
    if (!currentDay) return;
    const r1 = currentDay.rounds.find(r => r.roundNumber === 1);
    const r2 = currentDay.rounds.find(r => r.roundNumber === 2);
    if (!r1 || !r2 || !r1.matches.every(m => m.score.completed) || !r2.matches.every(m => m.score.completed)) {
      alert('Completa todos los marcadores de los Juegos 1 y 2 antes de generar el Juego 3.');
      return;
    }

    const ctx = getDayContext(currentDay);
    const participatingPlayers = players.filter(p => currentDay.checkedInPlayerIds.includes(p.id));
    const standingsAfterR2 = calculateDailyPrelimStandings(
      participatingPlayers,
      [...r1.matches, ...r2.matches],
      ctx
    );

    const dayHandicapMap = new Map<string, number>(
      Object.entries(currentDay.playerHandicapSnapshot || {})
    );

    const round3 = generateRound3For16Players(
      currentDay.id,
      r1,
      standingsAfterR2,
      participatingPlayers,
      dayHandicapMap,
      config.courtNames
    );

    const updatedRounds = [...currentDay.rounds.filter(r => r.roundNumber !== 3), round3].sort(
      (a, b) => a.roundNumber - b.roundNumber
    );

    const updatedDay: TournamentDay = {
      ...currentDay,
      rounds: updatedRounds,
      prelimStandings: standingsAfterR2,
    };

    onSaveDays(days.map(d => (d.id === currentDay.id ? updatedDay : d)));
    setActiveRoundTab(3);
  };

  const handleGenerateDailyFinals = () => {
    if (!currentDay) return;

    const prelimRounds = currentDay.rounds.filter(r => r.roundNumber <= 3);
    if (prelimRounds.length < 3 || !prelimRounds.every(r => r.matches.every(m => m.score.completed))) {
      alert('Completa todos los marcadores de los 3 juegos iniciales antes de generar las Finales.');
      return;
    }

    const ctx = getDayContext(currentDay);
    const prelimMatches = prelimRounds.flatMap(r => r.matches);
    const participatingPlayers = players.filter(p => currentDay.checkedInPlayerIds.includes(p.id));
    const prelimStandings = calculateDailyPrelimStandings(participatingPlayers, prelimMatches, ctx);

    const dayHandicapMap = new Map<string, number>(
      Object.entries(currentDay.playerHandicapSnapshot || {})
    );

    const finalRound = generateDailyFinalRound(currentDay.id, prelimStandings, config.courtNames, {
      highGroupPlayerIds: currentDay.highGroupPlayerIds,
      lowGroupPlayerIds: currentDay.lowGroupPlayerIds,
      players: participatingPlayers,
      handicapMap: dayHandicapMap,
    });

    const existingRounds = currentDay.rounds.filter(r => r.roundNumber <= 3);
    const updatedDay: TournamentDay = {
      ...currentDay,
      status: 'finals',
      rounds: [...existingRounds, finalRound],
      prelimStandings,
    };

    onSaveDays(days.map(d => (d.id === currentDay.id ? updatedDay : d)));
    setActiveRoundTab(4);
  };

  const handleCompleteDay = () => {
    if (!currentDay) return;

    const finalRound = currentDay.rounds.find(r => r.roundNumber === 4);
    if (!finalRound || !finalRound.matches.every(m => m.score.completed)) {
      alert('Completa todos los marcadores de las Finales antes de cerrar la fecha.');
      return;
    }

    const ctx = getDayContext(currentDay);
    const finalStandings = calculateDailyFinalStandings(
      currentDay.prelimStandings,
      finalRound.matches,
      ctx
    );

    const updatedDay: TournamentDay = {
      ...currentDay,
      status: 'completed',
      finalStandings,
      completedAt: new Date().toISOString(),
    };

    onSaveDays(days.map(d => (d.id === currentDay.id ? updatedDay : d)));
    confetti({ particleCount: 150, spread: 80, origin: { y: 0.6 } });
    setActiveRoundTab(99);
  };

  const filteredPlayers = players.filter(p => {
    if (!playerSearchQuery.trim()) return true;
    const q = playerSearchQuery.toLowerCase();
    return p.name.toLowerCase().includes(q) || (p.nickname && p.nickname.toLowerCase().includes(q));
  });

  const isRound1Done = currentDay?.rounds.find(r => r.roundNumber === 1)?.matches.every(m => m.score.completed) ?? false;
  const isRound2Done = currentDay?.rounds.find(r => r.roundNumber === 2)?.matches.every(m => m.score.completed) ?? false;
  const round3Obj = currentDay?.rounds.find(r => r.roundNumber === 3);
  const isRound3Done = round3Obj ? round3Obj.matches.every(m => m.score.completed) : false;
  const isFinalsDone = currentDay?.rounds.find(r => r.roundNumber === 4)?.matches.every(m => m.score.completed) ?? false;

  // Live preview of Alto/Bajo split while convocatoria is open
  const convocatoriaPreviewSplit = useMemo(() => {
    if (!currentDay || currentDay.status !== 'registration') return null;
    const confirmedRegs = (currentDay.registrations || []).filter(r => r.status === 'confirmed');
    const confirmedPlayers = confirmedRegs
      .map(r => players.find(p => p.id === r.playerId))
      .filter((p): p is Player => Boolean(p));
    if (confirmedPlayers.length < 2) return null;
    const regOrderMap = new Map(confirmedRegs.map((r, idx) => [r.playerId, idx + 1]));
    return splitPlayersIntoGroups(confirmedPlayers, {
      isCalibrationDay: currentDay.isCalibrationDay ?? completedDaysCount < 2,
      handicapMap,
      priorDaysMap,
      registrationOrderMap: regOrderMap,
    });
  }, [currentDay, players, handicapMap, priorDaysMap, completedDaysCount]);

  return (
    <div className="space-y-4 pb-20 md:pb-6 select-none">
      {/* ========================================================================= */}
      {/* SCENARIO 1: DATES LIST (NO CURRENT MATCHDAY SELECTED)                     */}
      {/* ========================================================================= */}
      {!currentDay && (
        <div className="space-y-4 animate-fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-white">
                Jornadas
              </h1>
              <p className="text-base text-[#AEAEB2] mt-0.5">
                {days.length === 0 ? 'Sin fechas aún' : `${days.length} ${days.length === 1 ? 'fecha' : 'fechas'}`}
              </p>
            </div>

            {isAdmin && (
              <button
                onClick={handleOpenWizard}
                className="min-h-[50px] px-5 rounded-2xl bg-[#30D158] active:bg-[#28B84B] text-black font-black text-base flex items-center justify-center shadow-lg shadow-[#30D158]/20 ios-touch"
              >
                <Plus className="w-5 h-5 mr-1.5 stroke-[3]" />
                Nueva Fecha
              </button>
            )}
          </div>

          {days.length > 0 ? (
            <div className="grid grid-cols-1 landscape-two-col md:grid-cols-2 gap-3.5">
              {days.map((d, idx) => {
                const isDayCompleted = d.status === 'completed';
                const isRegistrationOpen = d.status === 'registration';
                const totalMatches = d.rounds.flatMap(r => r.matches).length;
                const winnerPlayer = d.finalStandings?.[0] || null;
                const confirmedCount = isRegistrationOpen
                  ? (d.registrations || []).filter(r => r.status === 'confirmed').length
                  : d.checkedInPlayerIds.length;
                const waitlistCount = isRegistrationOpen
                  ? (d.registrations || []).filter(r => r.status === 'waitlist').length
                  : 0;

                return (
                  <div
                    key={d.id}
                    onClick={() => {
                      setSelectedDayId(d.id);
                      setActiveRoundTab(isDayCompleted ? 99 : 1);
                    }}
                    className="ios-card p-5 space-y-3 cursor-pointer hover:border-white/20 active:scale-[0.99] transition-all relative overflow-hidden group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-base font-black text-white group-hover:text-[#30D158] transition-colors">
                        {d.name || getOrdinalDateName(idx)}
                      </span>
                      {isDayCompleted ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold text-[#30D158] bg-[#30D158]/15 border border-[#30D158]/30">
                          <CheckCircle className="w-3 h-3 mr-1" /> Completada
                        </span>
                      ) : isRegistrationOpen ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider text-[#FFD60A] bg-[#FFD60A]/20 border border-[#FFD60A]/40 animate-pulse">
                          📋 Convocatoria Abierta
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider text-red-400 bg-red-600/20 border border-red-500/40 animate-pulse">
                          En Vivo
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-[#FFD60A] font-medium flex items-center space-x-2">
                      <Calendar className="w-3.5 h-3.5 opacity-80" />
                      <span>{formatSpanishDate(d.date)}</span>
                      {d.eventTime && <span className="text-[#8E8E93]">• {d.eventTime} hrs</span>}
                    </div>

                    <div className="text-xs text-[#8E8E93] flex items-center space-x-2 flex-wrap">
                      <span>🎾 {confirmedCount}/{d.targetPlayers || 16} Confirmados</span>
                      {waitlistCount > 0 && (
                        <span className="text-[#FFD60A] font-bold">• {waitlistCount} en Espera</span>
                      )}
                      {!isRegistrationOpen && <span>• {totalMatches} Partidos</span>}
                    </div>

                    {d.isCalibrationDay && (
                      <div className="text-[10px] font-bold text-[#64D2FF] bg-[#0A84FF]/10 border border-[#0A84FF]/30 px-2.5 py-1 rounded-lg inline-block">
                        🎯 Fecha de Calibración (Promedios Iniciales)
                      </div>
                    )}

                    {winnerPlayer && (
                      <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs gap-2">
                        <span className="text-[#8E8E93] flex items-center flex-shrink-0">
                          <Trophy className="w-3.5 h-3.5 text-[#FFD60A] mr-1" />
                          Líder del Día:
                        </span>
                        <span className="font-bold text-white text-right break-words">
                          {winnerPlayer.playerName}
                        </span>
                      </div>
                    )}

                    <div className="pt-2 flex items-center justify-between text-xs">
                      {!isRegistrationOpen ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setReportModalDay(d);
                          }}
                          className="font-bold text-[#64D2FF] hover:text-white flex items-center bg-[#64D2FF]/10 hover:bg-[#64D2FF]/20 px-2.5 py-1 rounded-lg border border-[#64D2FF]/30 ios-touch transition-colors"
                        >
                          <FileText className="w-3.5 h-3.5 mr-1" /> Reporte Oficial
                        </button>
                      ) : (
                        <span className="text-[#30D158] font-bold">¡Inscríbete para sumar desempate!</span>
                      )}

                      <div className="flex items-center font-semibold text-[#0A84FF] group-hover:translate-x-0.5 transition-transform">
                        {isRegistrationOpen ? 'Entrar' : 'Ver Partidos'} <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="ios-card p-10 text-center space-y-3">
              <Calendar className="w-12 h-12 text-[#FFD60A] mx-auto opacity-60" />
              <h3 className="text-lg font-bold text-white">Aún no hay fechas en el Tour</h3>
              <p className="text-xs text-[#8E8E93] max-w-sm mx-auto">
                Abre la primera convocatoria para que los jugadores confirmen asistencia (con orden de registro .0016 → .0001 y lista de espera).
              </p>
              {isAdmin && (
                <button
                  onClick={handleOpenWizard}
                  className="px-5 py-2.5 rounded-xl bg-[#30D158] text-black font-bold text-sm inline-flex items-center"
                >
                  <Plus className="w-4 h-4 mr-1.5" />
                  Abrir Primera Convocatoria
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* SCENARIO 2A: OPEN CONVOCATORIA (REGISTRATION & WAITLIST VIEW)             */}
      {/* ========================================================================= */}
      {currentDay && currentDay.status === 'registration' && (() => {
        const allRegs = currentDay.registrations || [];
        const confirmedRegs = allRegs.filter(r => r.status === 'confirmed');
        const waitlistRegs = allRegs.filter(r => r.status === 'waitlist');
        const maxSlots = currentDay.targetPlayers || 16;
        const myReg = currentPlayer
          ? allRegs.find(r => r.playerId === currentPlayer.id && r.status !== 'cancelled')
          : null;
        const myOrder = myReg && myReg.status === 'confirmed'
          ? confirmedRegs.findIndex(r => r.playerId === currentPlayer!.id) + 1
          : 0;
        const myWaitPos = myReg && myReg.status === 'waitlist'
          ? waitlistRegs.findIndex(r => r.playerId === currentPlayer!.id) + 1
          : 0;
        const currentPenaltyPreview = getCancellationPenaltyInfo(currentDay.date, currentDay.eventTime || '20:00');
        const unregisteredPlayers = players.filter(
          p =>
            p.isActive &&
            !allRegs.some(r => r.playerId === p.id && r.status !== 'cancelled') &&
            (!convSearch.trim() ||
              p.name.toLowerCase().includes(convSearch.toLowerCase()) ||
              (p.nickname && p.nickname.toLowerCase().includes(convSearch.toLowerCase())))
        );

        return (
          <div className="space-y-4 animate-fade-in">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                  <button
                    onClick={() => setSelectedDayId('')}
                    className="inline-flex items-center px-2.5 py-1 rounded-xl bg-[#1C1C1E] text-xs font-bold text-[#8E8E93] hover:text-white border border-white/10 ios-touch"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Fechas
                  </button>
                  <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-[#FFD60A]/20 text-[#FFD60A] border border-[#FFD60A]/40">
                    📋 CONVOCATORIA ABIERTA
                  </span>
                  {currentDay.isCalibrationDay && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#0A84FF]/15 text-[#64D2FF] border border-[#0A84FF]/30">
                      🎯 Fecha de Calibración
                    </span>
                  )}
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mt-1.5">
                  {currentDay.name}
                </h1>
                <p className="text-xs text-[#FFD60A] font-medium mt-0.5">
                  📅 {formatSpanishDate(currentDay.date)} • ⏰ {currentDay.eventTime || '20:00'} hrs
                </p>
              </div>

              {isAdmin && (
                <div className="flex items-center space-x-2">
                  {[8, 12, 16, 24].map(cap => (
                    <button
                      key={cap}
                      type="button"
                      onClick={() => handleChangeConvocatoriaCap(currentDay, cap)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-black border ios-touch ${
                        maxSlots === cap
                          ? 'bg-[#FFD60A] text-black border-[#FFD60A]'
                          : 'bg-[#1C1C1E] text-[#8E8E93] border-white/10 hover:text-white'
                      }`}
                    >
                      {cap}p
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Player Self-Registration Action Card */}
            {currentPlayer && (
              <div className="ios-card p-5 border-2 border-[#30D158]/30 bg-gradient-to-br from-[#1C1C1E] to-[#141416] space-y-3">
                {!myReg ? (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-black text-white">
                          {confirmedRegs.length < maxSlots
                            ? `¡Hay ${maxSlots - confirmedRegs.length} lugares disponibles!`
                            : 'Cupo de 16 lleno — Lista de Espera abierta'}
                        </h3>
                        <p className="text-xs text-[#8E8E93] mt-1 leading-relaxed">
                          {confirmedRegs.length < maxSlots
                            ? `Tu orden de registro te da puntos de desempate (si te inscribes ahora serás #${confirmedRegs.length + 1}: +${calculateRegistrationOrderBonus(confirmedRegs.length + 1, maxSlots).toFixed(4)} pts).`
                            : 'Quedarás en Lista de Espera por si algún jugador cancela, o por si se juntan 24 jugadores para abrir 6 pistas.'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRegisterPlayerInConvocatoria(currentDay, currentPlayer)}
                      className="w-full py-3.5 rounded-2xl bg-[#30D158] hover:bg-[#28B84B] text-black font-black text-sm flex items-center justify-center shadow-lg shadow-[#30D158]/20 ios-touch"
                    >
                      <UserCheck className="w-4 h-4 mr-2 stroke-[2.5]" />
                      {confirmedRegs.length < maxSlots
                        ? 'Confirmar mi Asistencia Ahora'
                        : 'Anotarme en Lista de Espera'}
                    </button>
                  </>
                ) : myReg.status === 'confirmed' ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-[#30D158] bg-[#30D158]/15 px-2.5 py-0.5 rounded-full border border-[#30D158]/30">
                          ✅ Asistencia Confirmada • Lugar #{myOrder}
                        </span>
                        <p className="text-xs text-[#E5E5EA] mt-1.5">
                          Bono de desempate por orden de registro:{' '}
                          <strong className="font-mono text-[#FFD60A]">
                            +{calculateRegistrationOrderBonus(myOrder, maxSlots).toFixed(4)}
                          </strong>
                        </p>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#FF453A]/10 border border-[#FF453A]/25 text-[11px] text-[#E5E5EA] flex items-start space-x-2">
                      <AlertTriangle className="w-4 h-4 text-[#FF9F0A] flex-shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-white">Reglas de cancelación:</strong> 1 día antes{' '}
                        <span className="text-[#FFD60A] font-bold">-2 pts</span> • Mismo día{' '}
                        <span className="text-[#FF9F0A] font-bold">-5 pts</span> • ≤2 hrs o No-Show{' '}
                        <span className="text-[#FF453A] font-bold">-10 pts</span>.
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const warn = currentPenaltyPreview
                          ? `⚠️ ATENCIÓN: Cancelar ahora aplicará la multa de "${currentPenaltyPreview.label}".\n\n¿Seguro que deseas cancelar tu lugar?`
                          : '¿Seguro que deseas cancelar tu asistencia? (Aún sin multa por anticipación).';
                        if (confirm(warn)) {
                          handleCancelRegistration(currentDay, currentPlayer.id, currentPlayer.name);
                        }
                      }}
                      className="w-full py-2.5 rounded-xl bg-[#FF453A]/15 hover:bg-[#FF453A]/25 text-[#FF453A] border border-[#FF453A]/30 font-bold text-xs flex items-center justify-center ios-touch"
                    >
                      <UserMinus className="w-3.5 h-3.5 mr-1.5" />
                      Cancelar mi Asistencia
                      {currentPenaltyPreview ? ` (${currentPenaltyPreview.pointsDeducted * -1} pts)` : ''}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#FFD60A] bg-[#FFD60A]/15 px-2.5 py-0.5 rounded-full border border-[#FFD60A]/30">
                      🕒 En Lista de Espera • Posición #{myWaitPos}
                    </span>
                    <p className="text-xs text-[#E5E5EA] leading-relaxed">
                      Si algún jugador de los {maxSlots} confirmados cancela, subirás automáticamente a cancha. También si llegan a 24 inscritos se abren 6 pistas.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm('¿Salir de la lista de espera? (No tiene penalización).')) {
                          handleCancelRegistration(currentDay, currentPlayer.id, currentPlayer.name, 'none');
                        }
                      }}
                      className="w-full py-2.5 rounded-xl bg-[#2C2C2E] text-[#8E8E93] hover:text-white font-bold text-xs ios-touch"
                    >
                      Salir de Lista de Espera
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Confirmed Players List (Ordered 1..16 with .0016 -> .0001 bonus) */}
            <div className="ios-card p-4 space-y-3 border border-white/10">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-white flex items-center">
                  <Users className="w-4 h-4 mr-1.5 text-[#30D158]" />
                  Confirmados ({confirmedRegs.length}/{maxSlots})
                </h3>
                <span className="text-[11px] text-[#8E8E93]">Orden = Bono de desempate</span>
              </div>

              {confirmedRegs.length === 0 ? (
                <p className="text-xs text-[#8E8E93] text-center py-6">
                  Aún no hay jugadores confirmados. ¡Sé el primero para llevarte +0.0016!
                </p>
              ) : (
                <div className="divide-y divide-white/5">
                  {confirmedRegs.map((reg, idx) => {
                    const order = idx + 1;
                    const bonus = calculateRegistrationOrderBonus(order, maxSlots);
                    const p = players.find(pl => pl.id === reg.playerId);
                    const st = statsList.find(s => s.playerId === reg.playerId);
                    const isHighPreview = convocatoriaPreviewSplit?.highGroup.some(hp => hp.id === reg.playerId);

                    return (
                      <div key={reg.playerId} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center space-x-2.5 min-w-0">
                          <span className="w-6 text-center font-mono text-xs font-black text-[#FFD60A]">
                            #{order}
                          </span>
                          {p?.avatar ? (
                            <img src={p.avatar} alt={reg.playerName} className="w-8 h-8 rounded-full object-cover border border-white/15" />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-[#2C2C2E] text-xs font-bold flex items-center justify-center text-[#8E8E93]">
                              {reg.playerName.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-white truncate flex items-center space-x-1.5">
                              <span>{p?.nickname || reg.playerName}</span>
                              {convocatoriaPreviewSplit && confirmedRegs.length >= 4 && (
                                <span
                                  className={`text-[9px] font-black px-1.5 py-0.5 rounded-full ${
                                    isHighPreview
                                      ? 'bg-[#FFD60A]/15 text-[#FFD60A] border border-[#FFD60A]/30'
                                      : 'bg-[#0A84FF]/15 text-[#64D2FF] border border-[#0A84FF]/30'
                                  }`}
                                >
                                  {isHighPreview ? 'ALTO' : 'BAJO'}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-[#8E8E93]">
                              {p?.name} •{' '}
                              {st && st.daysAttended > 0
                                ? `HCP ${st.handicap.toFixed(2)}`
                                : p?.category
                                ? formatCategoryLabel(p.category, p.subLevel)
                                : 'Nuevo'}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center space-x-2 flex-shrink-0">
                          <span className="font-mono text-[11px] font-bold text-[#30D158] bg-[#30D158]/10 px-2 py-0.5 rounded-lg">
                            +{bonus.toFixed(4)}
                          </span>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() =>
                                setShowAdminPenaltyModal({
                                  playerId: reg.playerId,
                                  playerName: reg.playerName,
                                })
                              }
                              className="p-1.5 rounded-lg bg-[#FF453A]/15 text-[#FF453A] hover:bg-[#FF453A]/25"
                              title="Dar de baja / Cancelación"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Waitlist Card (17+) */}
            {waitlistRegs.length > 0 && (
              <div className="ios-card p-4 space-y-2.5 border border-[#FFD60A]/30 bg-[#FFD60A]/5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-[#FFD60A] flex items-center">
                    <Clock className="w-4 h-4 mr-1.5" />
                    Lista de Espera ({waitlistRegs.length})
                  </h3>
                  <span className="text-[10px] text-[#E5E5EA]">
                    Entran por baja o al juntar 24 (6 pistas)
                  </span>
                </div>
                <div className="divide-y divide-white/5">
                  {waitlistRegs.map((reg, idx) => (
                    <div key={reg.playerId} className="py-2 flex items-center justify-between text-xs">
                      <div className="flex items-center space-x-2">
                        <span className="font-mono font-bold text-[#FFD60A]">Espera #{idx + 1}</span>
                        <span className="font-semibold text-white">{reg.playerName}</span>
                      </div>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => handleCancelRegistration(currentDay, reg.playerId, reg.playerName, 'none')}
                          className="text-[11px] text-[#FF453A] hover:underline"
                        >
                          Quitar
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Admin Quick-Add Players & Launch Button */}
            {isAdmin && (
              <div className="ios-card p-4 space-y-3 border border-white/10">
                <div className="text-xs font-bold text-[#8E8E93] uppercase tracking-wider">
                  Panel Admin • Inscribir Jugadores Manualmente
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#8E8E93] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={convSearch}
                    onChange={(e) => setConvSearch(e.target.value)}
                    placeholder="Buscar jugador para agregar..."
                    className="w-full bg-[#2C2C2E] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white outline-none focus:border-[#30D158]"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                  {unregisteredPlayers.map(p => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleRegisterPlayerInConvocatoria(currentDay, p)}
                      className="px-2.5 py-1.5 rounded-xl bg-[#2C2C2E] hover:bg-[#30D158]/20 hover:border-[#30D158] border border-white/10 text-xs font-semibold text-white ios-touch"
                    >
                      + {p.nickname || p.name}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => handleLaunchFromConvocatoria(currentDay)}
                  disabled={![8, 12, 16, 24].includes(confirmedRegs.length)}
                  className={`w-full py-4 rounded-2xl font-black text-sm flex items-center justify-center transition-all ios-touch ${
                    [8, 12, 16, 24].includes(confirmedRegs.length)
                      ? 'bg-[#30D158] text-black shadow-lg shadow-[#30D158]/25'
                      : 'bg-[#2C2C2E] text-[#8E8E93] cursor-not-allowed'
                  }`}
                >
                  <Play className="w-4 h-4 mr-2 fill-current" />
                  {[8, 12, 16, 24].includes(confirmedRegs.length)
                    ? `Cerrar Convocatoria e Iniciar (${confirmedRegs.length} Jugadores • Alto y Bajo)`
                    : `Necesitas 8, 12, 16 o 24 confirmados (actual: ${confirmedRegs.length})`}
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* SCENARIO 2B: ACTIVE / COMPLETED MATCHDAY VIEW                             */}
      {/* ========================================================================= */}
      {currentDay && currentDay.status !== 'registration' && (
        <div className="space-y-4 animate-fade-in">
          {/* Top Navigation Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 pb-1">
            <div>
              <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                <button
                  onClick={() => setSelectedDayId('')}
                  className="inline-flex items-center px-2.5 py-1 rounded-xl bg-[#1C1C1E] text-xs font-bold text-[#8E8E93] hover:text-white border border-white/10 ios-touch mr-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5 mr-1" />
                  Fechas
                </button>

                <span className="text-xs font-semibold text-[#FFD60A] bg-[#FFD60A]/15 px-2.5 py-0.5 rounded-full border border-[#FFD60A]/30">
                  {formatSpanishDate(currentDay.date)}
                </span>

                {currentDay.status !== 'completed' && (
                  <div className="flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full bg-red-600/20 border border-red-500/50 animate-pulse">
                    <span className="h-2 w-2 rounded-full bg-red-500" />
                    <span className="text-[10px] font-black uppercase tracking-wider text-red-400">
                      EN VIVO
                    </span>
                  </div>
                )}

                <span className="text-xs text-[#8E8E93]">
                  {currentDay.checkedInPlayerIds.length} jugadores • {Math.floor(currentDay.checkedInPlayerIds.length / 4)} pistas
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mt-1">
                {currentDay.name}
              </h1>
            </div>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => setReportModalDay(currentDay)}
                className="px-3 py-2 rounded-xl bg-[#64D2FF]/15 text-[#64D2FF] hover:bg-[#64D2FF]/25 border border-[#64D2FF]/30 font-bold text-xs flex items-center ios-touch shadow-sm"
              >
                <FileText className="w-3.5 h-3.5 mr-1" />
                Reporte
              </button>

              {isAdmin && (
                <button
                  onClick={handleOpenWizard}
                  className="px-3.5 py-2 rounded-xl bg-[#30D158] active:bg-[#28B84B] text-black font-bold text-xs flex items-center ios-touch"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Nueva Fecha
                </button>
              )}
            </div>
          </div>

          {/* Collapsible Color-coded Grupo Alto & Grupo Bajo Strip (progressive disclosure!) */}
          {currentDay.highGroupPlayerIds && currentDay.lowGroupPlayerIds && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowGroupsExpanded(prev => !prev)}
                className="w-full min-h-[46px] px-4 rounded-2xl bg-[#1C1C1E] border border-white/15 flex items-center justify-between text-base font-bold text-white ios-touch"
              >
                <span>
                  <span className="text-[#FFD60A]">Alto ({currentDay.highGroupPlayerIds.length})</span>
                  <span className="text-[#8E8E93] mx-2">•</span>
                  <span className="text-[#64D2FF]">Bajo ({currentDay.lowGroupPlayerIds.length})</span>
                </span>
                <span className="text-sm text-[#0A84FF] font-semibold">
                  {showGroupsExpanded ? 'Ocultar' : 'Ver grupos'}
                </span>
              </button>

              {showGroupsExpanded && (
                <div className="grid grid-cols-1 landscape-two-col sm:grid-cols-2 gap-2.5 animate-fade-in">
                  <div className="p-3.5 rounded-2xl bg-[#FFD60A]/10 border border-[#FFD60A]/35">
                    <div className="text-sm font-black uppercase tracking-wider text-[#FFD60A] mb-2">
                      🔥 Grupo Alto
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {currentDay.highGroupPlayerIds.map(pid => {
                        const pl = players.find(p => p.id === pid);
                        return (
                          <span key={pid} className="text-sm font-semibold bg-black/60 text-white px-2.5 py-1 rounded-xl border border-[#FFD60A]/30">
                            {pl?.nickname || pl?.name || pid}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#0A84FF]/10 border border-[#0A84FF]/35">
                    <div className="text-sm font-black uppercase tracking-wider text-[#64D2FF] mb-2">
                      ⚡ Grupo Bajo
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {currentDay.lowGroupPlayerIds.map(pid => {
                        const pl = players.find(p => p.id === pid);
                        return (
                          <span key={pid} className="text-sm font-semibold bg-black/60 text-white px-2.5 py-1 rounded-xl border border-[#0A84FF]/30">
                            {pl?.nickname || pl?.name || pid}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Round Segmented Control: [1] [2] [3] [Fin] [Tabla] */}
          <div className="ios-segmented-control grid grid-cols-5">
            {[
              { tab: 1, label: '1', done: isRound1Done },
              { tab: 2, label: '2', done: isRound2Done },
              { tab: 3, label: '3', done: isRound3Done },
              { tab: 4, label: 'Fin', done: isFinalsDone },
              { tab: 99, label: 'Tabla', done: false },
            ].map(item => (
              <button
                key={item.tab}
                onClick={() => setActiveRoundTab(item.tab)}
                className={`ios-segmented-item min-h-[46px] flex items-center justify-center gap-0.5 ${
                  activeRoundTab === item.tab ? 'active' : ''
                } ${item.done ? 'text-[#30D158]' : ''}`}
              >
                <span className="font-bold text-base">
                  {item.label}
                </span>
                {item.done && <span className="text-sm text-[#30D158] font-black">✓</span>}
              </button>
            ))}
          </div>

          {/* PRELIMINARY ROUNDS 1, 2, 3 */}
          {[1, 2, 3].includes(activeRoundTab) && (
            <div className="space-y-3">
              {activeRoundTab === 3 && !round3Obj ? (
                <div className="ios-card p-8 text-center space-y-3 border border-[#FFD60A]/30">
                  <Zap className="w-12 h-12 text-[#FFD60A] mx-auto opacity-85" />
                  <h4 className="text-base font-bold text-white">
                    Juego 3 • Cruce de Pistas por Puntos
                  </h4>
                  <p className="text-xs text-[#8E8E93] max-w-md mx-auto leading-relaxed">
                    Al concluir los Juegos 1 y 2, la pareja #1 de Pista 1 enfrenta a la #1 de Pista 2 en Grupo Alto (y Pista 3 vs Pista 4 en Grupo Bajo). Entre los 4 restantes de cada grupo se arman la 3ª y 4ª pareja por puntaje.
                  </p>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={handleGenerateRound3}
                      disabled={!isRound1Done || !isRound2Done}
                      className={`px-5 py-3 rounded-2xl font-black text-sm inline-flex items-center ios-touch ${
                        isRound1Done && isRound2Done
                          ? 'bg-[#FFD60A] text-black shadow-lg shadow-[#FFD60A]/25'
                          : 'bg-[#2C2C2E] text-[#8E8E93] cursor-not-allowed'
                      }`}
                    >
                      <Zap className="w-4 h-4 mr-1.5" />
                      {isRound1Done && isRound2Done
                        ? 'Generar Juego 3 Ahora'
                        : 'Completa Juegos 1 y 2 para desbloquear'}
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between text-xs text-[#8E8E93] px-1">
                    <span className="font-semibold text-white">
                      {currentDay.rounds.find(r => r.roundNumber === activeRoundTab)?.name ||
                        `Juego ${activeRoundTab} de 3`}
                    </span>
                    <span>Al mejor de 7 games (3-3 → TB a 7/10)</span>
                  </div>

                  <div className="grid grid-cols-1 landscape-two-col md:grid-cols-2 gap-3.5">
                    {currentDay.rounds
                      .find(r => r.roundNumber === activeRoundTab)
                      ?.matches.map(match => (
                        <MatchCard
                          key={match.id}
                          match={match}
                          isAdmin={isAdmin}
                          onOpenScoreModal={(m) => setActiveScoreMatch(m)}
                          statsList={statsList}
                          currentDay={currentDay}
                        />
                      ))}
                  </div>
                </>
              )}
            </div>
          )}

          {/* ROUND 4: FINALES Y CRUCES DEL DÍA */}
          {activeRoundTab === 4 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <div>
                  <span className="text-sm font-bold text-white">Finales y Cruces del Día</span>
                  <p className="text-[11px] text-[#8E8E93]">
                    3° Alto vs 2° Bajo (0.7× / 1.3×) • 4° Alto vs 1° Bajo (0.6× / 1.4×)
                  </p>
                </div>

                {isAdmin &&
                  currentDay.status !== 'completed' &&
                  currentDay.rounds.find(r => r.roundNumber === 4) && (
                    <button
                      onClick={handleCompleteDay}
                      className="px-3.5 py-1.5 rounded-xl bg-[#30D158] text-black font-black text-xs ios-touch shadow-md shadow-[#30D158]/20"
                    >
                      Cerrar Fecha y Guardar
                    </button>
                  )}
              </div>

              {currentDay.rounds.find(r => r.roundNumber === 4) ? (
                <div className="grid grid-cols-1 landscape-two-col md:grid-cols-2 gap-3.5">
                  {currentDay.rounds
                    .find(r => r.roundNumber === 4)
                    ?.matches.map(match => (
                      <MatchCard
                        key={match.id}
                        match={match}
                        isAdmin={isAdmin}
                        onOpenScoreModal={(m) => setActiveScoreMatch(m)}
                        statsList={statsList}
                        currentDay={currentDay}
                      />
                    ))}
                </div>
              ) : (
                <div className="ios-card p-8 text-center space-y-3">
                  <Flame className="w-12 h-12 text-[#FFD60A] mx-auto opacity-80" />
                  <h4 className="text-base font-bold text-white">Finales y Cruces Alto vs Bajo</h4>
                  <p className="text-xs text-[#8E8E93] max-w-md mx-auto">
                    Al concluir los 3 juegos iniciales, se generan las 4 finales del día con los multiplicadores oficiales de ascenso/descenso.
                  </p>
                  {isAdmin && (
                    <button
                      onClick={handleGenerateDailyFinals}
                      disabled={!isRound1Done || !isRound2Done || !isRound3Done}
                      className={`px-5 py-3 rounded-2xl font-black text-sm inline-flex items-center ios-touch ${
                        isRound1Done && isRound2Done && isRound3Done
                          ? 'bg-[#FFD60A] text-black shadow-lg shadow-[#FFD60A]/20'
                          : 'bg-[#2C2C2E] text-[#8E8E93] cursor-not-allowed'
                      }`}
                    >
                      <Flame className="w-4 h-4 mr-1.5 stroke-[2.5]" />
                      Generar Finales del Día
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 99: TABLA DEL DÍA */}
          {activeRoundTab === 99 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between px-1">
                <div>
                  <span className="text-sm font-bold text-white">
                    {currentDay.status === 'completed' ? '🏆 Resultados Finales de la Fecha' : 'Posiciones en Vivo del Día'}
                  </span>
                  <p className="text-[11px] text-[#8E8E93]">
                    Base + Final Ponderada + Desempates acumulados
                  </p>
                </div>

                <button
                  onClick={() => setReportModalDay(currentDay)}
                  className="px-3 py-1.5 rounded-xl bg-[#64D2FF]/15 text-[#64D2FF] hover:bg-[#64D2FF]/25 border border-[#64D2FF]/30 font-bold text-xs ios-touch flex items-center"
                >
                  <FileText className="w-3.5 h-3.5 mr-1" />
                  Reporte
                </button>
              </div>

              <div className="ios-grouped-list divide-y divide-white/5">
                {(currentDay.finalStandings?.length > 0
                  ? currentDay.finalStandings
                  : currentDay.prelimStandings
                ).map((ps, idx) => {
                  const isHigh = ps.group === 'high';
                  const isLow = ps.group === 'low';
                  const pl = players.find(p => p.id === ps.playerId);

                  return (
                    <div key={ps.playerId} className="ios-grouped-row flex items-center justify-between py-3 px-4 gap-2">
                      <div className="flex items-center space-x-3 min-w-0 flex-1">
                        <span className={`text-xs font-mono font-black w-6 text-center ${
                          idx === 0 ? 'text-[#FFD60A]' : idx === 1 ? 'text-[#E5E5EA]' : idx === 2 ? 'text-[#FF9F0A]' : 'text-[#8E8E93]'
                        }`}>
                          #{idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-white flex items-center flex-wrap gap-1.5 leading-tight">
                            <span>{pl?.nickname ? `${ps.playerName} ("${pl.nickname}")` : ps.playerName}</span>
                            {isHigh && (
                              <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-[#FFD60A]/15 text-[#FFD60A] border border-[#FFD60A]/30">
                                ALTO #{ps.groupRank || '-'}
                              </span>
                            )}
                            {isLow && (
                              <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-[#0A84FF]/15 text-[#64D2FF] border border-[#0A84FF]/30">
                                BAJO #{ps.groupRank || '-'}
                              </span>
                            )}
                            {ps.isCalibrating && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-white/10 text-[#E5E5EA]">
                                🎯 Calib.
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#8E8E93] mt-0.5 flex flex-wrap gap-x-2">
                            <span>{ps.matchesWon}V-{ps.matchesLost}D</span>
                            <span>• Prelim: {ps.basePoints}g</span>
                            {ps.finalWeightedPoints > 0 && (
                              <span className="text-[#FFD60A]">
                                • Final: +{ps.finalWeightedPoints.toFixed(1)} (×{(ps.finalMultiplierApplied ?? 1).toFixed(1)})
                              </span>
                            )}
                            {ps.registrationBonus > 0 && (
                              <span className="text-[#64D2FF]">
                                • Reg #{ps.registrationOrder}: +{ps.registrationBonus.toFixed(4)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="font-mono text-sm font-black text-[#30D158]">
                          {formatScoreDisplay(ps.totalDailyScore)}
                        </div>
                        <div className="text-[10px] text-[#8E8E93]">PTS DÍA</div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Penalties section for this day */}
              {((currentDay.penalties && currentDay.penalties.length > 0) || isAdmin) && (
                <div className="ios-card p-4 space-y-2.5 border border-[#FF453A]/25">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-[#FF453A] flex items-center">
                      <Shield className="w-3.5 h-3.5 mr-1.5" />
                      Multas por Cancelación / Inasistencia
                    </span>
                    {isAdmin && (
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          const pid = e.target.value;
                          if (!pid) return;
                          const p = players.find(pl => pl.id === pid);
                          if (p) {
                            setShowAdminPenaltyModal({
                              playerId: p.id,
                              playerName: p.name,
                              isNoShow: true,
                            });
                          }
                          e.target.value = '';
                        }}
                        className="bg-[#2C2C2E] text-white text-[11px] font-bold px-2.5 py-1 rounded-lg border border-white/15"
                      >
                        <option value="">+ Registrar Multa / No-Show...</option>
                        {players.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {currentDay.penalties && currentDay.penalties.length > 0 ? (
                    <div className="divide-y divide-white/5">
                      {currentDay.penalties.map(pen => (
                        <div key={pen.id} className="py-2 flex items-center justify-between text-xs">
                          <div>
                            <span className={`font-bold ${pen.waived ? 'line-through text-[#8E8E93]' : 'text-white'}`}>
                              {pen.playerName}
                            </span>
                            <span className="text-[#8E8E93] ml-2 text-[11px]">{pen.reason}</span>
                          </div>
                          <div className="flex items-center space-x-2">
                            <span className={`font-mono font-black ${pen.waived ? 'text-[#8E8E93]' : 'text-[#FF453A]'}`}>
                              {pen.waived ? 'Perdonada' : `-${pen.pointsDeducted} pts`}
                            </span>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => handleToggleWaivePenalty(currentDay, pen.id)}
                                className="text-[10px] px-2 py-0.5 rounded bg-[#2C2C2E] text-[#64D2FF] font-bold"
                              >
                                {pen.waived ? 'Reactivar' : 'Perdonar'}
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#8E8E93]">Sin multas registradas en esta jornada.</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* ADMIN PENALTY / CANCELLATION MODAL                                        */}
      {/* ========================================================================= */}
      {showAdminPenaltyModal && currentDay && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="bg-[#1C1C1E] border border-white/15 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-white">
                {showAdminPenaltyModal.isNoShow ? 'Registrar Multa' : 'Cancelar Lugar de Jugador'}
              </h3>
              <button
                onClick={() => setShowAdminPenaltyModal(null)}
                className="w-8 h-8 rounded-full bg-[#2C2C2E] flex items-center justify-center text-[#8E8E93]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#E5E5EA]">
              Jugador: <strong className="text-white">{showAdminPenaltyModal.playerName}</strong>. Selecciona la penalización a aplicar:
            </p>

            <div className="space-y-2">
              {!showAdminPenaltyModal.isNoShow && (
                <button
                  type="button"
                  onClick={() => {
                    handleCancelRegistration(currentDay, showAdminPenaltyModal.playerId, showAdminPenaltyModal.playerName, 'none');
                    setShowAdminPenaltyModal(null);
                  }}
                  className="w-full py-3 px-4 rounded-2xl bg-[#2C2C2E] hover:bg-[#3A3A3C] text-white text-xs font-bold text-left flex justify-between"
                >
                  <span>Sin penalización (aviso anticipado / justificado)</span>
                  <span className="text-[#30D158]">0 pts</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (showAdminPenaltyModal.isNoShow) {
                    handleAddDirectPenalty(currentDay, showAdminPenaltyModal.playerId, showAdminPenaltyModal.playerName, 'day_before');
                  } else {
                    handleCancelRegistration(currentDay, showAdminPenaltyModal.playerId, showAdminPenaltyModal.playerName, 'day_before');
                  }
                  setShowAdminPenaltyModal(null);
                }}
                className="w-full py-3 px-4 rounded-2xl bg-[#FFD60A]/15 border border-[#FFD60A]/30 text-white text-xs font-bold text-left flex justify-between"
              >
                <span>Canceló un día antes</span>
                <span className="text-[#FFD60A] font-mono">-2 pts</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (showAdminPenaltyModal.isNoShow) {
                    handleAddDirectPenalty(currentDay, showAdminPenaltyModal.playerId, showAdminPenaltyModal.playerName, 'same_day');
                  } else {
                    handleCancelRegistration(currentDay, showAdminPenaltyModal.playerId, showAdminPenaltyModal.playerName, 'same_day');
                  }
                  setShowAdminPenaltyModal(null);
                }}
                className="w-full py-3 px-4 rounded-2xl bg-[#FF9F0A]/15 border border-[#FF9F0A]/30 text-white text-xs font-bold text-left flex justify-between"
              >
                <span>Canceló el mismo día del evento</span>
                <span className="text-[#FF9F0A] font-mono">-5 pts</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (showAdminPenaltyModal.isNoShow) {
                    handleAddDirectPenalty(currentDay, showAdminPenaltyModal.playerId, showAdminPenaltyModal.playerName, 'two_hours_or_noshow');
                  } else {
                    handleCancelRegistration(currentDay, showAdminPenaltyModal.playerId, showAdminPenaltyModal.playerName, 'two_hours_or_noshow');
                  }
                  setShowAdminPenaltyModal(null);
                }}
                className="w-full py-3 px-4 rounded-2xl bg-[#FF453A]/15 border border-[#FF453A]/30 text-white text-xs font-bold text-left flex justify-between"
              >
                <span>Canceló ≤ 2 horas antes o No-Show</span>
                <span className="text-[#FF453A] font-mono">-10 pts</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* FULLSCREEN NEW DAY / CONVOCATORIA WIZARD MODAL                            */}
      {/* ========================================================================= */}
      {isCreatingNewDay && (
        <div className="fixed inset-0 z-[100] bg-[#000000] text-white flex flex-col justify-between overflow-y-auto select-none animate-fade-in">
          <div className="sticky top-0 z-20 bg-black/90 backdrop-blur-xl border-b border-white/10 px-4 sm:px-6 py-3.5 flex items-center justify-between">
            <button
              onClick={() => setIsCreatingNewDay(false)}
              className="px-3.5 py-1.5 rounded-full bg-[#1C1C1E] text-[#8E8E93] hover:text-white text-xs font-semibold border border-white/10 ios-touch"
            >
              Cancelar
            </button>
            <div className="text-center">
              <span className="text-xs font-bold text-[#FFD60A]">Chelas Open Padel Tour</span>
              <h2 className="text-sm font-bold text-white">
                🎾 Programar {getOrdinalDateName(days.length)}
              </h2>
            </div>
            <button
              onClick={() => setIsCreatingNewDay(false)}
              className="w-8 h-8 rounded-full bg-[#1C1C1E] text-[#8E8E93] hover:text-white flex items-center justify-center border border-white/10 ios-touch"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="max-w-lg w-full mx-auto px-4 sm:px-6 py-4 space-y-5 flex-1">
            {/* Mode Switcher: Open Convocatoria vs Direct Launch */}
            <div className="ios-segmented-control grid grid-cols-2 p-1 bg-[#1C1C1E] rounded-2xl border border-white/10">
              <button
                type="button"
                onClick={() => setWizardMode('convocatoria')}
                className={`ios-segmented-item py-2.5 text-xs font-bold ${
                  wizardMode === 'convocatoria' ? 'active shadow-lg' : 'text-[#8E8E93]'
                }`}
              >
                📋 Abrir Convocatoria
              </button>
              <button
                type="button"
                onClick={() => setWizardMode('direct')}
                className={`ios-segmented-item py-2.5 text-xs font-bold ${
                  wizardMode === 'direct' ? 'active shadow-lg' : 'text-[#8E8E93]'
                }`}
              >
                ⚡ Iniciar Directo
              </button>
            </div>

            {completedDaysCount < 2 && (
              <div className="p-3 rounded-2xl bg-[#0A84FF]/15 border border-[#0A84FF]/30 text-xs text-[#E5E5EA]">
                🎯 <strong className="text-[#64D2FF]">Fecha de Calibración ({completedDaysCount + 1} de 2):</strong> Los grupos Alto y Bajo se dividirán según la categoría declarada en el registro (6ta–4ta).
              </div>
            )}

            {/* Date & Time */}
            <div className="bg-[#1C1C1E] p-4 rounded-2xl border border-white/10 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-[#8E8E93] font-medium block mb-1">📅 Fecha:</label>
                  <input
                    type="date"
                    value={newDayDate}
                    onChange={(e) => setNewDayDate(e.target.value)}
                    className="w-full bg-[#2C2C2E] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs text-[#8E8E93] font-medium block mb-1">⏰ Hora inicio:</label>
                  <input
                    type="time"
                    value={newDayTime}
                    onChange={(e) => setNewDayTime(e.target.value)}
                    className="w-full bg-[#2C2C2E] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white font-semibold"
                  />
                </div>
              </div>
            </div>

            {/* Target Player Count */}
            <div className="bg-[#1C1C1E] p-4 rounded-2xl border border-white/10 space-y-2.5">
              <label className="text-xs font-semibold uppercase text-[#8E8E93] tracking-wider block">
                Cupo de la Jornada:
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[8, 12, 16, 24].map((num) => {
                  const courts = num / 4;
                  const isSelected = targetPlayerCount === num;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => {
                        setTargetPlayerCount(num);
                        if (wizardMode === 'direct' && checkedInIds.length > num) {
                          setCheckedInIds(checkedInIds.slice(0, num));
                        }
                      }}
                      className={`py-3 px-2 rounded-xl text-center transition-all ios-touch border ${
                        isSelected
                          ? 'bg-[#30D158] text-black font-black border-[#30D158]'
                          : 'bg-[#2C2C2E] border-white/5 text-white'
                      }`}
                    >
                      <div className="text-base font-black">{num}</div>
                      <div className="text-[10px] opacity-80">{courts} Pistas</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Pre-selection (Required in direct mode) */}
            <div className="bg-[#1C1C1E] p-4 rounded-2xl border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase text-[#8E8E93] tracking-wider">
                  {wizardMode === 'convocatoria'
                    ? `Pre-inscritos opcionales (${checkedInIds.length}/${targetPlayerCount})`
                    : `Participantes en orden de registro (${checkedInIds.length}/${targetPlayerCount})`}
                </label>
                <button
                  type="button"
                  onClick={handleSelectTopByRanking}
                  className="text-xs text-[#0A84FF] font-bold hover:underline"
                >
                  Auto Top {targetPlayerCount}
                </button>
              </div>

              <div className="flex items-center space-x-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[#8E8E93] absolute left-3 top-3" />
                  <input
                    type="text"
                    value={playerSearchQuery}
                    onChange={(e) => setPlayerSearchQuery(e.target.value)}
                    placeholder="Buscar jugador o apodo..."
                    className="w-full bg-[#2C2C2E] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddingPlayerInline(prev => !prev)}
                  className="px-3 py-2 rounded-xl bg-[#2C2C2E] text-xs font-bold text-[#30D158] border border-white/10 flex items-center"
                >
                  <UserPlus className="w-3.5 h-3.5 mr-1" /> + Nuevo
                </button>
              </div>

              {isAddingPlayerInline && (
                <form onSubmit={handleCreateInlinePlayer} className="p-3 bg-[#2C2C2E] rounded-xl border border-[#30D158]/40 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Nombre Completo *"
                      value={inlinePlayerName}
                      onChange={(e) => setInlinePlayerName(e.target.value)}
                      required
                      className="bg-[#1C1C1E] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      placeholder="Apodo"
                      value={inlinePlayerNickname}
                      onChange={(e) => setInlinePlayerNickname(e.target.value)}
                      className="bg-[#1C1C1E] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <input
                    type="tel"
                    placeholder="WhatsApp"
                    value={inlinePlayerPhone}
                    onChange={(e) => setInlinePlayerPhone(e.target.value)}
                    className="w-full bg-[#1C1C1E] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  <button type="submit" className="w-full py-2 rounded-lg bg-[#30D158] text-black font-black text-xs">
                    Guardar e Inscribir
                  </button>
                </form>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto p-1 bg-[#2C2C2E]/60 rounded-xl border border-white/5">
                {filteredPlayers.map((p) => {
                  const idx = checkedInIds.indexOf(p.id);
                  const isChecked = idx !== -1;
                  const st = statsList.find(s => s.playerId === p.id);

                  return (
                    <div
                      key={p.id}
                      onClick={() => handleToggleCheckin(p.id)}
                      className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer text-xs transition-all border ${
                        isChecked
                          ? 'bg-[#30D158]/20 text-white font-bold border-[#30D158]/50'
                          : 'bg-[#1C1C1E] text-[#8E8E93] hover:text-white border-white/5'
                      }`}
                    >
                      <div className="min-w-0 flex-1 pr-2">
                        <div className="text-white font-bold truncate">
                          {isChecked ? `#${idx + 1} ` : ''}
                          {p.nickname || p.name}
                        </div>
                        <div className="text-[10px] text-[#8E8E93] truncate">
                          {p.name} • {st && st.daysAttended > 0 ? `HCP ${st.handicap.toFixed(2)}` : formatCategoryLabel(p.category, p.subLevel)}
                        </div>
                      </div>
                      {isChecked ? (
                        <CheckCircle className="w-4 h-4 text-[#30D158] flex-shrink-0" />
                      ) : (
                        <div className="w-4 h-4 rounded-full border border-white/20 flex-shrink-0" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="sticky bottom-0 z-20 bg-black/95 backdrop-blur-xl border-t border-white/10 px-4 sm:px-6 py-4 pb-8 sm:pb-6">
            <div className="max-w-lg mx-auto">
              <button
                type="button"
                onClick={handleCreateDayFromWizard}
                disabled={wizardMode === 'direct' && checkedInIds.length !== targetPlayerCount}
                className={`w-full h-14 sm:h-16 rounded-2xl font-black text-base flex items-center justify-center transition-all ios-touch ${
                  wizardMode === 'convocatoria' || checkedInIds.length === targetPlayerCount
                    ? 'bg-[#30D158] text-black shadow-[0_0_25px_rgba(48,209,88,0.45)]'
                    : 'bg-[#1C1C1E] text-[#8E8E93] border border-white/10 cursor-not-allowed'
                }`}
              >
                {wizardMode === 'convocatoria' ? (
                  <>📋 Abrir Convocatoria ({targetPlayerCount} Lugares + Lista de Espera)</>
                ) : checkedInIds.length === targetPlayerCount ? (
                  <>
                    <Play className="w-5 h-5 mr-2 fill-current" />
                    Iniciar Jornada ({checkedInIds.length} Jugadores)
                  </>
                ) : (
                  <span className="text-xs sm:text-sm">
                    Selecciona {targetPlayerCount - checkedInIds.length} jugadores más para iniciar
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SCORE CAPTURE MODAL */}
      <ScoreModal
        match={activeScoreMatch}
        isOpen={Boolean(activeScoreMatch)}
        onClose={() => setActiveScoreMatch(null)}
        onSaveScore={handleSaveMatchScore}
        players={players}
        statsList={statsList}
      />

      {/* OFFICIAL REPORT MODAL */}
      {reportModalDay && (
        <MatchdayReportModal
          day={reportModalDay}
          players={players}
          statsList={statsList}
          config={config}
          isAdmin={isAdmin}
          onClose={() => setReportModalDay(null)}
        />
      )}
    </div>
  );
};
