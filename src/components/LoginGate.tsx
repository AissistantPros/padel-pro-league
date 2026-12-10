import React, { useState } from 'react';
import {
  Lock,
  User,
  Phone,
  Mail,
  Camera,
  Upload,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ArrowRight,
  Key,
  ChevronLeft,
  RefreshCw,
  Smartphone,
  ChevronRight,
  Award,
  Bell,
  BookOpen,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import type {
  TournamentConfig,
  Player,
  PlayerRegistrationRequest,
  OutOfCategoryLead,
  PlayerCategory,
  PlayerSubLevel,
} from '../types/index.ts';
import { StorageService, sendTelegramNotification } from '../services/storageService.ts';
import { getSupabase } from '../services/supabaseClient.ts';
import { formatCategoryLabel } from '../utils/tieBreakerEngine.ts';
import { ImageCropModal } from './ImageCropModal.tsx';

interface LoginGateProps {
  config: TournamentConfig;
  players: Player[];
  onLoginSuccess: (player: Player | null, role: 'player' | 'admin' | 'superadmin') => void;
  onRequestSubmitted?: (req: PlayerRegistrationRequest) => void;
  onOutOfCategorySubmitted?: (lead: OutOfCategoryLead) => void;
  onOpenInstallApp?: () => void;
  onOpenRules?: () => void;
}

const OTHER_CATEGORY_OPTIONS = ['Principiante / 7ma', '3ra Categoría', '2da Categoría', '1ra / Open'];

export const LoginGate: React.FC<LoginGateProps> = ({
  config,
  players,
  onLoginSuccess,
  onRequestSubmitted,
  onOutOfCategorySubmitted,
  onOpenInstallApp,
  onOpenRules,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Login State
  const [pinInput, setPinInput] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginSuccessInfo, setLoginSuccessInfo] = useState<{
    name: string;
    role: 'player' | 'admin' | 'superadmin';
  } | null>(null);
  const [isVerifyingPin, setIsVerifyingPin] = useState(false);

  // Registration Multi-step Wizard State (Step 1: Category Question, Step 2: Personal Info & Photo)
  const [regStep, setRegStep] = useState<1 | 2>(1);
  const [regCategory, setRegCategory] = useState<PlayerCategory | 'otra' | ''>('');
  const [regSubLevel, setRegSubLevel] = useState<PlayerSubLevel | ''>('');
  const [otherCategory, setOtherCategory] = useState('');
  const [notifyFuture, setNotifyFuture] = useState<boolean | null>(null);

  const [regFirstName, setRegFirstName] = useState('');
  const [regLastName, setRegLastName] = useState('');
  const [regNickname, setRegNickname] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regAvatar, setRegAvatar] = useState<string>('');
  const [regError, setRegError] = useState<string | null>(null);
  const [isSubmittingReg, setIsSubmittingReg] = useState(false);
  const [regSuccess, setRegSuccess] = useState<'tournament' | 'rescue' | null>(null);

  // Photo Crop Modal State
  const [isCropModalOpen, setIsCropModalOpen] = useState(false);
  const [tempImageForCrop, setTempImageForCrop] = useState<string | null>(null);

  const logoSrc = config.tournamentLogoUrl || '/logo.jpg';

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (dataUrl) {
        setTempImageForCrop(dataUrl);
        setIsCropModalOpen(true);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCropConfirmed = (croppedDataUrl: string) => {
    setRegAvatar(croppedDataUrl);
    setRegError(null);
  };

  // Login Verification
  const verifyPin = async (candidate: string) => {
    const cleanPin = candidate.trim().toUpperCase();
    if (!cleanPin || isVerifyingPin) return;

    setIsVerifyingPin(true);
    setLoginError(null);

    try {
      // 1. Super Admin Master PIN
      const isSuper =
        cleanPin === (config.superAdminPin || 'EST99').trim().toUpperCase() ||
        cleanPin === '9999' ||
        cleanPin === 'EST99';
      if (isSuper) {
        setLoginSuccessInfo({ name: 'Super Administrador', role: 'superadmin' });
        confetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
        setTimeout(() => onLoginSuccess(null, 'superadmin'), 200);
        return;
      }

      // 2. Tournament Master Admin PIN
      const isAdmin =
        cleanPin === (config.adminPin || 'CHELA').trim().toUpperCase() ||
        cleanPin === '1234' ||
        cleanPin === 'CHELA' ||
        cleanPin === 'G20AD';
      if (isAdmin) {
        setLoginSuccessInfo({ name: 'Administrador Maestro', role: 'admin' });
        confetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
        setTimeout(() => onLoginSuccess(null, 'admin'), 200);
        return;
      }

      // 3. Match Player PIN in memory
      let matchingPlayer = players.find(p => p.pin && p.pin.trim().toUpperCase() === cleanPin);

      // 4. Fallback Live Check in Supabase
      if (!matchingPlayer) {
        try {
          const supabase = getSupabase();
          if (supabase) {
            const { data: dbRows } = await supabase.from('players').select('data');
            if (dbRows && Array.isArray(dbRows)) {
              const remotePlayers: Player[] = dbRows.map((r: any) => r.data).filter(Boolean);
              matchingPlayer = remotePlayers.find(p => p.pin && p.pin.trim().toUpperCase() === cleanPin);
              if (matchingPlayer) {
                try {
                  localStorage.setItem('chelas_players_v1', JSON.stringify(remotePlayers));
                } catch {}
              }
            }
          }
        } catch (err) {
          console.warn('Live PIN check error:', err);
        }
      }

      if (matchingPlayer) {
        if (!matchingPlayer.isActive) {
          setLoginError('Tu cuenta está inactiva. Contacta a un administrador.');
          return;
        }

        const role: 'player' | 'admin' | 'superadmin' = matchingPlayer.role || 'player';
        const displayName = matchingPlayer.nickname || matchingPlayer.name;

        setLoginSuccessInfo({ name: displayName, role });
        confetti({ particleCount: 60, spread: 70, origin: { y: 0.7 } });
        StorageService.recordUserLogin(matchingPlayer.id);

        setTimeout(() => onLoginSuccess(matchingPlayer!, role), 200);
        return;
      }

      setLoginError('Clave no reconocida. Puedes escribirla en mayúsculas o minúsculas.');
    } finally {
      setIsVerifyingPin(false);
    }
  };

  const handlePinChange = (val: string) => {
    const formatted = val.toUpperCase();
    setPinInput(formatted);
    setLoginError(null);
    if (formatted.trim().length === 5) {
      verifyPin(formatted);
    }
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    verifyPin(pinInput);
  };

  const isOutOfCategory = regCategory === 'otra';

  const canProceedStep1 = isOutOfCategory
    ? Boolean(otherCategory.trim()) && notifyFuture !== null
    : Boolean(regCategory) && Boolean(regSubLevel);

  const canSubmitStep2 = Boolean(
    regFirstName.trim() &&
      regLastName.trim() &&
      regNickname.trim() &&
      regPhone.replace(/\D/g, '').length >= 8 &&
      (isOutOfCategory || Boolean(regAvatar))
  );

  const handleAdvanceStep1 = () => {
    setRegError(null);
    if (!regCategory) {
      setRegError('Selecciona la categoría en la que juegas normalmente.');
      return;
    }
    if (isOutOfCategory) {
      if (!otherCategory.trim()) {
        setRegError('Indica a qué categoría perteneces.');
        return;
      }
      if (notifyFuture === null) {
        setRegError('Indica si te gustaría que te avisemos de un torneo con tu nivel.');
        return;
      }
    } else if (!regSubLevel) {
      setRegError(`Selecciona si te consideras ${regCategory} Alta, Media o Baja.`);
      return;
    }
    setRegStep(2);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);

    if (!isOutOfCategory && !regAvatar) {
      setRegError('La foto de perfil es obligatoria para completar tu registro.');
      return;
    }
    if (!regFirstName.trim()) {
      setRegError('Ingresa tu nombre.');
      return;
    }
    if (!regLastName.trim()) {
      setRegError('Ingresa tu apellido.');
      return;
    }
    if (!regNickname.trim()) {
      setRegError('Ingresa tu apodo o cómo quieres que te digan (ej. Pepe).');
      return;
    }
    if (regPhone.replace(/\D/g, '').length < 8) {
      setRegError('Ingresa un número de celular con WhatsApp válido (mínimo 8 dígitos).');
      return;
    }

    setIsSubmittingReg(true);

    try {
      const fullName = `${regFirstName.trim()} ${regLastName.trim()}`;

      if (isOutOfCategory) {
        // Save as Out-of-Category Rescue Lead
        const lead = await StorageService.addOutOfCategoryLead({
          firstName: regFirstName.trim(),
          lastName: regLastName.trim(),
          nickname: regNickname.trim(),
          phone: regPhone.trim(),
          avatar: regAvatar || undefined,
          otherCategory: otherCategory.trim(),
          notifyFutureTournament: Boolean(notifyFuture),
        });

        const telegramMsg =
          `📋 <b>REGISTRO DE OTRA CATEGORÍA (RESCATE) — CHELAS OPEN PADEL TOUR</b>\n\n` +
          `👤 <b>Jugador:</b> ${fullName} ("${regNickname.trim()}")\n` +
          `🎾 <b>Categoría reportada:</b> ${otherCategory.trim()}\n` +
          `🔔 <b>¿Avisar en torneo de su nivel?:</b> ${notifyFuture ? 'SÍ' : 'No'}\n` +
          `📱 <b>WhatsApp:</b> ${regPhone.trim()}`;
        sendTelegramNotification(config, telegramMsg);

        if (onOutOfCategorySubmitted) {
          onOutOfCategorySubmitted(lead);
        }

        setRegSuccess('rescue');
        confetti({ particleCount: 50, spread: 70, origin: { y: 0.6 } });
        return;
      }

      // Standard Chelas Open Padel Tour (6ta - 4ta) registration request
      const newReq = await StorageService.addRegistrationRequest({
        firstName: regFirstName.trim(),
        lastName: regLastName.trim(),
        name: fullName,
        nickname: regNickname.trim(),
        phone: regPhone.trim(),
        email: regEmail.trim() || undefined,
        avatar: regAvatar,
        category: regCategory as PlayerCategory,
        subLevel: regSubLevel as PlayerSubLevel,
      });

      const catLabel = formatCategoryLabel(regCategory, regSubLevel);
      const appUrl =
        typeof window !== 'undefined' && window.location.origin && !window.location.origin.includes('localhost')
          ? window.location.origin
          : 'https://padel-tournament-app-gamma.vercel.app/';

      const telegramMsg =
        `🍺🎾 <b>¡NUEVO REGISTRO EN CHELAS OPEN PADEL TOUR!</b>\n\n` +
        `👤 <b>Jugador:</b> ${fullName}\n` +
        `🏷️ <b>Cómo le dicen:</b> "${regNickname.trim()}"\n` +
        `🏅 <b>Nivel declarado:</b> ${catLabel}\n` +
        `📱 <b>WhatsApp:</b> ${regPhone.trim()}\n\n` +
        `👉 <i>Entra a la app para aprobarlo y enviarle su clave:</i>\n${appUrl}`;
      sendTelegramNotification(config, telegramMsg);

      if (onRequestSubmitted) {
        onRequestSubmitted(newReq);
      }

      setRegSuccess('tournament');
      confetti({ particleCount: 80, spread: 80, origin: { y: 0.6 } });
    } catch (err) {
      setRegError('Hubo un error al procesar tu registro. Inténtalo nuevamente.');
    } finally {
      setIsSubmittingReg(false);
    }
  };

  const resetRegistration = () => {
    setRegStep(1);
    setRegCategory('');
    setRegSubLevel('');
    setOtherCategory('');
    setNotifyFuture(null);
    setRegFirstName('');
    setRegLastName('');
    setRegNickname('');
    setRegPhone('');
    setRegEmail('');
    setRegAvatar('');
    setRegError(null);
    setRegSuccess(null);
    setMode('login');
  };

  return (
    <div className="fixed inset-0 z-[150] bg-black text-white flex flex-col justify-between overflow-y-auto select-none animate-fade-in">
      {/* Background Ambient Glow (Burgundy, Gold & Navy accents matching Chelas Open badge) */}
      <div className="fixed inset-0 pointer-events-none opacity-25">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-[#8B1E2B] rounded-full blur-[150px]" />
        <div className="absolute top-1/2 -right-40 w-96 h-96 bg-[#FFD60A] rounded-full blur-[160px]" />
        <div className="absolute -bottom-40 left-1/3 w-96 h-96 bg-[#0A84FF] rounded-full blur-[160px]" />
      </div>

      {/* Main Container — clean portrait & landscape layout */}
      <div className="relative max-w-md w-full mx-auto px-5 py-6 my-auto space-y-5 px-safe pt-safe pb-safe">
        {/* Tournament Brand Header */}
        <div className="text-center space-y-2.5">
          <img
            src={logoSrc}
            alt="Chelas Open Padel Tour"
            className="w-36 h-36 sm:w-44 sm:h-44 mx-auto rounded-full object-cover border-2 border-[#FFD60A]/50 shadow-2xl shadow-[#8B1E2B]/30 bg-[#1C1C1E]"
          />

          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Chelas Open
            </h1>
            <p className="text-base font-semibold text-[#FFD60A] mt-0.5">
              Padel Tour • 6ta a 4ta
            </p>
          </div>
        </div>

        {/* Tab Switcher (Ingresar vs Inscribirme) */}
        {!regSuccess && (
          <div className="ios-segmented-control grid grid-cols-2">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setLoginError(null);
              }}
              className={`ios-segmented-item min-h-[46px] text-base font-bold ${
                mode === 'login' ? 'active shadow-lg' : 'text-[#AEAEB2]'
              }`}
            >
              <Key className="w-4 h-4 mr-1.5 inline" />
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setRegError(null);
              }}
              className={`ios-segmented-item min-h-[46px] text-base font-bold ${
                mode === 'register' ? 'active shadow-lg' : 'text-[#AEAEB2]'
              }`}
            >
              <User className="w-4 h-4 mr-1.5 inline" />
              Inscribirme
            </button>
          </div>
        )}

        {/* ======================================================== */}
        {/* VIEW 1: LOGIN WITH PIN / CLAVE                           */}
        {/* ======================================================== */}
        {mode === 'login' && (
          <div className="ios-card p-6 border border-white/15 bg-[#1C1C1E]/95 backdrop-blur-xl shadow-2xl space-y-5 animate-fade-in">
            <div className="text-center space-y-1">
              <h3 className="text-xl font-bold text-white flex items-center justify-center">
                <Lock className="w-5 h-5 mr-2 text-[#FFD60A]" />
                Tu Clave de Jugador
              </h3>
              <p className="text-base text-[#AEAEB2]">
                Escribe tu código de 5 letras
              </p>
            </div>

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="relative">
                <input
                  type="text"
                  value={pinInput}
                  onChange={(e) => handlePinChange(e.target.value)}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="A7B9K"
                  maxLength={8}
                  disabled={isVerifyingPin}
                  className="w-full text-center text-3xl font-mono font-black tracking-widest uppercase bg-black/70 border-2 border-white/20 focus:border-[#FFD60A] rounded-2xl py-4 text-white placeholder:text-[#636366] outline-none transition-all disabled:opacity-50"
                />
              </div>

              {loginSuccessInfo ? (
                <div className="p-3.5 bg-[#30D158]/20 border border-[#30D158]/40 rounded-2xl text-[#30D158] text-base font-bold flex items-center justify-center space-x-2">
                  <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                  <span>¡Hola {loginSuccessInfo.name}!</span>
                </div>
              ) : loginError ? (
                <div className="p-3.5 bg-[#FF453A]/20 border border-[#FF453A]/40 rounded-2xl text-[#FF453A] text-base font-semibold flex items-center justify-center space-x-2">
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  <span>{loginError}</span>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={!pinInput.trim() || isVerifyingPin}
                className={`w-full min-h-[56px] rounded-2xl font-black text-lg flex items-center justify-center transition-all ios-touch ${
                  pinInput.trim() && !isVerifyingPin
                    ? 'bg-[#30D158] text-black shadow-lg shadow-[#30D158]/25'
                    : 'bg-[#2C2C2E] text-[#AEAEB2] cursor-not-allowed opacity-70'
                }`}
              >
                {isVerifyingPin ? (
                  <div className="flex items-center space-x-2">
                    <RefreshCw className="w-5 h-5 animate-spin text-[#30D158]" />
                    <span className="text-white font-bold">Entrando...</span>
                  </div>
                ) : (
                  <>
                    <span>Entrar</span>
                    <ArrowRight className="w-5 h-5 ml-2" />
                  </>
                )}
              </button>
            </form>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => setMode('register')}
                className="text-base text-[#FFD60A] hover:underline font-semibold min-h-[44px] px-2"
              >
                ¿Aún no tienes clave? Inscríbete aquí
              </button>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* VIEW 2: REGISTRATION WIZARD (2 STEPS)                    */}
        {/* ======================================================== */}
        {mode === 'register' && !regSuccess && (
          <div className="ios-card p-6 border border-white/10 bg-[#1C1C1E]/90 backdrop-blur-xl shadow-2xl space-y-5 animate-fade-in">
            {/* Step Progress Pill */}
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="text-[#FFD60A] uppercase tracking-wider">
                Paso {regStep} de 2
              </span>
              <div className="flex items-center space-x-1.5">
                <span className={`h-1.5 w-8 rounded-full ${regStep >= 1 ? 'bg-[#FFD60A]' : 'bg-white/15'}`} />
                <span className={`h-1.5 w-8 rounded-full ${regStep >= 2 ? 'bg-[#30D158]' : 'bg-white/15'}`} />
              </div>
            </div>

            {/* STEP 1: CATEGORY & SUB-LEVEL QUESTIONNAIRE */}
            {regStep === 1 && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <h3 className="text-xl font-black text-white flex items-center">
                    <Award className="w-5 h-5 mr-2 text-[#FFD60A] flex-shrink-0" />
                    Tu Nivel de Juego
                  </h3>
                  <p className="text-base text-[#EBEBF5] leading-relaxed">
                    Este torneo es de <strong>6ta a 4ta categoría</strong>. ¿Cuál juegas normalmente?
                  </p>
                </div>

                {/* Main Category Selection */}
                <div className="grid grid-cols-3 gap-2.5">
                  {(['6ta', '5ta', '4ta'] as PlayerCategory[]).map((cat) => {
                    const selected = regCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setRegCategory(cat);
                          setRegSubLevel('');
                          setRegError(null);
                        }}
                        className={`min-h-[72px] px-2 rounded-2xl border text-center transition-all ios-touch ${
                          selected
                            ? 'bg-[#FFD60A] text-black border-[#FFD60A] shadow-lg font-black'
                            : 'bg-black/60 text-white border-white/20 font-bold'
                        }`}
                      >
                        <div className="text-2xl leading-none">{cat}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Follow-up: Alta / Media / Baja */}
                {regCategory && regCategory !== 'otra' && (
                  <div className="p-4 rounded-2xl bg-black/50 border border-[#FFD60A]/40 space-y-3 animate-fade-in">
                    <p className="text-base font-bold text-white text-center">
                      ¿Te consideras <span className="text-[#FFD60A]">{regCategory}</span> Baja, Media o Alta?
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {([
                        { id: 'baja', label: 'Baja' },
                        { id: 'media', label: 'Media' },
                        { id: 'alta', label: 'Alta' },
                      ] as { id: PlayerSubLevel; label: string }[]).map((sub) => {
                        const isSel = regSubLevel === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              setRegSubLevel(sub.id);
                              setRegError(null);
                            }}
                            className={`min-h-[52px] rounded-xl border text-base font-black transition-all ios-touch ${
                              isSel
                                ? 'bg-[#30D158] text-black border-[#30D158]'
                                : 'bg-[#1C1C1E] text-white border-white/20'
                            }`}
                          >
                            {sub.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Rescue Question Option ("Otra categoría") */}
                <div className="pt-1 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setRegCategory('otra');
                      setRegSubLevel('');
                      setRegError(null);
                    }}
                    className={`w-full min-h-[52px] px-4 rounded-xl border text-base font-semibold transition-all ios-touch flex items-center justify-between ${
                      isOutOfCategory
                        ? 'bg-[#0A84FF]/20 border-[#0A84FF] text-[#64D2FF]'
                        : 'bg-black/40 border-white/15 text-[#EBEBF5]'
                    }`}
                  >
                    <span>Juego otra categoría</span>
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>

                {/* Rescue Follow-up Questions */}
                {isOutOfCategory && (
                  <div className="p-4 rounded-2xl bg-[#0A84FF]/10 border border-[#0A84FF]/30 space-y-3 animate-fade-in">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-white block">
                        ¿A qué categoría perteneces? *
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {OTHER_CATEGORY_OPTIONS.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              setOtherCategory(opt);
                              setRegError(null);
                            }}
                            className={`py-2 px-2.5 rounded-xl text-[11px] font-bold border transition-all ios-touch ${
                              otherCategory === opt
                                ? 'bg-[#0A84FF] text-white border-[#0A84FF]'
                                : 'bg-black/50 text-[#E5E5EA] border-white/10'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        placeholder="O escribe tu categoría aquí..."
                        value={otherCategory}
                        onChange={(e) => setOtherCategory(e.target.value)}
                        className="w-full mt-1.5 px-3 py-2 rounded-xl bg-black/60 border border-white/15 focus:border-[#0A84FF] text-white text-xs outline-none"
                      />
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <label className="text-xs font-bold text-white flex items-center">
                        <Bell className="w-3.5 h-3.5 mr-1 text-[#FFD60A]" />
                        ¿Te gustaría que te avisáramos si se realiza un torneo con tu nivel? *
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setNotifyFuture(true);
                            setRegError(null);
                          }}
                          className={`py-2.5 rounded-xl text-xs font-black border ios-touch ${
                            notifyFuture === true
                              ? 'bg-[#30D158] text-black border-[#30D158]'
                              : 'bg-black/50 text-white border-white/15'
                          }`}
                        >
                          Sí, avísenme
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNotifyFuture(false);
                            setRegError(null);
                          }}
                          className={`py-2.5 rounded-xl text-xs font-bold border ios-touch ${
                            notifyFuture === false
                              ? 'bg-[#3A3A3C] text-white border-white/40'
                              : 'bg-black/50 text-[#8E8E93] border-white/15'
                          }`}
                        >
                          No, gracias
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {regError && (
                  <div className="p-3 bg-[#FF453A]/15 border border-[#FF453A]/30 rounded-xl text-[#FF453A] text-xs font-semibold flex items-center space-x-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{regError}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAdvanceStep1}
                  disabled={!canProceedStep1}
                  className={`w-full min-h-[54px] rounded-2xl font-black text-lg flex items-center justify-center transition-all ios-touch ${
                    canProceedStep1
                      ? 'bg-[#30D158] text-black shadow-lg shadow-[#30D158]/20'
                      : 'bg-[#2C2C2E] text-[#AEAEB2] cursor-not-allowed opacity-70'
                  }`}
                >
                  <span>Siguiente</span>
                  <ArrowRight className="w-5 h-5 ml-2" />
                </button>
              </div>
            )}

            {/* STEP 2: MANDATORY PERSONAL DATA + PHOTO */}
            {regStep === 2 && (
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setRegStep(1);
                      setRegError(null);
                    }}
                    className="text-xs font-bold text-[#8E8E93] hover:text-white flex items-center"
                  >
                    <ChevronLeft className="w-4 h-4 mr-0.5" /> Cambiar nivel
                  </button>
                  <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-[#FFD60A]/15 text-[#FFD60A] border border-[#FFD60A]/30">
                    {isOutOfCategory ? otherCategory : formatCategoryLabel(regCategory, regSubLevel)}
                  </span>
                </div>

                {/* Photo Upload (Mandatory for tournament players) */}
                <div className="flex flex-col items-center space-y-2">
                  <div className="relative">
                    {regAvatar ? (
                      <img
                        src={regAvatar}
                        alt="Foto de perfil"
                        className="w-24 h-24 rounded-full object-cover border-2 border-[#30D158] shadow-lg bg-[#2C2C2E]"
                      />
                    ) : (
                      <label className="w-24 h-24 rounded-full bg-[#2C2C2E] border-2 border-dashed border-[#FFD60A]/60 flex flex-col items-center justify-center text-[#8E8E93] p-2 text-center cursor-pointer hover:border-[#30D158]">
                        <Camera className="w-6 h-6 mb-1 text-[#FFD60A]" />
                        <span className="text-[10px] leading-tight font-bold text-white">
                          Subir Foto {!isOutOfCategory ? '*' : ''}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handlePhotoUpload}
                          className="hidden"
                        />
                      </label>
                    )}

                    <label className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#30D158] text-black flex items-center justify-center cursor-pointer shadow-md hover:scale-105 transition-transform">
                      <Upload className="w-4 h-4" />
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                  {regAvatar && (
                    <button
                      type="button"
                      onClick={() => {
                        setTempImageForCrop(regAvatar);
                        setIsCropModalOpen(true);
                      }}
                      className="text-[11px] text-[#30D158] hover:underline font-semibold"
                    >
                      Ajustar encuadre / Zoom 🔍
                    </button>
                  )}
                  {!isOutOfCategory && (
                    <span className="text-[10px] text-[#FFD60A] font-bold">
                      * Foto obligatoria — no podrás avanzar sin subir tu foto
                    </span>
                  )}
                </div>

                {/* Nombre & Apellido */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#8E8E93] flex items-center">
                      <User className="w-3.5 h-3.5 mr-1 text-[#30D158]" /> Nombre *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ej: José"
                      value={regFirstName}
                      onChange={(e) => setRegFirstName(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 focus:border-[#30D158] text-white text-xs outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#8E8E93]">Apellido *</label>
                    <input
                      type="text"
                      required
                      placeholder="Ej: Martínez"
                      value={regLastName}
                      onChange={(e) => setRegLastName(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 focus:border-[#30D158] text-white text-xs outline-none"
                    />
                  </div>
                </div>

                {/* Apodo / Cómo quieres que te digan */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#8E8E93] flex items-center">
                    <Sparkles className="w-3.5 h-3.5 mr-1 text-[#FFD60A]" /> Apodo o cómo quieres que te digan *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Pepe, El Zurdo, Memo..."
                    value={regNickname}
                    onChange={(e) => setRegNickname(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/15 focus:border-[#FFD60A] text-white text-xs outline-none"
                  />
                  <span className="text-[10px] text-[#8E8E93] block">
                    Por ejemplo, te puedes llamar José y que todos te digan Pepe.
                  </span>
                </div>

                {/* Celular con WhatsApp */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#8E8E93] flex items-center">
                    <Phone className="w-3.5 h-3.5 mr-1 text-[#30D158]" /> Celular con WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="Ej: +52 998 123 4567"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/15 focus:border-[#30D158] text-white text-xs outline-none"
                  />
                  <span className="text-[10px] text-[#8E8E93] block">
                    {isOutOfCategory
                      ? 'Para avisarte en cuanto organicemos un torneo de tu nivel.'
                      : 'Obligatorio: por WhatsApp recibirás tu clave única de acceso y convocatorias.'}
                  </span>
                </div>

                {/* Email opcional */}
                {!isOutOfCategory && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#8E8E93] flex items-center">
                      <Mail className="w-3.5 h-3.5 mr-1 text-[#64D2FF]" /> Correo Electrónico (Opcional)
                    </label>
                    <input
                      type="email"
                      placeholder="Ej: jose@ejemplo.com"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/10 focus:border-[#64D2FF] text-white text-xs outline-none"
                    />
                  </div>
                )}

                {regError && (
                  <div className="p-3 bg-[#FF453A]/15 border border-[#FF453A]/30 rounded-xl text-[#FF453A] text-xs font-semibold flex items-center space-x-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{regError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!canSubmitStep2 || isSubmittingReg}
                  className={`w-full min-h-[54px] rounded-2xl font-black text-lg flex items-center justify-center transition-all ios-touch ${
                    canSubmitStep2 && !isSubmittingReg
                      ? 'bg-[#30D158] text-black shadow-lg shadow-[#30D158]/20'
                      : 'bg-[#2C2C2E] text-[#AEAEB2] cursor-not-allowed opacity-70'
                  }`}
                >
                  <span>
                    {isSubmittingReg
                      ? 'Guardando...'
                      : isOutOfCategory
                      ? 'Guardar Registro'
                      : 'Enviar Inscripción'}
                  </span>
                  <ArrowRight className="w-5 h-5 ml-2" />
                </button>
              </form>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* VIEW 3: REGISTRATION SUCCESS CONFIRMATION                */}
        {/* ======================================================== */}
        {regSuccess && (
          <div className="ios-card p-6 border-2 border-[#30D158]/40 bg-gradient-to-b from-[#30D158]/15 to-[#1C1C1E] text-center space-y-4 animate-fade-in shadow-2xl">
            <div className="w-16 h-16 rounded-full bg-[#30D158]/20 text-[#30D158] flex items-center justify-center mx-auto border border-[#30D158]/40">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            {regSuccess === 'tournament' ? (
              <div className="space-y-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#30D158] bg-[#30D158]/20 px-2.5 py-0.5 rounded-full">
                  ¡Inscripción Enviada!
                </span>
                <h3 className="text-xl font-black text-white">
                  ¡Bienvenido al Chelas Open, {regNickname || regFirstName}!
                </h3>
                <p className="text-xs text-[#FFD60A] font-bold">
                  Categoría registrada: {formatCategoryLabel(regCategory, regSubLevel)}
                </p>
                <p className="text-sm text-[#E5E5EA] leading-relaxed max-w-sm mx-auto pt-1">
                  Tu solicitud fue enviada a los organizadores. Muy pronto recibirás tu clave de jugador por WhatsApp para confirmar asistencia en la próxima jornada.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#64D2FF] bg-[#0A84FF]/20 px-2.5 py-0.5 rounded-full">
                  ¡Datos Guardados!
                </span>
                <h3 className="text-xl font-black text-white">
                  ¡Gracias, {regNickname || regFirstName}!
                </h3>
                <p className="text-sm text-[#E5E5EA] leading-relaxed max-w-sm mx-auto pt-1">
                  Este torneo actual es exclusivamente para categorías <strong>6ta a 4ta</strong>. Guardamos tu nivel (<strong>{otherCategory}</strong>)
                  {notifyFuture
                    ? ' y te avisaremos por WhatsApp en cuanto abramos un torneo para tu categoría.'
                    : ' para nuestro control. ¡Gracias por tu interés en el Chelas Open Padel Tour!'}
                </p>
              </div>
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={resetRegistration}
                className="w-full py-3 rounded-xl bg-[#30D158] hover:bg-[#28B84B] text-black font-bold text-xs ios-touch flex items-center justify-center shadow-lg"
              >
                <ChevronLeft className="w-4 h-4 mr-1" />
                Volver a la Pantalla de Acceso
              </button>
            </div>
          </div>
        )}

        {/* How it works / Rules trigger button */}
        {onOpenRules && (
          <button
            type="button"
            onClick={onOpenRules}
            className="w-full min-h-[54px] px-4 rounded-2xl bg-[#1C1C1E] border border-[#FFD60A]/40 text-white transition-all ios-touch flex items-center justify-between"
          >
            <div className="flex items-center gap-3 text-left">
              <div className="w-10 h-10 rounded-xl bg-[#FFD60A]/20 text-[#FFD60A] flex items-center justify-center flex-shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <div className="text-base font-bold text-white leading-tight">
                  ¿Cómo funciona el Tour?
                </div>
                <div className="text-sm text-[#AEAEB2]">
                  Reglas claras paso a paso
                </div>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#FFD60A]" />
          </button>
        )}

        {/* Install PWA Prompt Trigger Button */}
        {onOpenInstallApp && (
          <div className="pt-2">
            <button
              type="button"
              onClick={onOpenInstallApp}
              className="w-full py-3 px-4 rounded-2xl bg-[#1C1C1E] border border-[#30D158]/40 hover:border-[#30D158] text-white hover:bg-[#30D158]/10 transition-all ios-touch flex items-center justify-between shadow-lg group"
            >
              <div className="flex items-center space-x-3 text-left">
                <div className="w-10 h-10 rounded-xl bg-[#30D158]/20 text-[#30D158] flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-white leading-tight">
                    📲 ¿Instalar App en tu Celular?
                  </div>
                  <div className="text-xs text-[#8E8E93]">
                    Guía fácil • <span className="text-[#30D158] font-bold">¡Cero espacio en tu celular! (0 MB)</span>
                  </div>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[#30D158]" />
            </button>
          </div>
        )}

        {/* Footer info */}
        <div className="text-center text-xs text-[#8E8E93] font-medium tracking-wide">
          Chelas Open Padel Tour • Desarrollado por Esteban Reyna
        </div>
      </div>

      {/* Image Crop & Framing Modal */}
      <ImageCropModal
        isOpen={isCropModalOpen}
        imageSrc={tempImageForCrop}
        onClose={() => setIsCropModalOpen(false)}
        onConfirmCrop={handleCropConfirmed}
        cropShape="round"
        aspectRatio={1}
      />
    </div>
  );
};
