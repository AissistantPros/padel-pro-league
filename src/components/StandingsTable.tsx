import React, { useState } from 'react';
import {
  Trophy,
  ChevronRight,
  Info,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
} from 'lucide-react';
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
  const [selectedReportDay, setSelectedReportDay] = useState<TournamentDay | null>(null);
  const [viewScope, setViewScope] = useState<'current' | 'matchdays'>('current');
  const [sortBy, setSortBy] = useState<'total' | 'handicap'>('total');
  const [selectedMatchdayId, setSelectedMatchdayId] = useState<string>(
    days.length > 0 ? days[days.length - 1].id : ''
  );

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

  const selectedDay = days.find(d => d.id === selectedMatchdayId) || (days.length > 0 ? days[days.length - 1] : null);

  const getPlayerAvatar = (playerId: string) => players.find(pl => pl.id === playerId)?.avatar;
  const getPlayerNickname = (playerId: string) => players.find(pl => pl.id === playerId)?.nickname;

  return (
    <div className="space-y-5 pb-6 select-none">
      {/* Clean iOS Large Title Header */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-3xl font-bold tracking-tight text-white">
              {viewScope === 'current' ? 'Tabla' : 'Fechas'}
            </h1>
            <p className="text-base text-[#AEAEB2] mt-0.5">
              {viewScope === 'current'
                ? `${stats.length} ${stats.length === 1 ? 'jugador' : 'jugadores'}`
                : `${days.length} ${days.length === 1 ? 'jornada' : 'jornadas'}`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowCriteriaModal(true)}
            className="h-11 px-4 rounded-full bg-[#1C1C1E] text-white border border-white/15 flex items-center gap-2 text-sm font-semibold ios-touch flex-shrink-0"
            aria-label="Ver reglas del torneo"
          >
            <Info className="w-5 h-5 text-[#FFD60A]" />
            <span>Reglas</span>
          </button>
        </div>

        {/* Clean 2-Option iOS Segmented Control */}
        <div className="ios-segmented-control">
          <button
            type="button"
            onClick={() => setViewScope('current')}
            className={`ios-segmented-item ${viewScope === 'current' ? 'active' : ''}`}
          >
            General
          </button>
          <button
            type="button"
            onClick={() => setViewScope('matchdays')}
            className={`ios-segmented-item ${viewScope === 'matchdays' ? 'active' : ''}`}
          >
            Por Fecha
          </button>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 1. OVERALL STANDINGS (MINIMALIST & 40+ READABLE)         */}
      {/* ======================================================== */}
      {viewScope === 'current' && (
        <>
          {sortedStats.length > 0 && (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSortBy('total')}
                className={`min-h-[46px] px-4 rounded-2xl text-base font-bold border transition-all ios-touch ${
                  sortBy === 'total'
                    ? 'bg-[#30D158]/20 text-[#30D158] border-[#30D158]/50'
                    : 'bg-[#1C1C1E] text-[#AEAEB2] border-white/10'
                }`}
              >
                Puntos
              </button>
              <button
                type="button"
                onClick={() => setSortBy('handicap')}
                className={`min-h-[46px] px-4 rounded-2xl text-base font-bold border transition-all ios-touch ${
                  sortBy === 'handicap'
                    ? 'bg-[#FFD60A]/20 text-[#FFD60A] border-[#FFD60A]/50'
                    : 'bg-[#1C1C1E] text-[#AEAEB2] border-white/10'
                }`}
              >
                Handicap
              </button>
            </div>
          )}

          {sortedStats.length === 0 ? (
            <div className="ios-card p-8 text-center space-y-3">
              <Trophy className="w-12 h-12 text-[#FFD60A] mx-auto opacity-70" />
              <h3 className="text-xl font-bold text-white">Torneo listo para arrancar</h3>
              <p className="text-base text-[#AEAEB2] max-w-sm mx-auto leading-relaxed">
                Cuando se inscriban jugadores y comience la primera fecha, aquí verás las posiciones.
              </p>
            </div>
          ) : (
            <div className="ios-grouped-list">
              {sortedStats.map((player, idx) => {
                const rank = idx + 1;
                const displayName = player.nickname || player.playerName;
                const subtitle =
                  player.daysAttended > 0
                    ? `HCP ${player.handicap.toFixed(2)} • ${player.daysAttended} ${player.daysAttended === 1 ? 'fecha' : 'fechas'}`
                    : formatCategoryLabel(player.category, player.subLevel);

                return (
                  <button
                    key={player.playerId}
                    type="button"
                    onClick={() => setSelectedPlayerForDetail(player)}
                    className="ios-grouped-row w-full text-left justify-between gap-3 min-h-[72px]"
                  >
                    {/* Left: Rank + Avatar + Name */}
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-8 text-center flex-shrink-0">
                        <span
                          className={`text-lg font-black ${
                            rank === 1 && player.totalMatchesPlayed > 0
                              ? 'text-[#FFD60A]'
                              : rank === 2 && player.totalMatchesPlayed > 0
                              ? 'text-white'
                              : rank === 3 && player.totalMatchesPlayed > 0
                              ? 'text-[#FF9F0A]'
                              : 'text-[#AEAEB2]'
                          }`}
                        >
                          {rank}
                        </span>
                      </div>

                      {player.avatar ? (
                        <img
                          src={player.avatar}
                          alt={player.playerName}
                          className="w-12 h-12 rounded-full object-cover border border-white/15 bg-[#2C2C2E] flex-shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-full bg-[#2C2C2E] text-white font-bold text-base flex items-center justify-center flex-shrink-0 border border-white/10">
                          {displayName.slice(0, 2).toUpperCase()}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="text-lg font-bold text-white truncate leading-snug">
                          {displayName}
                        </div>
                        <div className="text-sm text-[#AEAEB2] truncate mt-0.5">
                          {subtitle}
                          {player.totalPenaltyPoints > 0 && (
                            <span className="text-[#FF453A] font-semibold"> • -{player.totalPenaltyPoints} multa</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Big Clear Score */}
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <div className="text-right">
                        <div
                          className={`font-mono text-xl font-black ${
                            sortBy === 'handicap' ? 'text-[#FFD60A]' : 'text-[#30D158]'
                          }`}
                        >
                          {sortBy === 'handicap'
                            ? player.daysAttended > 0
                              ? player.handicap.toFixed(2)
                              : '—'
                            : formatScoreDisplay(player.totalChampionshipPoints)}
                        </div>
                        <div className="text-xs text-[#AEAEB2] font-semibold uppercase">
                          {sortBy === 'handicap' ? 'HCP' : 'PTS'}
                        </div>
                      </div>
                      <ChevronRight className="w-5 h-5 text-[#8E8E93]" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ======================================================== */}
      {/* 2. MATCHDAYS HISTORY                                     */}
      {/* ======================================================== */}
      {viewScope === 'matchdays' && (
        <div className="space-y-4">
          {days.length === 0 ? (
            <div className="ios-card p-8 text-center space-y-3">
              <Calendar className="w-12 h-12 text-[#AEAEB2] mx-auto opacity-60" />
              <h3 className="text-xl font-bold text-white">Sin fechas jugadas</h3>
              <p className="text-base text-[#AEAEB2] max-w-sm mx-auto">
                Aquí aparecerán los resultados de cada jornada del Tour.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {days.map((d, index) => {
                  const isSelected = selectedDay?.id === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setSelectedMatchdayId(d.id)}
                      className={`min-h-[44px] px-4 rounded-2xl text-base font-bold transition-all whitespace-nowrap ios-touch border ${
                        isSelected
                          ? 'bg-[#FFD60A] text-black border-[#FFD60A]'
                          : 'bg-[#1C1C1E] text-white border-white/10'
                      }`}
                    >
                      {d.name || `Fecha ${index + 1}`}
                    </button>
                  );
                })}
              </div>

              {selectedDay && (
                <div className="space-y-4">
                  <div className="ios-card p-4 flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <div className="text-lg font-bold text-white">{selectedDay.name}</div>
                      <div className="text-sm text-[#AEAEB2] mt-0.5">
                        {selectedDay.date} • {selectedDay.checkedInPlayerIds.length} jugadores
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedReportDay(selectedDay)}
                        className="h-11 px-3.5 rounded-xl bg-[#0A84FF]/20 text-[#64D2FF] border border-[#0A84FF]/35 text-sm font-bold flex items-center gap-1.5 ios-touch"
                      >
                        <FileText className="w-4 h-4" />
                        <span>Reporte</span>
                      </button>

                      {selectedDay.status === 'completed' ? (
                        <span className="h-11 px-3 rounded-xl text-sm font-bold bg-[#30D158]/15 text-[#30D158] border border-[#30D158]/30 flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4" /> Lista
                        </span>
                      ) : (
                        <span className="h-11 px-3 rounded-xl text-sm font-bold bg-[#FF9F0A]/15 text-[#FF9F0A] border border-[#FF9F0A]/30 flex items-center gap-1">
                          <Clock className="w-4 h-4" /> Activa
                        </span>
                      )}
                    </div>
                  </div>

                  {(selectedDay.finalStandings?.length > 0 || selectedDay.prelimStandings?.length > 0) ? (
                    <div className="ios-grouped-list">
                      {(selectedDay.finalStandings?.length > 0
                        ? selectedDay.finalStandings
                        : selectedDay.prelimStandings
                      ).map((ps, idx) => {
                        const avatar = getPlayerAvatar(ps.playerId);
                        const nickname = getPlayerNickname(ps.playerId);
                        return (
                          <div key={ps.playerId} className="ios-grouped-row justify-between gap-3 min-h-[66px]">
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <span className="w-7 text-center font-bold text-base text-[#FFD60A]">
                                {idx + 1}
                              </span>
                              {avatar ? (
                                <img src={avatar} alt={ps.playerName} className="w-11 h-11 rounded-full object-cover border border-white/10" />
                              ) : (
                                <div className="w-11 h-11 rounded-full bg-[#2C2C2E] text-white font-bold text-sm flex items-center justify-center">
                                  {ps.playerName.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="text-base font-bold text-white truncate">
                                  {nickname || ps.playerName}
                                </div>
                                <div className="text-sm text-[#AEAEB2]">
                                  {ps.matchesWon}V - {ps.matchesLost}D • {ps.gamesWon} games
                                </div>
                              </div>
                            </div>
                            <div className="font-mono text-lg font-black text-[#30D158] flex-shrink-0">
                              {formatScoreDisplay(ps.totalDailyScore || ps.prelimTotalScore || 0)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="ios-card p-6 text-center text-base text-[#AEAEB2]">
                      La tabla se mostrará cuando inicien los partidos.
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Player Detail Half Sheet */}
      {selectedPlayerForDetail && (
        <PlayerDetailModal
          player={selectedPlayerForDetail}
          onClose={() => setSelectedPlayerForDetail(null)}
          onOpenRadar={(playerId) => onSelectPlayerForIntelligence(playerId)}
        />
      )}

      {/* Readable Rules Modal */}
      {showCriteriaModal && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="absolute inset-0" onClick={() => setShowCriteriaModal(false)} />
          <div className="relative ios-sheet sm:rounded-3xl w-full max-w-lg p-6 space-y-4 max-h-[85vh] overflow-y-auto z-10">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-white">Reglas del Tour</h3>
              <button
                type="button"
                onClick={() => setShowCriteriaModal(false)}
                className="min-h-[44px] px-4 rounded-xl bg-[#2C2C2E] text-white text-base font-semibold"
              >
                Cerrar
              </button>
            </div>

            <div className="space-y-3 text-base text-[#EBEBF5] leading-relaxed">
              <div className="p-4 bg-[#2C2C2E] rounded-2xl">
                <strong className="text-[#FFD60A] block mb-1">1. Grupo Alto y Grupo Bajo</strong>
                Cada semana se divide a los asistentes a la mitad por su <strong>Handicap</strong> (promedio de puntos por fecha). En tus primeras 2 fechas estás en calibración.
              </div>
              <div className="p-4 bg-[#2C2C2E] rounded-2xl">
                <strong className="text-[#30D158] block mb-1">2. 3 Juegos + 1 Final (a 7 games)</strong>
                Empate 3-3 va a tie-break a 7 (dif. 2, tope 10). En las finales cruzadas:
                <div className="mt-1.5 space-y-1 text-sm text-[#EBEBF5]">
                  <div>• 3° Alto vs 2° Bajo: <strong>0.7×</strong> vs <strong>1.3×</strong></div>
                  <div>• 4° Alto vs 1° Bajo: <strong>0.6×</strong> vs <strong>1.4×</strong></div>
                </div>
              </div>
              <div className="p-4 bg-[#2C2C2E] rounded-2xl">
                <strong className="text-[#64D2FF] block mb-1">3. Desempates Acumulados</strong>
                <div className="space-y-1 text-sm">
                  <div>• Ganar 3 / 2 / 1 juegos: +0.05 / +0.03 / +0.01 (perder resta igual)</div>
                  <div>• Marcador 6-1 o 7-0: +0.05 al ganar / -0.05 al perder</div>
                  <div>• Orden de registro: +0.0016 (1°) hasta +0.0001 (16°)</div>
                </div>
              </div>
              <div className="p-4 bg-[#FF453A]/15 border border-[#FF453A]/30 rounded-2xl">
                <strong className="text-[#FF453A] block mb-1">4. Cancelaciones</strong>
                1 día antes: <strong>-2 pts</strong> • Mismo día: <strong>-5 pts</strong> • ≤2h o No-Show: <strong>-10 pts</strong>.
              </div>
            </div>
          </div>
        </div>
      )}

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
