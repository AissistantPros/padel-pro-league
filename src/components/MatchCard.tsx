import React from 'react';
import { Edit3, Flame, CheckCircle2, Clock } from 'lucide-react';
import type { Match, PlayerIntelligenceStats, TournamentDay } from '../types/index.ts';

interface MatchCardProps {
  match: Match;
  isAdmin: boolean;
  onOpenScoreModal: (match: Match) => void;
  statsList: PlayerIntelligenceStats[];
  currentDay?: TournamentDay | null;
}

export const MatchCard: React.FC<MatchCardProps> = ({
  match,
  isAdmin,
  onOpenScoreModal,
  statsList,
  currentDay,
}) => {
  const isCompleted = match.score.completed;
  const isTeamAWinner = isCompleted && match.score.winner === 'teamA';
  const isTeamBWinner = isCompleted && match.score.winner === 'teamB';

  const courtLabel = match.courtNumber
    ? `Pista ${match.courtNumber}`
    : match.courtName?.replace(/Cancha/g, 'Pista') || 'Pista';

  const groupStyle =
    match.group === 'high'
      ? {
          cardBorder: 'border-[#FFD60A]/40',
          badgeBg: 'bg-[#FFD60A]/20 text-[#FFD60A] border-[#FFD60A]/40',
          badgeText: 'ALTO',
        }
      : match.group === 'low'
      ? {
          cardBorder: 'border-[#0A84FF]/40',
          badgeBg: 'bg-[#0A84FF]/20 text-[#64D2FF] border-[#0A84FF]/40',
          badgeText: 'BAJO',
        }
      : match.group === 'crossover'
      ? {
          cardBorder: 'border-[#FF9F0A]/50',
          badgeBg: 'bg-[#FF9F0A]/20 text-[#FFD60A] border-[#FF9F0A]/50',
          badgeText: 'CRUCE',
        }
      : null;

  const hasCustomMult =
    match.matchType === 'daily_final' &&
    ((match.multiplierA !== undefined && match.multiplierA !== 1) ||
      (match.multiplierB !== undefined && match.multiplierB !== 1));

  const getPlayerInfo = (id: string, fallbackName: string) => {
    const pStat = statsList.find(s => s.playerId === id || s.playerName === fallbackName);
    const displayName = pStat?.nickname?.trim() || fallbackName;
    return { displayName, fullName: fallbackName, avatar: pStat?.avatar };
  };

  const pA1 = getPlayerInfo(match.teamA.player1Id, match.teamA.player1Name);
  const pA2 = getPlayerInfo(match.teamA.player2Id, match.teamA.player2Name);
  const pB1 = getPlayerInfo(match.teamB.player1Id, match.teamB.player1Name);
  const pB2 = getPlayerInfo(match.teamB.player2Id, match.teamB.player2Name);

  const renderAvatar = (info: { displayName: string; avatar?: string }) => {
    if (info.avatar) {
      return (
        <img
          src={info.avatar}
          alt={info.displayName}
          className="w-10 h-10 rounded-full object-cover border border-white/15 bg-[#2C2C2E] flex-shrink-0"
        />
      );
    }
    return (
      <div className="w-10 h-10 rounded-full bg-[#2C2C2E] text-white font-bold text-sm flex items-center justify-center flex-shrink-0 border border-white/15">
        {info.displayName.slice(0, 2).toUpperCase()}
      </div>
    );
  };

  const isAnyCalibrating =
    hasCustomMult &&
    [
      match.teamA.player1Id,
      match.teamA.player2Id,
      match.teamB.player1Id,
      match.teamB.player2Id,
    ].some(pid => {
      const prior = currentDay?.playerPriorDaysSnapshot?.[pid];
      if (prior !== undefined) return prior < 2;
      const st = statsList.find(s => s.playerId === pid);
      return st ? st.daysAttended < 2 : false;
    });

  return (
    <div className={`ios-card p-4 space-y-3 select-none border ${groupStyle?.cardBorder || 'border-white/10'}`}>
      {/* Clean Top Bar: Court + Group Pill + Status */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-base font-bold text-white truncate">{courtLabel}</span>
          {groupStyle && (
            <span className={`text-xs font-black uppercase px-2.5 py-0.5 rounded-full border flex-shrink-0 ${groupStyle.badgeBg}`}>
              {groupStyle.badgeText}
            </span>
          )}
        </div>

        {isCompleted ? (
          <span className="inline-flex items-center text-sm font-bold text-[#30D158] flex-shrink-0">
            <CheckCircle2 className="w-4 h-4 mr-1" /> Listo
          </span>
        ) : (
          <span className="text-sm font-medium text-[#AEAEB2] flex-shrink-0">Pendiente</span>
        )}
      </div>

      {/* Optional Final Subtitle */}
      {match.finalLabel && (
        <div className="text-sm font-bold text-[#FFD60A] leading-snug">{match.finalLabel}</div>
      )}

      {/* Teams */}
      <div className="space-y-2.5">
        {/* Team A */}
        <div
          onClick={isAdmin ? () => onOpenScoreModal(match) : undefined}
          className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-all ${
            isAdmin ? 'cursor-pointer active:scale-[0.99]' : ''
          } ${
            isTeamAWinner
              ? 'bg-[#30D158]/15 border-[#30D158]/50'
              : 'bg-[#2C2C2E]/80 border-white/10'
          }`}
        >
          <div className="space-y-2.5 min-w-0 flex-1">
            <div className="flex items-center gap-2.5 min-w-0">
              {renderAvatar(pA1)}
              <span className="text-lg font-bold text-white truncate">{pA1.displayName}</span>
            </div>
            <div className="flex items-center gap-2.5 min-w-0">
              {renderAvatar(pA2)}
              <span className="text-lg font-bold text-white truncate">{pA2.displayName}</span>
            </div>
          </div>

          <div className="text-center pl-2 flex-shrink-0 min-w-[54px]">
            {hasCustomMult && (
              <div className="text-xs font-black font-mono px-2 py-0.5 rounded-md bg-[#FFD60A]/20 text-[#FFD60A] mb-1">
                ×{(match.multiplierA ?? 1).toFixed(1)}
              </div>
            )}
            <div className={`font-mono text-4xl font-black leading-none ${isTeamAWinner ? 'text-[#30D158]' : 'text-white'}`}>
              {isCompleted ? match.score.scoreA : '—'}
            </div>
            {isCompleted && hasCustomMult && (
              <div className="text-xs font-mono font-bold text-[#FFD60A] mt-1">
                {(match.score.scoreA * (match.multiplierA ?? 1)).toFixed(1)}
              </div>
            )}
          </div>
        </div>

        {/* Team B */}
        <div
          onClick={isAdmin ? () => onOpenScoreModal(match) : undefined}
          className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-all ${
            isAdmin ? 'cursor-pointer active:scale-[0.99]' : ''
          } ${
            isTeamBWinner
              ? 'bg-[#0A84FF]/15 border-[#0A84FF]/50'
              : 'bg-[#2C2C2E]/80 border-white/10'
          }`}
        >
          <div className="space-y-2.5 min-w-0 flex-1">
            <div className="flex items-center gap-2.5 min-w-0">
              {renderAvatar(pB1)}
              <span className="text-lg font-bold text-white truncate">{pB1.displayName}</span>
            </div>
            <div className="flex items-center gap-2.5 min-w-0">
              {renderAvatar(pB2)}
              <span className="text-lg font-bold text-white truncate">{pB2.displayName}</span>
            </div>
          </div>

          <div className="text-center pl-2 flex-shrink-0 min-w-[54px]">
            {hasCustomMult && (
              <div className="text-xs font-black font-mono px-2 py-0.5 rounded-md bg-[#30D158]/20 text-[#30D158] mb-1">
                ×{(match.multiplierB ?? 1).toFixed(1)}
              </div>
            )}
            <div className={`font-mono text-4xl font-black leading-none ${isTeamBWinner ? 'text-[#64D2FF]' : 'text-white'}`}>
              {isCompleted ? match.score.scoreB : '—'}
            </div>
            {isCompleted && hasCustomMult && (
              <div className="text-xs font-mono font-bold text-[#30D158] mt-1">
                {(match.score.scoreB * (match.multiplierB ?? 1)).toFixed(1)}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tie-Break / Calibrating Notes (only if relevant) */}
      {isCompleted && (match.score.tieBreakPointsA !== undefined || match.score.isCutoff) && (
        <div className="text-sm text-[#FFD60A] bg-[#2C2C2E] px-3 py-2 rounded-xl flex items-center justify-between font-semibold">
          {match.score.tieBreakPointsA !== undefined && (
            <span className="flex items-center gap-1.5">
              <Flame className="w-4 h-4" /> Tie-Break: {match.score.tieBreakPointsA} - {match.score.tieBreakPointsB}
            </span>
          )}
          {match.score.isCutoff && (
            <span className="text-white flex items-center gap-1">
              <Clock className="w-4 h-4 text-[#FFD60A]" /> Corte
            </span>
          )}
        </div>
      )}

      {isAnyCalibrating && (
        <div className="text-xs text-[#FFD60A] bg-[#FFD60A]/10 px-3 py-2 rounded-xl leading-snug">
          🎯 Jugador en calibración (primeras 2 fechas) suma ×1.0; su pareja calibrada sí recibe el multiplicador.
        </div>
      )}

      {/* Big 48px Admin Score Button */}
      {isAdmin && (
        <button
          type="button"
          onClick={() => onOpenScoreModal(match)}
          className={`w-full min-h-[48px] px-4 rounded-2xl font-bold text-base flex items-center justify-center gap-2 transition-all ios-touch ${
            isCompleted
              ? 'bg-[#2C2C2E] text-white border border-white/15'
              : 'bg-[#30D158] text-black'
          }`}
        >
          <Edit3 className="w-5 h-5" />
          <span>{isCompleted ? 'Editar Marcador' : 'Capturar Marcador'}</span>
        </button>
      )}
    </div>
  );
};
