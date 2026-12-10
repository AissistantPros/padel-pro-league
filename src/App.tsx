import React, { useState, useEffect, useMemo } from 'react';
import type {
  Player,
  TournamentDay,
  TournamentConfig,
  GrandFinaleBracket,
  PlayerRegistrationRequest,
  OutOfCategoryLead,
} from './types/index.ts';
import { StorageService, INITIAL_PLAYERS } from './services/storageService.ts';
import { getSupabase } from './services/supabaseClient.ts';
import { buildChampionshipIntelligence } from './utils/intelligenceEngine.ts';
import { Header, type AppTab } from './components/Header.tsx';
import { MobileBottomNav } from './components/MobileBottomNav.tsx';
import { MoreMenuView } from './components/MoreMenuView.tsx';
import { StandingsTable } from './components/StandingsTable.tsx';
import { MatchdayLive } from './components/MatchdayLive.tsx';
import { PadelIntelligenceView } from './components/PadelIntelligenceView.tsx';
import { GrandFinaleBracketView } from './components/GrandFinaleBracketView.tsx';
import { PlayersManager } from './components/PlayersManager.tsx';
import { MyProfileView } from './components/MyProfileView.tsx';
import { ConfigModal } from './components/ConfigModal.tsx';
import { AdminModal } from './components/AdminModal.tsx';
import { LoginGate } from './components/LoginGate.tsx';
import { PendingRegistrationsModal } from './components/PendingRegistrationsModal.tsx';
import { PWAInstallPrompt } from './components/PWAInstallPrompt.tsx';
import { RulesModal } from './components/RulesModal.tsx';

