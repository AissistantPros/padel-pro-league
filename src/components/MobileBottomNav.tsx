import React from 'react';
import { Trophy, CalendarDays, Users, Menu } from 'lucide-react';
import type { AppTab } from './Header.tsx';

interface MobileBottomNavProps {
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  isAdmin: boolean;
  pendingRequestsCount?: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  setActiveTab,
  pendingRequestsCount = 0,
}) => {
  const isMoreActive = ['more', 'intelligence', 'grand_finale', 'my_profile', 'settings'].includes(activeTab);

  const tabs: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }>; isActive: boolean; badge?: number }[] = [
    { id: 'standings', label: 'Tabla', icon: Trophy, isActive: activeTab === 'standings' },
    { id: 'matchday', label: 'Jornada', icon: CalendarDays, isActive: activeTab === 'matchday' },
    {
      id: 'players',
      label: 'Jugadores',
      icon: Users,
      isActive: activeTab === 'players',
      badge: pendingRequestsCount > 0 ? pendingRequestsCount : undefined,
    },
    { id: 'more', label: 'Menú', icon: Menu, isActive: isMoreActive },
  ];

  return (
    <nav
      aria-label="Navegación principal"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 ios-glass-bar border-t border-white/15 pb-safe px-safe shadow-2xl select-none"
    >
      <div className="grid grid-cols-4 h-[68px] landscape-compact-nav items-center max-w-2xl mx-auto px-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className="relative flex flex-col landscape-nav-btn items-center justify-center h-full w-full ios-touch transition-colors"
              aria-current={t.isActive ? 'page' : undefined}
            >
              <div className="relative">
                <Icon
                  className={`w-6 h-6 transition-transform ${
                    t.isActive ? 'text-[#30D158] stroke-[2.4]' : 'text-[#AEAEB2] stroke-[1.9]'
                  }`}
                />
                {t.badge && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF453A] text-white text-[11px] font-black flex items-center justify-center">
                    {t.badge}
                  </span>
                )}
              </div>
              <span
                className={`text-[13px] leading-none mt-1.5 landscape-nav-label tracking-tight ${
                  t.isActive ? 'font-bold text-[#30D158]' : 'font-medium text-[#AEAEB2]'
                }`}
              >
                {t.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
