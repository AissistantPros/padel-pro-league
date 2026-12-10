import React, { useState } from 'react';
import { Trophy, ChevronRight, HelpCircle, Sparkles, Globe, Zap, Info, Calendar, Award, CheckCircle2, Flame, Clock, FileText } from 'lucide-react';
import type { PlayerIntelligenceStats, TournamentConfig, TournamentDay, Player } from '../types/index.ts';
import { formatScoreDisplay, formatCategoryLabel } from '../utils/tieBreakerEngine.ts';
import { PlayerDetailModal } from './PlayerDetailModal.tsx';
import { MatchdayReportModal } from './MatchdayReportModal.tsx';

interface StandingsTableProps {
  stats: PlayerIntelligenceStats[];
  days: TournamentDay[];
  players: Player[];
  config: TournamentConfig;
  isAdmin?: boolean;
  onSelectPlayerForIntelligence: (playerId: string) => void;
  onChangeRankingSystem: (system: 'bayesian' | 'total_points' | 'avg_points' | 'handicap') => void;
}

export const StandingsTable: React.FC<StandingsTableProps> = ({
  stats,
  days,
  players,
  config,
  isAdmin = false,
  onSelectPlayerForIntelligence,
}) => {
  const [selectedPlayerForDetail, setSelectedPlayerForDetail] = useState<PlayerIntelligenceStats | null>(null);
  const [showCriteriaModal, setShowCriteriaModal] = useState(false);
  const [showHistoricalModal, setShowHistoricalModal] = useState(false);
  const [selectedReportDay, setSelectedReportDay] = useState<TournamentDay | null>(null);
  const [viewScope, setViewScope] = useState<'current' | 'matchdays'>('current');
  const [selectedMatchdayId, setSelectedMatchdayId] = useState<string>(
    days.length > 0 ? days[days.length - 1].id : ''
  );
  const [sortBy, setSortBy] = useState<'total' | 'handicap'>('total');

  // Overall current tournament stats (sortable by Total Points or Handicap)
  const sortedStats = [...stats].sort((a, b) => {
    if (sortBy === 'handicap') {
      if (b.handicap !== a.handicap) return b.handicap - a.handicap;
      return b.totalChampionshipPoints - a.totalChampionshipPoints;
    }
    if (b.totalChampionshipPoints !== a.totalChampionshipPoints) {
      return b.totalChampionshipPoints - a.totalChampionshipPoints;
    }
    if (b.handicap !== a.handicap) return b.handicap - a.handicap;
    return b.winRatePercentage - a.winRatePercentage;
  });

  // Career historical all-time sorted stats
  const historicalStats = [...stats].sort((a, b) => {
    if (b.bayesianRating !== a.bayesianRating) {
      return b.bayesianRating - a.bayesianRating;
    }
    return b.totalChampionshipPoints - a.totalChampionshipPoints;
  });

  const selectedDay = days.find(d => d.id === selectedMatchdayId) || (days.length > 0 ? days[days.length - 1] : null);

  const getPlayerAvatar = (playerId: string) => {
    const p = players.find(pl => pl.id === playerId);
    return p?.avatar;
  };

  const getPlayerNickname = (playerId: string) => {
    const p = players.find(pl => pl.id === playerId);
    return p?.nickname;
  };

  return (
    <div className="space-y-4 pb-20 md:pb-6">
      {/* iOS Large Title Header */}
      <div className="pt-1 pb-1">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {viewScope === 'current' ? 'Clasificación' : 'Fechas del Torneo'}
            </h1>
            <p className="text-xs font-medium text-[#8E8E93] mt-0.5">
              {viewScope === 'current' 
                ? `${stats.length} jugadores inscritos • ${config.editionName || 'Chelas Open Padel Tour'}`
                : `${days.length} ${days.length === 1 ? 'fecha registrada' : 'fechas registradas'}`}
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => setShowHistoricalModal(true)}
              className="px-3 py-1.5 rounded-full bg-[#1C1C1E] text-[#8E8E93] hover:text-white flex items-center space-x-1.5 text-xs font-semibold border border-white/10 ios-touch"
              title="Récords Históricos Globales"
            >
              <Globe className="w-3.5 h-3.5 text-[#64D2FF]" />
              <span className="hidden sm:inline">Histórico</span>
            </button>

            <button
              onClick={() => setShowCriteriaModal(true)}
              className="w-8 h-8 rounded-full bg-[#1C1C1E] text-[#8E8E93] hover:text-white flex items-center justify-center border border-white/10 ios-touch"
              title="Criterios de desempate"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* iOS Native Segmented Control */}
        <div className="ios-segmented-control mt-3">
          <button
            onClick={() => setViewScope('current')}
            className={`ios-segmented-item ${viewScope === 'current' ? 'active' : ''}`}
          >
            🏆 Tabla General
          </button>
          <button
            onClick={() => setViewScope('matchdays')}
            className={`ios-segmented-item ${viewScope === 'matchdays' ? 'active' : ''}`}
          >
            📅 Fechas Anteriores
          </button>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 1. VIEW SCOPE: CURRENT TOURNAMENT OVERALL STANDINGS       */}
      {/* ======================================================== */}
      {viewScope === 'current' && (
        <>
          {/* Quick Sort Toggle: Total Points vs Handicap (Promedio por Fecha) */}
          {sortedStats.length > 0 && (
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  onClick={() => setSortBy('total')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ios-touch ${
                    sortBy === 'total'
                      ? 'bg-[#30D158]/20 text-[#30D158] border-[#30D158]/40'
                      : 'bg-[#1C1C1E] text-[#8E8E93] border-white/10'
                  }`}
                >
                  🏆 Puntos Totales
                </button>
                <button
                  type="button"
                  onClick={() => setSortBy('handicap')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ios-touch ${
                    sortBy === 'handicap'
                      ? 'bg-[#FFD60A]/20 text-[#FFD60A] border-[#FFD60A]/40'
                      : 'bg-[#1C1C1E] text-[#8E8E93] border-white/10'
                  }`}
                >
                  ⚡ Handicap (Prom/Fecha)
                </button>
              </div>
              <span className="text-[10px] text-[#8E8E93] hidden sm:inline">
                El Handicap define Grupo Alto / Grupo Bajo cada semana
              </span>
            </div>
          )}

          {sortedStats.length === 0 ? (
            <div className="ios-card p-10 text-center space-y-3">
              <Trophy className="w-12 h-12 text-[#8E8E93] mx-auto opacity-50" />
              <h3 className="text-lg font-bold text-white">Sin datos registrados</h3>
              <p className="text-xs text-[#8E8E93] max-w-xs mx-auto">
                Ve a la pestaña <strong>Jornada</strong> para arrancar los primeros partidos.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Inset Grouped List */}
              <div className="block md:hidden">
                <div className="ios-grouped-list divide-y divide-white/5">
                  {sortedStats.map((player, idx) => {
                    const rank = idx + 1;
                    const isPodium1 = rank === 1 && player.totalMatchesPlayed > 0;
                    const isPodium2 = rank === 2 && player.totalMatchesPlayed > 0;
                    const isPodium3 = rank === 3 && player.totalMatchesPlayed > 0;

                    return (
                      <div
                        key={player.playerId}
                        onClick={() => setSelectedPlayerForDetail(player)}
                        className="ios-grouped-row cursor-pointer flex items-center justify-between py-3.5 px-4 active:bg-[#2C2C2E] transition-colors"
                      >
                        {/* Left: Position Rank & Avatar */}
                        <div className="flex items-center space-x-3 min-w-0 flex-1">
                          <div className="w-6 text-center flex-shrink-0">
                            {isPodium1 ? (
                              <span className="text-base font-bold text-[#FFD60A]">1º</span>
                            ) : isPodium2 ? (
                              <span className="text-base font-bold text-[#E5E5EA]">2º</span>
                            ) : isPodium3 ? (
                              <span className="text-base font-bold text-[#FF9F0A]">3º</span>
                            ) : (
                              <span className="text-sm font-semibold text-[#8E8E93]">{rank}</span>
                            )}
                          </div>

                          {player.avatar ? (
                            <img
                              src={player.avatar}
                              alt={player.playerName}
                              className="w-11 h-11 rounded-full object-cover border border-white/10 bg-[#2C2C2E] flex-shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-full bg-[#2C2C2E] text-[#8E8E93] font-bold text-xs flex items-center justify-center flex-shrink-0 border border-white/10">
                              {player.playerName.slice(0, 2).toUpperCase()}
                            </div>
                          )}

                          <div className="min-w-0 flex-1 pr-2">
                            <div className="text-base font-semibold text-white break-words leading-tight flex items-center flex-wrap gap-1">
                              <span>{player.playerName}</span>
                              {player.isCalibrating && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#0A84FF]/15 text-[#64D2FF] border border-[#0A84FF]/30">
                                  🎯 {player.daysAttended}/2
                                </span>
                              )}
                              {player.totalPenaltyPoints > 0 && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#FF453A]/15 text-[#FF453A] border border-[#FF453A]/30">
                                  -{player.totalPenaltyPoints} multa
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#8E8E93] mt-0.5 break-words">
                              {player.nickname ? `"${player.nickname}" • ` : ''}
                              {player.daysAttended > 0
                                ? `HCP ${player.handicap.toFixed(2)} • ${player.daysAttended}f`
                                : formatCategoryLabel(player.category, player.subLevel)}
                            </div>
                          </div>
                        </div>

                        {/* Right: Score */}
                        <div className="flex items-center space-x-2 flex-shrink-0">
                          <div className="text-right">
                            <div className={`font-mono text-base font-bold ${sortBy === 'handicap' ? 'text-[#FFD60A]' : 'text-[#30D158]'}`}>
                              {sortBy === 'handicap'
                                ? player.handicap.toFixed(2)
                                : formatScoreDisplay(player.totalChampionshipPoints)}
                            </div>
                            <div className="text-[10px] text-[#8E8E93] font-medium uppercase tracking-wider">
                              {sortBy === 'handicap' ? 'HCP' : 'PTS'}
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[#8E8E93]" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Desktop / iPad Table */}
              <div className="hidden md:block ios-card overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#1C1C1E] text-[#8E8E93] text-xs uppercase tracking-wider font-bold border-b border-white/10">
                      <th className="py-3.5 px-4 text-center w-16">Pos</th>
                      <th className="py-3.5 px-4">Jugador</th>
                      <th className="py-3.5 px-3 text-center">Fechas</th>
                      <th className="py-3.5 px-3 text-center">Récord</th>
                      <th className="py-3.5 px-3 text-center">Handicap</th>
                      <th className="py-3.5 px-3 text-center">Desempate</th>
                      <th className="py-3.5 px-3 text-center">Multas</th>
                      <th className="py-3.5 px-5 text-right">Puntos Totales</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-sm">
                    {sortedStats.map((player, idx) => {
                      const rank = idx + 1;
                      const isPodium1 = rank === 1 && player.totalMatchesPlayed > 0;
                      const isPodium2 = rank === 2 && player.totalMatchesPlayed > 0;
                      const isPodium3 = rank === 3 && player.totalMatchesPlayed > 0;

                      return (
                        <tr
                          key={player.playerId}
                          onClick={() => setSelectedPlayerForDetail(player)}
                          className="hover:bg-[#2C2C2E]/60 cursor-pointer transition-colors"
                        >
                          <td className="py-3.5 px-4 text-center font-bold">
                            {isPodium1 ? (
                              <span className="text-[#FFD60A]">👑 1</span>
                            ) : isPodium2 ? (
                              <span className="text-[#E5E5EA]">🥈 2</span>
                            ) : isPodium3 ? (
                              <span className="text-[#FF9F0A]">🥉 3</span>
                            ) : (
                              <span className="text-[#8E8E93]">{rank}</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center space-x-3">
                              {player.avatar ? (
                                <img
                                  src={player.avatar}
                                  alt={player.playerName}
                                  className="w-10 h-10 rounded-full object-cover border border-white/10 bg-[#2C2C2E]"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-full bg-[#2C2C2E] text-[#8E8E93] font-bold text-xs flex items-center justify-center">
                                  {player.playerName.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div>
                                <div className="font-semibold text-white flex items-center space-x-1.5">
                                  <span>{player.playerName}</span>
                                  {player.isCalibrating && (
                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#0A84FF]/15 text-[#64D2FF] border border-[#0A84FF]/30">
                                      🎯 Calib {player.daysAttended}/2
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-[#8E8E93]">
                                  {player.nickname ? `"${player.nickname}" • ` : ''}
                                  {formatCategoryLabel(player.category, player.subLevel)}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-center text-white font-medium">{player.daysAttended}</td>
                          <td className="py-3.5 px-3 text-center font-mono text-[#8E8E93]">{player.totalMatchesWon}V - {player.totalMatchesLost}D</td>
                          <td className="py-3.5 px-3 text-center font-mono font-bold text-[#FFD60A]">
                            {player.daysAttended > 0 ? player.handicap.toFixed(2) : '-'}
                          </td>
                          <td className="py-3.5 px-3 text-center font-mono text-xs text-[#30D158]">
                            {player.totalDecimalBonus >= 0 ? `+${player.totalDecimalBonus.toFixed(4)}` : player.totalDecimalBonus.toFixed(4)}
                          </td>
                          <td className="py-3.5 px-3 text-center font-mono text-xs">
                            {player.totalPenaltyPoints > 0 ? (
                              <span className="text-[#FF453A] font-bold">-{player.totalPenaltyPoints}</span>
                            ) : (
                              <span className="text-[#8E8E93]">0</span>
                            )}
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono font-bold text-base text-[#30D158]">
                            {formatScoreDisplay(player.totalChampionshipPoints)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}

      {/* ======================================================== */}
      {/* 2. VIEW SCOPE: MATCHDAYS OF THE CURRENT TOURNAMENT        */}
      {/* ======================================================== */}
      {viewScope === 'matchdays' && (
        <div className="space-y-4">
          {days.length === 0 ? (
            <div className="ios-card p-10 text-center space-y-3">
              <Calendar className="w-12 h-12 text-[#8E8E93] mx-auto opacity-50" />
              <h3 className="text-lg font-bold text-white">Sin fechas registradas</h3>
              <p className="text-xs text-[#8E8E93] max-w-xs mx-auto">
                Las fechas disputadas en este torneo aparecerán aquí con sus resultados y posiciones.
              </p>
            </div>
          ) : (
            <>
              {/* Horizontal Date Selector */}
              <div className="flex items-center space-x-2 overflow-x-auto pb-1 scrollbar-none">
                {days.map((d, index) => {
                  const isSelected = (selectedDay?.id === d.id);
                  const isDone = d.status === 'completed';

                  return (
                    <button
                      key={d.id}
                      onClick={() => setSelectedMatchdayId(d.id)}
                      className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all whitespace-nowrap ios-touch flex items-center space-x-1.5 border ${
                        isSelected
                          ? 'bg-[#FFD60A] text-black border-[#FFD60A] shadow-md'
                          : 'bg-[#1C1C1E] text-white border-white/10 hover:border-white/20'
                      }`}
                    >
                      <span>{d.name || `Fecha #${index + 1}`}</span>
                      {isDone && <span className="text-[10px] opacity-80">✓</span>}
                    </button>
                  );
                })}
              </div>

              {selectedDay && (
                <div className="space-y-4">
                  {/* Matchday Header Card */}
                  <div className="ios-card p-4 flex items-center justify-between">
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-semibold text-[#FFD60A]">
                          🎾 {selectedDay.name}
                        </span>
                        <span className="text-xs text-[#8E8E93]">
                          {selectedDay.date}
                        </span>
                      </div>
                      <div className="text-xs text-[#8E8E93] mt-1">
                        {selectedDay.checkedInPlayerIds.length} jugadores • {selectedDay.rounds.length} rondas
                      </div>
                    </div>

                    <div className="flex items-center space-x-2">
                      <button
                        type="button"
                        onClick={() => setSelectedReportDay(selectedDay)}
                        className="px-3 py-1.5 rounded-xl bg-[#64D2FF]/15 text-[#64D2FF] hover:bg-[#64D2FF]/25 border border-[#64D2FF]/30 text-xs font-bold flex items-center ios-touch shadow-sm"
                        title="Ver Reporte Oficial Completo"
                      >
                        <FileText className="w-3.5 h-3.5 mr-1" />
                        Reporte Oficial
                      </button>

                      {selectedDay.status === 'completed' ? (
                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#30D158]/15 text-[#30D158] border border-[#30D158]/30 flex items-center">
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Finalizada
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#FF9F0A]/15 text-[#FF9F0A] border border-[#FF9F0A]/30 flex items-center">
                          <Clock className="w-3.5 h-3.5 mr-1" /> En Progreso
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Day Standings Table */}
                  <div className="space-y-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#8E8E93] px-1 block">
                      Posiciones Oficiales de la Fecha
                    </span>

                    {(selectedDay.finalStandings?.length > 0 || selectedDay.prelimStandings?.length > 0) ? (
                      <div className="ios-grouped-list divide-y divide-white/5">
                        {(selectedDay.finalStandings?.length > 0 ? selectedDay.finalStandings : selectedDay.prelimStandings).map((ps, idx) => {
                          const rank = idx + 1;
                          const avatar = getPlayerAvatar(ps.playerId);
                          const nickname = getPlayerNickname(ps.playerId);
                          const isGold = rank === 1;
                          const isSilver = rank === 2;
                          const isBronze = rank === 3;

                          return (
                            <div key={ps.playerId} className="ios-grouped-row flex items-center justify-between py-3 px-4">
                              <div className="flex items-center space-x-3 min-w-0 flex-1">
                                <span className="w-5 text-center font-bold text-xs">
                                  {isGold ? '🥇' : isSilver ? '🥈' : isBronze ? '🥉' : `#${rank}`}
                                </span>

                                {avatar ? (
                                  <img src={avatar} alt={ps.playerName} className="w-9 h-9 rounded-full object-cover border border-white/10" />
                                ) : (
                                  <div className="w-9 h-9 rounded-full bg-[#2C2C2E] text-[#8E8E93] font-bold text-xs flex items-center justify-center border border-white/10">
                                    {ps.playerName.slice(0, 2).toUpperCase()}
                                  </div>
                                )}

                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-semibold text-white break-words leading-tight">
                                    {ps.playerName}
                                  </div>
                                  <div className="text-xs text-[#8E8E93] break-words">
                                    {nickname ? `"${nickname}" • ` : ''}{ps.matchesWon}V - {ps.matchesLost}D ({ps.gamesWon} games)
                                  </div>
                                </div>
                              </div>

                              <div className="text-right pl-2">
                                <div className="font-mono text-sm font-bold text-[#30D158]">
                                  {formatScoreDisplay(ps.totalDailyScore || ps.prelimTotalScore || 0)}
                                </div>
                                <div className="text-[10px] text-[#8E8E93]">PTS DÍA</div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="ios-card p-6 text-center text-xs text-[#8E8E93]">
                        La tabla de posiciones de esta fecha se computará al finalizar todos los partidos.
                      </div>
                    )}
                  </div>

                  {/* Day Matches Breakdown */}
                  <div className="space-y-3 pt-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#8E8E93] px-1 block">
                      Partidos y Marcadores de la Fecha
                    </span>

                    {selectedDay.rounds.map((round) => (
                      <div key={round.roundNumber} className="space-y-2">
                        <div className="text-xs font-bold text-white px-1">
                          {round.name || `Ronda ${round.roundNumber}`}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {round.matches.map((m) => {
                            const isDone = m.score.completed;
                            const winA = isDone && m.score.winner === 'teamA';
                            const winB = isDone && m.score.winner === 'teamB';

                            return (
                              <div key={m.id} className="ios-card p-3 space-y-2 border border-white/5">
                                <div className="flex items-center justify-between text-[11px] text-[#8E8E93]">
                                  <span>🎾 {m.courtNumber ? `Pista ${m.courtNumber}` : (m.courtName?.replace(/Cancha/g, 'Pista') || 'Pista')}</span>
                                  <span>{isDone ? 'Finalizado' : 'Pendiente'}</span>
                                </div>

                                <div className="space-y-1.5">
                                  <div className={`p-2 rounded-xl flex items-center justify-between text-xs ${
                                    winA ? 'bg-[#30D158]/15 font-bold text-white' : 'bg-[#2C2C2E] text-white'
                                  }`}>
                                    <span className="break-words font-semibold pr-2 leading-tight">{m.teamA.player1Name} & {m.teamA.player2Name}</span>
                                    <span className="font-mono font-bold text-sm pl-2 flex-shrink-0">{isDone ? m.score.scoreA : '-'}</span>
                                  </div>

                                  <div className={`p-2 rounded-xl flex items-center justify-between text-xs ${
                                    winB ? 'bg-[#30D158]/15 font-bold text-white' : 'bg-[#2C2C2E] text-white'
                                  }`}>
                                    <span className="break-words font-semibold pr-2 leading-tight">{m.teamB.player1Name} & {m.teamB.player2Name}</span>
                                    <span className="font-mono font-bold text-sm pl-2 flex-shrink-0">{isDone ? m.score.scoreB : '-'}</span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Detail Half Sheet Modal */}
      {selectedPlayerForDetail && (
        <PlayerDetailModal
          player={selectedPlayerForDetail}
          onClose={() => setSelectedPlayerForDetail(null)}
          onOpenRadar={(playerId) => onSelectPlayerForIntelligence(playerId)}
        />
      )}

      {/* Historical All-Time Career Modal */}
      {showHistoricalModal && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-lg bg-[#1C1C1E] border-t sm:border border-white/10 rounded-t-[28px] sm:rounded-[28px] p-6 text-white shadow-2xl z-10 max-h-[85vh] overflow-y-auto space-y-4 animate-slide-up">
            <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mb-2 sm:hidden" />

            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <div>
                <span className="text-xs font-semibold text-[#64D2FF]">Historial Multitorneo</span>
                <h3 className="text-lg font-bold text-white">Récords y Ranking Histórico</h3>
              </div>
              <button
                onClick={() => setShowHistoricalModal(false)}
                className="text-xs text-[#8E8E93] hover:text-white px-2.5 py-1 bg-[#2C2C2E] rounded-lg"
              >
                Cerrar
              </button>
            </div>

            <p className="text-xs text-[#8E8E93]">
              Clasificación acumulada ponderada por el algoritmo bayesiano a lo largo de todas las ediciones disputadas:
            </p>

            <div className="ios-grouped-list divide-y divide-white/5 max-h-96 overflow-y-auto">
              {historicalStats.map((player, idx) => (
                <div key={player.playerId} className="ios-grouped-row flex items-center justify-between py-3 px-4">
                  <div className="flex items-center space-x-3 min-w-0 flex-1">
                    <span className="text-xs font-mono font-bold text-[#8E8E93] w-5">#{idx + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-white break-words leading-tight">{player.playerName}</div>
                      <div className="text-xs text-[#8E8E93] break-words">
                        {player.daysAttended} fechas • {player.totalMatchesWon}V-{player.totalMatchesLost}D ({player.winRatePercentage}%)
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="font-mono text-sm font-bold text-[#FFD60A]">
                      {player.bayesianRating.toFixed(2)} PI
                    </div>
                    <div className="text-[10px] text-[#8E8E93]">
                      {formatScoreDisplay(player.totalChampionshipPoints)} pts
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Clean iOS Criteria & Rules Modal */}
      {showCriteriaModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
          <div className="ios-card w-full max-w-md p-6 space-y-4 border border-white/10 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Reglamento Chelas Open Tour</h3>
              <button
                onClick={() => setShowCriteriaModal(false)}
                className="text-xs text-[#8E8E93] hover:text-white px-2.5 py-1 bg-[#2C2C2E] rounded-lg"
              >
                Cerrar
              </button>
            </div>
            <div className="space-y-2.5 text-xs text-[#E5E5EA] leading-relaxed">
              <div className="p-3 bg-[#2C2C2E] rounded-xl">
                <strong className="text-[#FFD60A] block mb-1">1. Grupos Alto y Bajo (Handicap)</strong>
                Cada semana se divide a los asistentes a la mitad por su <strong>Handicap</strong> (promedio de puntos por fecha jugada). En las primeras 2 fechas se usa tu categoría inicial; jugadores nuevos desde la Fecha 3 entran al fondo y no reciben bonos extra durante sus primeras 2 fechas.
              </div>
              <div className="p-3 bg-[#2C2C2E] rounded-xl">
                <strong className="text-[#30D158] block mb-1">2. Formato del Día (Al mejor de 7 games)</strong>
                3 juegos iniciales + 1 Final. En empate 3-3 se juega tie-break a 7 (dif. 2, tope 10 sin diferencia).
                <ul className="mt-1 space-y-0.5 text-[#8E8E93]">
                  <li>• Final Alto (1+4 vs 2+3) y Final Bajo (5+8 vs 6+7): <strong className="text-white">1.0×</strong></li>
                  <li>• Cruce 3° Alto vs 2° Bajo: <strong className="text-[#FFD60A]">0.7× Alto</strong> vs <strong className="text-[#30D158]">1.3× Bajo</strong></li>
                  <li>• Cruce 4° Alto vs 1° Bajo: <strong className="text-[#FFD60A]">0.6× Alto</strong> vs <strong className="text-[#30D158]">1.4× Bajo</strong></li>
                </ul>
              </div>
              <div className="p-3 bg-[#2C2C2E] rounded-xl">
                <strong className="text-[#64D2FF] block mb-1">3. Desempates Acumulativos</strong>
                <ul className="space-y-0.5 text-[#8E8E93]">
                  <li>• Récord 3 juegos: +0.05 (3V), +0.03 (2V), +0.01 (1V) y -0.01 (1D), -0.03 (2D), -0.05 (3D).</li>
                  <li>• Marcador 6-1 o 7-0: <strong className="text-[#30D158]">+0.05</strong> al ganar / <strong className="text-[#FF453A]">-0.05</strong> al perder.</li>
                  <li>• Diferencia ≥2 pts handicap en prelims: <strong className="text-[#30D158]">+0.002</strong> al ganar / <strong className="text-[#FF453A]">-0.001</strong> al perder.</li>
                  <li>• Orden de registro a la jornada: <strong className="text-white">+0.0016</strong> (1°) hasta <strong className="text-white">+0.0001</strong> (16°).</li>
                </ul>
              </div>
              <div className="p-3 bg-[#FF453A]/10 border border-[#FF453A]/30 rounded-xl">
                <strong className="text-[#FF453A] block mb-1">4. Penalizaciones por Cancelación</strong>
                1 día antes: <strong>-2 pts</strong> • Mismo día: <strong>-5 pts</strong> • ≤2h antes o No-Show: <strong>-10 pts</strong>.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Official Matchday Report Modal */}
      {selectedReportDay && (
        <MatchdayReportModal
          day={selectedReportDay}
          players={players}
          statsList={stats}
          config={config}
          isAdmin={isAdmin}
          onClose={() => setSelectedReportDay(null)}
        />
      )}
    </div>
  );
};