export function App() {
  const [players, setPlayers] = useState<Player[]>(() => StorageService.getPlayers());
  const [days, setDays] = useState<TournamentDay[]>(() => StorageService.getTournamentDays());
  const [config, setConfig] = useState<TournamentConfig>(() => StorageService.getConfig());
  const [grandFinale, setGrandFinale] = useState<GrandFinaleBracket | null>(() => StorageService.getGrandFinaleBracket());
  const [registrationRequests, setRegistrationRequests] = useState<PlayerRegistrationRequest[]>(() => StorageService.getRegistrationRequests());
  const [outOfCategoryLeads, setOutOfCategoryLeads] = useState<OutOfCategoryLead[]>(() => StorageService.getOutOfCategoryLeads());
  const [isPendingRequestsModalOpen, setIsPendingRequestsModalOpen] = useState<boolean>(false);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState<boolean>(false);
  const [isRulesModalOpen, setIsRulesModalOpen] = useState<boolean>(false);
  
  // Auth state
  const [isAdmin, setIsAdmin] = useState<boolean>(() => StorageService.getIsAdminAuthenticated());
  const [isSuperAdmin, setIsSuperAdmin] = useState<boolean>(() => StorageService.getIsSuperAdminAuthenticated());
  const [isAdminModalOpen, setIsAdminModalOpen] = useState<boolean>(false);
  const [currentPlayerId, setCurrentPlayerId] = useState<string | null>(() => StorageService.getCurrentPlayerId());

  // Automatic Supabase initial hydration and Realtime live subscription
  useEffect(() => {
    const hydrateAndSubscribe = async () => {
      const supabase = getSupabase();
      if (!supabase) return;

      // 1. Initial Pull from cloud
      const cloudData = await StorageService.pullFromCloud();
      if (cloudData) {
        if (cloudData.players !== undefined) {
          setPlayers(cloudData.players);
        }
        if (cloudData.days !== undefined) setDays(cloudData.days);
        if (cloudData.config !== undefined) setConfig(cloudData.config);
        if (cloudData.bracket !== undefined) setGrandFinale(cloudData.bracket);
        if (cloudData.requests !== undefined) setRegistrationRequests(cloudData.requests);
        if (cloudData.outOfCategoryLeads !== undefined) setOutOfCategoryLeads(cloudData.outOfCategoryLeads);
      }

      // 2. Realtime listener for live updates
      const channel = supabase
        .channel('padel_live_sync')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tournament_days' }, (payload: any) => {
          if (payload.eventType === 'DELETE') {
            const deletedId = payload.old?.id;
            if (deletedId) {
              setDays(prevDays => prevDays.filter(d => d.id !== deletedId));
            }
          } else if (payload.new && payload.new.data) {
            const updatedDay = payload.new.data as TournamentDay;
            if (StorageService.BANNED_DAY_IDS.includes(updatedDay.id)) {
              // Immediately eradicate banned legacy day from Supabase
              const sb = getSupabase();
              if (sb) sb.from('tournament_days').delete().eq('id', updatedDay.id).then();
              setDays(prevDays => prevDays.filter(d => d.id !== updatedDay.id));
              return;
            }
            setDays(prevDays => {
              const idx = prevDays.findIndex(d => d.id === updatedDay.id);
              if (idx !== -1) {
                const copy = [...prevDays];
                copy[idx] = updatedDay;
                return copy;
              }
              return [...prevDays, updatedDay];
            });
          }
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'players' }, (payload: any) => {
          if (payload.eventType === 'DELETE') {
            const deletedId = payload.old?.id;
            if (deletedId) {
              StorageService.addDeletedPlayerId(deletedId);
              setPlayers(prevPlayers => prevPlayers.filter(p => p.id !== deletedId));
              if (currentPlayerId === deletedId) {
                handleLogout();
              }
            }
          } else if (payload.new && payload.new.data) {
            const updatedPlayer = payload.new.data as Player;
            const deletedIds = StorageService.getDeletedPlayerIds();
            if (deletedIds.includes(updatedPlayer.id)) {
              // Rogue or stale insertion of an already deleted player! Eradicate immediately
              const sb = getSupabase();
              if (sb) {
                sb.from('players').delete().eq('id', updatedPlayer.id).then();
              }
              setPlayers(prev => prev.filter(p => p.id !== updatedPlayer.id));
              return;
            }
            setPlayers(prev => {
              const idx = prev.findIndex(p => p.id === updatedPlayer.id);
              if (idx !== -1) {
                const copy = [...prev];
                copy[idx] = updatedPlayer;
                return copy;
              }
              return [...prev, updatedPlayer];
            });
          }
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tournament_settings' }, (payload: any) => {
          const rowId: string = payload.new?.id || '';
          const rowData = payload.new?.data;
          if (!rowData) return;

          if (rowId.startsWith('req_')) {
            const incoming = rowData as PlayerRegistrationRequest;
            setRegistrationRequests(prev => {
              const filtered = prev.filter(r => r.id !== incoming.id);
              return [incoming, ...filtered].sort(
                (a, b) => new Date(b.requestedAt || 0).getTime() - new Date(a.requestedAt || 0).getTime()
              );
            });
          } else if (rowId.startsWith('lead_')) {
            const incoming = rowData as OutOfCategoryLead;
            setOutOfCategoryLeads(prev => {
              const filtered = prev.filter(l => l.id !== incoming.id);
              return [incoming, ...filtered].sort(
                (a, b) => new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime()
              );
            });
          } else if (rowId === 'registration_requests' && Array.isArray(rowData)) {
            StorageService.fetchAllRegistrationRequestsAndLeads().then(({ requests, outOfCategoryLeads }) => {
              setRegistrationRequests(requests);
              setOutOfCategoryLeads(outOfCategoryLeads);
            });
          } else if (rowId === 'out_of_category_leads' && Array.isArray(rowData)) {
            StorageService.fetchAllRegistrationRequestsAndLeads().then(({ requests, outOfCategoryLeads }) => {
              setRegistrationRequests(requests);
              setOutOfCategoryLeads(outOfCategoryLeads);
            });
          } else if (rowId === 'main_config') {
            setConfig(rowData);
          } else if (rowId === 'deleted_player_ids' && Array.isArray(rowData)) {
            const deletedIds: string[] = rowData;
            deletedIds.forEach(id => StorageService.addDeletedPlayerId(id));
            setPlayers(prev => prev.filter(p => !deletedIds.includes(p.id)));
            if (currentPlayerId && deletedIds.includes(currentPlayerId)) {
              handleLogout();
            }
          }
        })
        .subscribe();

      const handleVisibilityChange = () => {
        if (document.visibilityState === 'visible') {
          StorageService.fetchAllRegistrationRequestsAndLeads().then(({ requests, outOfCategoryLeads }) => {
            setRegistrationRequests(requests);
            setOutOfCategoryLeads(outOfCategoryLeads);
          });
        }
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);

      return () => {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        supabase.removeChannel(channel);
      };
    };

    hydrateAndSubscribe();
  }, []);

  // Track player click engagement telemetry
  useEffect(() => {
    if (!currentPlayerId) return;

    let clicksBuffer = 0;
    const handleClick = () => {
      clicksBuffer += 1;
    };

    window.addEventListener('click', handleClick);

    const interval = setInterval(() => {
      if (clicksBuffer > 0) {
        StorageService.recordUserClicks(currentPlayerId, clicksBuffer);
        clicksBuffer = 0;
      }
    }, 10000);

    return () => {
      window.removeEventListener('click', handleClick);
      clearInterval(interval);
      if (clicksBuffer > 0) {
        StorageService.recordUserClicks(currentPlayerId, clicksBuffer);
      }
    };
  }, [currentPlayerId]);

  const [activeTab, setActiveTab] = useState<AppTab>('standings');
  const [selectedPlayerForIntelligence, setSelectedPlayerForIntelligence] = useState<string>('');

  const currentPlayer = useMemo(() => {
    return players.find(p => p.id === currentPlayerId) || null;
  }, [players, currentPlayerId]);

  const effectiveIsAdmin = isAdmin || isSuperAdmin || currentPlayer?.role === 'admin' || currentPlayer?.role === 'superadmin';
  const effectiveIsSuperAdmin = isSuperAdmin || currentPlayer?.role === 'superadmin';

  const pendingRequestsOnly = useMemo(() => {
    return registrationRequests.filter(r => !r.status || r.status === 'pending');
  }, [registrationRequests]);

  const statsList = useMemo(() => {
    return buildChampionshipIntelligence(players, days, config);
  }, [players, days, config]);

  const handleOpenPendingRequestsModal = () => {
    setIsPendingRequestsModalOpen(true);
    StorageService.fetchAllRegistrationRequestsAndLeads().then(({ requests, outOfCategoryLeads }) => {
      setRegistrationRequests(requests);
      setOutOfCategoryLeads(outOfCategoryLeads);
    });
  };

  const handleSavePlayers = (newPlayers: Player[]) => {
    setPlayers(newPlayers);
    StorageService.savePlayers(newPlayers);
  };

  const handleUpdateSinglePlayer = (updatedPlayer: Player) => {
    const updated = players.map(p => (p.id === updatedPlayer.id ? updatedPlayer : p));
    handleSavePlayers(updated);
  };

  const handleSelectCurrentPlayer = (playerId: string | null) => {
    setCurrentPlayerId(playerId);
    StorageService.setCurrentPlayerId(playerId);
  };

  const handleSaveDays = (newDays: TournamentDay[]) => {
    setDays(newDays);
    StorageService.saveTournamentDays(newDays);
  };

  const handleSaveConfig = (newConfig: TournamentConfig) => {
    setConfig(newConfig);
    StorageService.saveConfig(newConfig);
  };

  const handleSaveGrandFinale = (bracket: GrandFinaleBracket | null) => {
    setGrandFinale(bracket);
    StorageService.saveGrandFinaleBracket(bracket);
  };

  const handleAuthenticateAdmin = () => {
    setIsAdmin(true);
    StorageService.setAdminAuthenticated(true);
  };

  const handleLogoutAdmin = () => {
    setIsAdmin(false);
    StorageService.setAdminAuthenticated(false);
  };

  const handleAuthenticateSuperAdmin = () => {
    setIsSuperAdmin(true);
    StorageService.setSuperAdminAuthenticated(true);
  };

  const handleLogoutSuperAdmin = () => {
    setIsSuperAdmin(false);
    StorageService.setSuperAdminAuthenticated(false);
  };

  const handleLogout = () => {
    setIsAdmin(false);
    setIsSuperAdmin(false);
    setCurrentPlayerId(null);
    StorageService.setAdminAuthenticated(false);
    StorageService.setSuperAdminAuthenticated(false);
    StorageService.setCurrentPlayerId(null);
    setActiveTab('standings');
  };

  const handleLoginSuccess = (player: Player | null, role: 'player' | 'admin' | 'superadmin') => {
    if (player) {
      handleSelectCurrentPlayer(player.id);
      if (player.role === 'admin') {
        setIsAdmin(true);
        StorageService.setAdminAuthenticated(true);
      } else if (player.role === 'superadmin') {
        setIsAdmin(true);
        setIsSuperAdmin(true);
        StorageService.setAdminAuthenticated(true);
        StorageService.setSuperAdminAuthenticated(true);
      }
    } else {
      if (role === 'superadmin') {
        setIsAdmin(true);
        setIsSuperAdmin(true);
        StorageService.setAdminAuthenticated(true);
        StorageService.setSuperAdminAuthenticated(true);
        // Link to superadmin player (Esteban) or clear test IDs
        const adminPlayer = players.find(p => p.role === 'superadmin' || p.pin === 'EST99');
        handleSelectCurrentPlayer(adminPlayer ? adminPlayer.id : 'p_1');
      } else if (role === 'admin') {
        setIsAdmin(true);
        StorageService.setAdminAuthenticated(true);
        handleSelectCurrentPlayer(null);
      }
    }
  };

  const handleExportData = () => {
    const backup = {
      config,
      players,
      days,
      grandFinale,
      registrationRequests,
      exportedAt: new Date().toISOString(),
    };
    const jsonStr = JSON.stringify(backup, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chelas_open_backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportData = (jsonStr: string): boolean => {
    try {
      const data = JSON.parse(jsonStr);
      if (data.players) handleSavePlayers(data.players);
      if (data.days) handleSaveDays(data.days);
      if (data.config) handleSaveConfig(data.config);
      if (data.grandFinale !== undefined) handleSaveGrandFinale(data.grandFinale);
      if (data.registrationRequests) {
        setRegistrationRequests(data.registrationRequests);
        StorageService.saveRegistrationRequests(data.registrationRequests);
      }
      return true;
    } catch (e) {
      console.error('Error importing backup:', e);
      return false;
    }
  };

  const handleResetData = async () => {
    await StorageService.resetAllData();
    setPlayers(INITIAL_PLAYERS);
    StorageService.savePlayers(INITIAL_PLAYERS);
    setDays([]);
    setGrandFinale(null);
    setRegistrationRequests([]);
    setOutOfCategoryLeads([]);
  };

  const handleSelectPlayerForIntelligence = (playerId: string) => {
    setSelectedPlayerForIntelligence(playerId);
    setActiveTab('intelligence');
  };

  const handleChangeRankingSystem = (system: 'bayesian' | 'total_points' | 'avg_points' | 'handicap') => {
    const updated = { ...config, rankingSystem: system };
    handleSaveConfig(updated);
  };

  // STRICT ACCESS GATE: If user has not authenticated with their Player PIN or Admin/SuperAdmin PIN, render LoginGate
  const isAuthenticated = Boolean(currentPlayer || isAdmin || isSuperAdmin);

  if (!isAuthenticated) {
    return (
      <>
        <LoginGate
          config={config}
          players={players}
          onLoginSuccess={handleLoginSuccess}
          onRequestSubmitted={(newReq) => {
            setRegistrationRequests(prev => [newReq, ...prev]);
          }}
          onOutOfCategorySubmitted={(newLead) => {
            setOutOfCategoryLeads(prev => [newLead, ...prev]);
          }}
          onOpenInstallApp={() => setIsInstallModalOpen(true)}
          onOpenRules={() => setIsRulesModalOpen(true)}
        />
        <RulesModal
          isOpen={isRulesModalOpen}
          onClose={() => setIsRulesModalOpen(false)}
        />
        <PWAInstallPrompt
          forceOpen={isInstallModalOpen}
          onClose={() => setIsInstallModalOpen(false)}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#000000] text-white flex flex-col selection:bg-[#30D158] selection:text-black overflow-x-hidden max-w-[100vw]">
      {/* Top Header (iOS Navigation Bar) */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isAdmin={effectiveIsAdmin}
        isSuperAdmin={effectiveIsSuperAdmin}
        currentPlayer={currentPlayer}
        pendingRequestsCount={pendingRequestsOnly.length}
        onOpenPendingRequests={handleOpenPendingRequestsModal}
        onOpenInstallApp={() => setIsInstallModalOpen(true)}
        config={config}
        onLogout={handleLogout}
      />

      {/* Main Content Area (safe-area aware for Portrait & Landscape) */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6 pb-28 lg:pb-12 px-safe">
        {activeTab === 'standings' && (
          <StandingsTable
            stats={statsList}
            days={days}
            players={players}
            config={config}
            isAdmin={effectiveIsAdmin}
            onSelectPlayerForIntelligence={handleSelectPlayerForIntelligence}
            onChangeRankingSystem={handleChangeRankingSystem}
          />
        )}

        {activeTab === 'matchday' && (
          <MatchdayLive
            days={days}
            players={players}
            statsList={statsList}
            config={config}
            isAdmin={effectiveIsAdmin}
            currentPlayer={currentPlayer}
            onSaveDays={handleSaveDays}
            onRequestAdmin={() => setIsAdminModalOpen(true)}
            onSavePlayers={handleSavePlayers}
          />
        )}

        {activeTab === 'players' && (
          <PlayersManager
            players={players}
            statsList={statsList}
            isAdmin={effectiveIsAdmin}
            isSuperAdmin={effectiveIsSuperAdmin}
            pendingRequests={pendingRequestsOnly}
            onOpenPendingRequests={handleOpenPendingRequestsModal}
            onSavePlayers={handleSavePlayers}
            onSelectPlayerForIntelligence={handleSelectPlayerForIntelligence}
          />
        )}

        {activeTab === 'intelligence' && (
          <PadelIntelligenceView
            statsList={statsList}
            players={players}
            selectedPlayerId={selectedPlayerForIntelligence}
            onSelectPlayer={(id) => setSelectedPlayerForIntelligence(id)}
          />
        )}

        {activeTab === 'grand_finale' && (
          <GrandFinaleBracketView
            bracket={grandFinale}
            statsList={statsList}
            config={config}
            isAdmin={effectiveIsAdmin}
            onSaveBracket={handleSaveGrandFinale}
          />
        )}

        {activeTab === 'my_profile' && (
          <MyProfileView
            players={players}
            currentPlayerId={currentPlayerId}
            statsList={statsList}
            onSelectCurrentPlayer={handleSelectCurrentPlayer}
            onUpdatePlayer={handleUpdateSinglePlayer}
            onRequestAdmin={() => setIsAdminModalOpen(true)}
          />
        )}

        {activeTab === 'more' && (
          <MoreMenuView
            currentPlayer={currentPlayer}
            playerStats={statsList.find(s => s.playerId === currentPlayerId)}
            config={config}
            isAdmin={effectiveIsAdmin}
            isSuperAdmin={effectiveIsSuperAdmin}
            pendingRequestsCount={pendingRequestsOnly.length}
            onNavigate={setActiveTab}
            onOpenPendingRequests={handleOpenPendingRequestsModal}
            onOpenInstallApp={() => setIsInstallModalOpen(true)}
            onOpenRules={() => setIsRulesModalOpen(true)}
            onLogout={handleLogout}
          />
        )}

        {activeTab === 'settings' && effectiveIsAdmin && (
          <ConfigModal
            config={config}
            players={players}
            isAdmin={effectiveIsAdmin}
            isSuperAdmin={effectiveIsSuperAdmin}
            onSaveConfig={handleSaveConfig}
            onSavePlayers={handleSavePlayers}
            onAuthenticateSuperAdmin={handleAuthenticateSuperAdmin}
            onLogoutSuperAdmin={handleLogoutSuperAdmin}
            onExportData={handleExportData}
            onImportData={handleImportData}
            onResetData={handleResetData}
          />
        )}
      </main>

      {/* Minimalist Footer (Desktop only to keep mobile clean & uncluttered) */}
      <footer className="hidden lg:block w-full border-t border-white/5 bg-[#000000] py-8 px-6 text-center text-sm text-[#AEAEB2] space-y-1 select-none">
        <div className="font-semibold text-white">
          🍺🎾 {config.tournamentName}
        </div>
        <div className="text-xs text-[#8E8E93]">
          Desarrollado por Esteban Reyna • IA Factory Cancún
        </div>
      </footer>

      {/* Native iOS Bottom Tab Bar (4 clean tabs) */}
      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isAdmin={effectiveIsAdmin}
        pendingRequestsCount={effectiveIsAdmin ? pendingRequestsOnly.length : 0}
      />

      {/* Admin Unlock Modal */}
      <AdminModal
        isOpen={isAdminModalOpen}
        onClose={() => setIsAdminModalOpen(false)}
        config={config}
        players={players}
        onAuthenticate={handleAuthenticateAdmin}
        onAuthenticateSuperAdmin={handleAuthenticateSuperAdmin}
        onSelectCurrentPlayer={handleSelectCurrentPlayer}
      />

      {/* Pending Player Registrations Review Modal (Admins only) */}
      <PendingRegistrationsModal
        isOpen={isPendingRequestsModalOpen}
        onClose={() => setIsPendingRequestsModalOpen(false)}
        requests={registrationRequests}
        outOfCategoryLeads={outOfCategoryLeads}
        players={players}
        onApproveRequest={(newPlayer, remainingRequests) => {
          setPlayers(prev => [...prev.filter(p => p.id !== newPlayer.id), newPlayer]);
          setRegistrationRequests(remainingRequests);
        }}
        onRejectRequest={(remainingRequests) => {
          setRegistrationRequests(remainingRequests);
        }}
      />

      {/* PWA Install Modal / Banner */}
      <PWAInstallPrompt
        forceOpen={isInstallModalOpen}
        onClose={() => setIsInstallModalOpen(false)}
      />

      {/* Step-by-Step Interactive Rules Guide */}
      <RulesModal
        isOpen={isRulesModalOpen}
        onClose={() => setIsRulesModalOpen(false)}
      />
    </div>
  );
}

export default App;
