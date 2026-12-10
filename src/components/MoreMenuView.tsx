import React from 'react';
import {
  User,
  Zap,
  Award,
  Settings,
  Smartphone,
  LogOut,
  ChevronRight,
  Bell,
  Crown,
  ShieldCheck,
  BookOpen,
} from 'lucide-react';
import type { Player, TournamentConfig, PlayerIntelligenceStats } from '../types/index.ts';
import type { AppTab } from './Header.tsx';
import { formatCategoryLabel, formatScoreDisplay } from '../utils/tieBreakerEngine.ts';

interface MoreMenuViewProps {
  currentPlayer: Player | null;
  playerStats?: PlayerIntelligenceStats;
  config: TournamentConfig;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  pendingRequestsCount: number;
  onNavigate: (tab: AppTab) => void;
  onOpenPendingRequests: () => void;
  onOpenInstallApp: () => void;
  onOpenRules: () => void;
  onLogout: () => void;
}

export const MoreMenuView: React.FC<MoreMenuViewProps> = ({
  currentPlayer,
  playerStats,
  config,
  isAdmin,
  isSuperAdmin,
  pendingRequestsCount,
  onNavigate,
  onOpenPendingRequests,
  onOpenInstallApp,
  onOpenRules,
  onLogout,
}) => {
  return (
    <div className="space-y-6 pb-8 animate-fade-in select-none">
      {/* Large iOS Title */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-white">Menú</h1>
        <p className="text-base text-[#AEAEB2] mt-1">{config.tournamentName}</p>
      </div>

      {/* User Account Card (Apple Settings style) */}
      <button
        type="button"
        onClick={() => onNavigate('my_profile')}
        className="w-full ios-card p-4 flex items-center justify-between gap-4 text-left ios-touch"
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          {currentPlayer?.avatar ? (
            <img
              src={currentPlayer.avatar}
              alt={currentPlayer.name}
              className="w-16 h-16 rounded-full object-cover border-2 border-[#30D158]/60 bg-[#2C2C2E] flex-shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-[#2C2C2E] text-[#30D158] flex items-center justify-center border border-white/15 flex-shrink-0">
              {isSuperAdmin ? (
                <Crown className="w-7 h-7 text-[#FFD60A]" />
              ) : isAdmin ? (
                <ShieldCheck className="w-7 h-7 text-[#64D2FF]" />
              ) : (
                <User className="w-7 h-7" />
              )}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="text-xl font-bold text-white truncate">
              {currentPlayer?.nickname || currentPlayer?.name || (isSuperAdmin ? 'Super Admin' : 'Administrador')}
            </div>
            <div className="text-sm text-[#AEAEB2] truncate mt-0.5">
              {currentPlayer
                ? `${currentPlayer.name} • ${formatCategoryLabel(currentPlayer.category, currentPlayer.subLevel)}`
                : 'Acceso de Organizador'}
            </div>
            {playerStats && playerStats.daysAttended > 0 && (
              <div className="text-sm font-semibold text-[#30D158] mt-1">
                {formatScoreDisplay(playerStats.totalChampionshipPoints)} pts • HCP {playerStats.handicap.toFixed(2)}
              </div>
            )}
          </div>
        </div>
        <ChevronRight className="w-6 h-6 text-[#8E8E93] flex-shrink-0" />
      </button>

      {/* Group 1: Main Extras */}
      <div className="ios-grouped-list">
        <button
          type="button"
          onClick={onOpenRules}
          className="ios-grouped-row w-full justify-between min-h-[58px] text-left"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#30D158]/20 text-[#30D158] flex items-center justify-center flex-shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <span className="text-[17px] font-medium text-white">Reglamento del Tour</span>
          </div>
          <ChevronRight className="w-5 h-5 text-[#8E8E93]" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('my_profile')}
          className="ios-grouped-row w-full justify-between min-h-[58px] text-left"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#0A84FF]/20 text-[#64D2FF] flex items-center justify-center flex-shrink-0">
              <User className="w-5 h-5" />
            </div>
            <span className="text-[17px] font-medium text-white">Mi Perfil y Clave</span>
          </div>
          <ChevronRight className="w-5 h-5 text-[#8E8E93]" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('intelligence')}
          className="ios-grouped-row w-full justify-between min-h-[58px] text-left"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#FFD60A]/20 text-[#FFD60A] flex items-center justify-center flex-shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <span className="text-[17px] font-medium text-white">Radar y Estadísticas</span>
          </div>
          <ChevronRight className="w-5 h-5 text-[#8E8E93]" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('grand_finale')}
          className="ios-grouped-row w-full justify-between min-h-[58px] text-left"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#FF9F0A]/20 text-[#FF9F0A] flex items-center justify-center flex-shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <span className="text-[17px] font-medium text-white">Gran Final del Tour</span>
          </div>
          <ChevronRight className="w-5 h-5 text-[#8E8E93]" />
        </button>
      </div>

      {/* Group 2: Admin Tools (Admins only) */}
      {(isAdmin || isSuperAdmin) && (
        <div className="space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-[#AEAEB2] px-2">
            Administración
          </div>
          <div className="ios-grouped-list">
            <button
              type="button"
              onClick={onOpenPendingRequests}
              className="ios-grouped-row w-full justify-between min-h-[58px] text-left"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-[#FFD60A]/20 text-[#FFD60A] flex items-center justify-center flex-shrink-0">
                  <Bell className="w-5 h-5" />
                </div>
                <span className="text-[17px] font-medium text-white">Solicitudes de Registro</span>
              </div>
              <div className="flex items-center gap-2">
                {pendingRequestsCount > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FF453A] text-white text-sm font-bold">
                    {pendingRequestsCount}
                  </span>
                )}
                <ChevronRight className="w-5 h-5 text-[#8E8E93]" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="ios-grouped-row w-full justify-between min-h-[58px] text-left"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-[#636366]/40 text-white flex items-center justify-center flex-shrink-0">
                  <Settings className="w-5 h-5" />
                </div>
                <span className="text-[17px] font-medium text-white">Ajustes del Torneo</span>
              </div>
              <ChevronRight className="w-5 h-5 text-[#8E8E93]" />
            </button>
          </div>
        </div>
      )}

      {/* Group 3: App & Session */}
      <div className="ios-grouped-list">
        <button
          type="button"
          onClick={onOpenInstallApp}
          className="ios-grouped-row w-full justify-between min-h-[58px] text-left"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#30D158]/20 text-[#30D158] flex items-center justify-center flex-shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <span className="text-[17px] font-medium text-white">Instalar App en Celular</span>
          </div>
          <ChevronRight className="w-5 h-5 text-[#8E8E93]" />
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="ios-grouped-row w-full justify-between min-h-[58px] text-left"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#FF453A]/20 text-[#FF453A] flex items-center justify-center flex-shrink-0">
              <LogOut className="w-5 h-5" />
            </div>
            <span className="text-[17px] font-semibold text-[#FF453A]">Cerrar Sesión</span>
          </div>
          <ChevronRight className="w-5 h-5 text-[#8E8E93]" />
        </button>
      </div>
    </div>
  );
};
