import React from 'react';
import { Bell, ShieldCheck, Crown, User, ChevronLeft } from 'lucide-react';
import type { TournamentConfig, Player } from '../types/index.ts';

export type AppTab =
  | 'standings'
  | 'matchday'
  | 'intelligence'
  | 'grand_finale'
  | 'players'
  | 'settings'
  | 'my_profile'
  | 'more';

interface HeaderProps {
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  currentPlayer: Player | null;
  pendingRequestsCount?: number;
  onOpenPendingRequests?: () => void;
  onOpenInstallApp?: () => void;
  config: TournamentConfig;
  onLogout: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  isAdmin,
  isSuperAdmin,
  currentPlayer,
  pendingRequestsCount = 0,
  onOpenPendingRequests,
  config,
}) => {
  const isSubView = ['intelligence', 'grand_finale', 'my_profile', 'settings'].includes(activeTab);

  return (
    <header className="sticky top-0 z-40 ios-glass-bar border-b border-white/10 select-none pt-safe px-safe">
      <div className="max-w-4xl mx-auto px-4">
        {/* Clean, Non-Overflowing Single-Row iOS Navigation Bar */}
        <div className="flex items-center justify-between gap-3 h-16 landscape-compact-header">
          {/* Left: Back button (when in secondary view) OR Brand Logo + Short Title */}
          {isSubView ? (
            <button
              type="button"
              onClick={() => setActiveTab('more')}
              className="flex items-center gap-1 text-[#0A84FF] font-semibold text-base min-h-[44px] pr-3 -ml-1 ios-touch flex-shrink-0"
              aria-label="Volver al menú"
            >
              <ChevronLeft className="w-6 h-6" />
              <span>Menú</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab('standings')}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left ios-touch"
            >
              <img
                src={config.tournamentLogoUrl || '/logo.jpg'}
                alt="Chelas Open Padel Tour"
                className="w-10 h-10 rounded-full object-cover border border-[#FFD60A]/50 bg-[#1C1C1E] flex-shrink-0"
              />
              <div className="min-w-0 flex-1">
                <span className="block text-lg font-bold text-white tracking-tight truncate leading-tight">
                  Chelas Open
                </span>
                <span className="block text-xs font-semibold text-[#FFD60A] truncate leading-tight">
                  Padel Tour
                </span>
              </div>
            </button>
          )}

          {/* Right: At most 2 clean 44x44 touch targets — NEVER overflows on 320px–430px screens */}
          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Pending Requests Bell (Admins only, only when pending > 0) */}
            {(isAdmin || isSuperAdmin) && pendingRequestsCount > 0 && onOpenPendingRequests && (
              <button
                type="button"
                onClick={onOpenPendingRequests}
                className="relative w-11 h-11 rounded-full bg-[#FFD60A]/15 border border-[#FFD60A]/40 text-[#FFD60A] flex items-center justify-center ios-touch"
                aria-label={`${pendingRequestsCount} solicitudes pendientes`}
              >
                <Bell className="w-5 h-5" />
                <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#FF453A] text-white text-xs font-black flex items-center justify-center shadow">
                  {pendingRequestsCount}
                </span>
              </button>
            )}

            {/* Profile / Account Avatar Button (opens Mi Perfil / Menú) */}
            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'more' ? 'standings' : 'more')}
              className={`h-11 px-2.5 rounded-full border flex items-center gap-2 ios-touch transition-colors ${
                activeTab === 'more' || activeTab === 'my_profile'
                  ? 'bg-[#2C2C2E] border-[#30D158]/60'
                  : 'bg-[#1C1C1E] border-white/15'
              }`}
              aria-label="Abrir perfil y menú"
            >
              {currentPlayer?.avatar ? (
                <img
                  src={currentPlayer.avatar}
                  alt={currentPlayer.name}
                  className="w-7 h-7 rounded-full object-cover flex-shrink-0"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-[#2C2C2E] text-[#30D158] flex items-center justify-center flex-shrink-0">
                  {isSuperAdmin ? (
                    <Crown className="w-4 h-4 text-[#FFD60A]" />
                  ) : isAdmin ? (
                    <ShieldCheck className="w-4 h-4 text-[#64D2FF]" />
                  ) : (
                    <User className="w-4 h-4" />
                  )}
                </div>
              )}
              <span className="text-sm font-bold text-white max-w-[84px] truncate">
                {currentPlayer?.nickname ||
                  currentPlayer?.firstName ||
                  currentPlayer?.name?.split(' ')[0] ||
                  (isSuperAdmin ? 'Admin' : 'Menú')}
              </span>
            </button>
          </div>
        </div>

        {/* Desktop / Tablet Wide Navigation Bar (hidden on phones, shown on lg+) */}
        <div className="hidden lg:flex py-2 border-t border-white/10">
          <div className="ios-segmented-control w-full">
            <button
              onClick={() => setActiveTab('standings')}
              className={`ios-segmented-item ${activeTab === 'standings' ? 'active' : ''}`}
            >
              🏆 Tabla
            </button>
            <button
              onClick={() => setActiveTab('matchday')}
              className={`ios-segmented-item ${activeTab === 'matchday' ? 'active' : ''}`}
            >
              🎾 Jornada
            </button>
            <button
              onClick={() => setActiveTab('players')}
              className={`ios-segmented-item ${activeTab === 'players' ? 'active' : ''}`}
            >
              👥 Jugadores
            </button>
            <button
              onClick={() => setActiveTab('more')}
              className={`ios-segmented-item ${['more', 'intelligence', 'grand_finale', 'my_profile', 'settings'].includes(activeTab) ? 'active' : ''}`}
            >
              ☰ Menú
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
