import React, { useState } from 'react';
import {
  X,
  ChevronRight,
  ChevronLeft,
  Users,
  Trophy,
  Flame,
  Scale,
  CalendarClock,
  CheckCircle2,
} from 'lucide-react';

interface RulesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SECTIONS = [
  { id: 0, short: 'Idea', title: '¿Cómo funciona el Tour?', icon: Users },
  { id: 1, short: 'Juegos', title: 'Los 3 Juegos Iniciales', icon: Trophy },
  { id: 2, short: 'Finales', title: 'El Juego 4 y Cruces', icon: Flame },
  { id: 3, short: 'Desempate', title: 'Puntos de Desempate', icon: Scale },
  { id: 4, short: 'Cupo', title: 'Lista de Espera y Multas', icon: CalendarClock },
] as const;

export const RulesModal: React.FC<RulesModalProps> = ({ isOpen, onClose }) => {
  const [step, setStep] = useState<number>(0);

  if (!isOpen) return null;

  const isLast = step === SECTIONS.length - 1;
  const currentSection = SECTIONS[step];

  return (
    <div className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 select-none animate-fade-in">
      <div className="absolute inset-0" onClick={onClose} />

      <div className="relative w-full max-w-lg bg-[#141416] border-t sm:border border-white/15 rounded-t-[28px] sm:rounded-[28px] text-white shadow-2xl z-10 max-h-[92vh] flex flex-col overflow-hidden pb-safe">
        {/* Drag handle on mobile */}
        <div className="w-12 h-1.5 bg-white/25 rounded-full mx-auto mt-3 sm:hidden flex-shrink-0" />

        {/* Header */}
        <div className="px-5 pt-4 pb-3 border-b border-white/10 flex items-center justify-between gap-3 flex-shrink-0">
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-wider text-[#FFD60A]">
              Reglamento Oficial • Paso {step + 1} de {SECTIONS.length}
            </div>
            <h2 className="text-xl font-black text-white truncate mt-0.5">
              {currentSection.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 rounded-full bg-[#2C2C2E] text-white flex items-center justify-center ios-touch flex-shrink-0"
            aria-label="Cerrar reglamento"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section Quick-Jump Pills (clean, horizontal scroll, big tap area) */}
        <div className="px-4 py-3 border-b border-white/10 flex items-center gap-2 overflow-x-auto flex-shrink-0">
          {SECTIONS.map((s) => {
            const active = s.id === step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`min-h-[40px] px-3.5 rounded-full text-sm font-bold whitespace-nowrap transition-all ios-touch border ${
                  active
                    ? 'bg-[#30D158] text-black border-[#30D158]'
                    : 'bg-[#1C1C1E] text-[#EBEBF5] border-white/15'
                }`}
              >
                {s.id + 1}. {s.short}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content — ONE clear topic at a time, big 16px-18px font */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4 text-base text-[#EBEBF5] leading-relaxed">
          {/* ========================================================== */}
          {/* STEP 1: LA IDEA Y GRUPOS ALTO / BAJO                       */}
          {/* ========================================================== */}
          {step === 0 && (
            <>
              <p className="text-lg font-semibold text-white leading-snug">
                El objetivo es simple: que <span className="text-[#30D158]">todos los partidos sean parejos</span> y emocionantes para todos.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-4 rounded-2xl bg-[#FFD60A]/15 border border-[#FFD60A]/40 space-y-1">
                  <div className="text-base font-black text-[#FFD60A]">🔥 Grupo Alto</div>
                  <p className="text-sm text-[#EBEBF5]">
                    La mitad de asistentes del día con mayor handicap.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#0A84FF]/15 border border-[#0A84FF]/40 space-y-1">
                  <div className="text-base font-black text-[#64D2FF]">⚡ Grupo Bajo</div>
                  <p className="text-sm text-[#EBEBF5]">
                    La otra mitad con menor handicap ese día.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#1C1C1E] border border-white/10 space-y-2">
                <div className="text-base font-bold text-white">¿Qué es tu Handicap?</div>
                <p className="text-base text-[#EBEBF5]">
                  Es tu <strong>promedio de puntos por fecha jugada</strong>. Así medimos tu nivel real, aunque faltes alguna semana.
                </p>
                <p className="text-sm text-[#AEAEB2]">
                  Ejemplo: Si vas en 9° general pero hoy vinieron los 8 de arriba, te toca jugar en Grupo Bajo — ¡gran oportunidad para sumar muchos puntos!
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-[#0A84FF]/10 border border-[#0A84FF]/30 space-y-1.5">
                <div className="text-base font-bold text-[#64D2FF]">🎯 Primeras 2 fechas (Calibración)</div>
                <p className="text-sm text-[#EBEBF5]">
                  Las primeras 2 fechas de cada jugador sirven para calcular su nivel real. Si entras por primera vez desde la Fecha 3, inicias en Grupo Bajo sin bonos extra ni castigos de rango (juegas a ×1.0) durante tus primeras 2 fechas.
                </p>
              </div>
            </>
          )}

          {/* ========================================================== */}
          {/* STEP 2: LOS 3 JUEGOS INICIALES Y MARCADOR                  */}
          {/* ========================================================== */}
          {step === 1 && (
            <>
              <div className="p-4 rounded-2xl bg-[#1C1C1E] border border-white/10 space-y-2">
                <div className="text-base font-bold text-[#30D158]">Al mejor de 7 games</div>
                <p className="text-base text-[#EBEBF5]">
                  Cada partido se juega a <strong>7 games</strong> (no sets). Los marcadores posibles son:
                </p>
                <div className="grid grid-cols-4 gap-2 pt-1 text-center font-mono font-black text-lg text-white">
                  <span className="py-2 rounded-xl bg-[#2C2C2E]">7-0</span>
                  <span className="py-2 rounded-xl bg-[#2C2C2E]">6-1</span>
                  <span className="py-2 rounded-xl bg-[#2C2C2E]">5-2</span>
                  <span className="py-2 rounded-xl bg-[#2C2C2E]">4-3</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#FFD60A]/15 border border-[#FFD60A]/40 space-y-1.5">
                <div className="text-base font-bold text-[#FFD60A]">🔥 Si empatan 3-3</div>
                <p className="text-base text-[#EBEBF5]">
                  Se juega un <strong>Tie-Break a 7 puntos</strong> (con diferencia de 2). Si llegan empatados, gana el primero que llegue a <strong>10 puntos</strong> (aunque sea 10-9). El ganador queda <strong>4-3</strong>.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-[#1C1C1E] border border-white/10 space-y-2.5">
                <div className="text-base font-bold text-white">¿Cómo rotan las parejas? (16 jugadores)</div>
                <div className="space-y-2 text-base">
                  <div>
                    <strong className="text-[#30D158]">Juego 1:</strong> 2 pistas de Alto y 2 de Bajo.
                  </div>
                  <div>
                    <strong className="text-[#30D158]">Juego 2:</strong> En la misma pista, todos cambian de pareja.
                  </div>
                  <div>
                    <strong className="text-[#30D158]">Juego 3:</strong> Los 2 mejores de Pista 1 enfrentan a los 2 mejores de Pista 2. Entre los 4 restantes se arma 3ª vs 4ª pareja por puntaje. Igual en Grupo Bajo.
                  </div>
                </div>
                <p className="text-sm text-[#AEAEB2] pt-1">
                  Si una jornada se juega con 12 u 8 jugadores, la app arma automáticamente las 3 rondas y las finales.
                </p>
              </div>
            </>
          )}

          {/* ========================================================== */}
          {/* STEP 3: EL JUEGO 4 — FINALES Y MULTIPLICADORES             */}
          {/* ========================================================== */}
          {step === 2 && (
            <>
              <p className="text-base text-[#EBEBF5]">
                Al terminar los 3 juegos iniciales se juegan <strong className="text-white">4 finales</strong> donde se define el día y la pelea por subir o bajar de grupo:
              </p>

              <div className="space-y-2.5">
                <div className="p-3.5 rounded-2xl bg-[#FFD60A]/15 border border-[#FFD60A]/40 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-base font-bold text-white">🏆 Final Grupo Alto</div>
                    <div className="text-sm text-[#EBEBF5]">1° y 4° Alto vs 2° y 3° Alto</div>
                  </div>
                  <span className="font-mono text-base font-black text-[#FFD60A] bg-black/50 px-3 py-1 rounded-xl flex-shrink-0">
                    ×1.0
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#FF9F0A]/15 border border-[#FF9F0A]/50 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-base font-bold text-white">🔥 Cruce: 3° Alto vs 2° Bajo</div>
                    <div className="text-sm text-[#EBEBF5]">5°-6° Alto vs 3°-4° Bajo</div>
                  </div>
                  <div className="text-right font-mono text-sm font-black flex-shrink-0">
                    <div className="text-[#FFD60A]">Alto ×0.7</div>
                    <div className="text-[#30D158]">Bajo ×1.3</div>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#FF453A]/15 border border-[#FF453A]/50 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-base font-bold text-white">⚡ Gran Cruce: 4° Alto vs 1° Bajo</div>
                    <div className="text-sm text-[#EBEBF5]">7°-8° Alto vs 1°-2° Bajo</div>
                  </div>
                  <div className="text-right font-mono text-sm font-black flex-shrink-0">
                    <div className="text-[#FFD60A]">Alto ×0.6</div>
                    <div className="text-[#30D158]">Bajo ×1.4</div>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#0A84FF]/15 border border-[#0A84FF]/40 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-base font-bold text-white">🛡️ Final Grupo Bajo</div>
                    <div className="text-sm text-[#EBEBF5]">5° y 8° Bajo vs 6° y 7° Bajo</div>
                  </div>
                  <span className="font-mono text-base font-black text-[#64D2FF] bg-black/50 px-3 py-1 rounded-xl flex-shrink-0">
                    ×1.0
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#1C1C1E] border border-white/15 space-y-2">
                <div className="text-base font-bold text-[#30D158]">Ejemplo real del Gran Cruce:</div>
                <div className="space-y-1 text-base text-[#EBEBF5]">
                  <div>• Si <strong>4° Alto</strong> gana <strong>7-0</strong> → suma <strong>4.2 pts</strong> (4-3 → 2.4 pts)</div>
                  <div>• Si <strong>1° Bajo</strong> gana <strong>4-3</strong> → ¡suma <strong>5.6 pts</strong>!</div>
                </div>
                <p className="text-sm text-[#AEAEB2]">
                  Así nadie arriba se relaja y quienes están abajo tienen premio real por ganarles.
                </p>
              </div>
            </>
          )}

          {/* ========================================================== */}
          {/* STEP 4: DESEMPATES ACUMULABLES                             */}
          {/* ========================================================== */}
          {step === 3 && (
            <>
              <p className="text-base text-[#EBEBF5]">
                Cada detalle bueno (o malo) suma o resta decimales que se <strong className="text-white">acumulan en tu puntaje total</strong> durante todo el torneo:
              </p>

              <div className="ios-grouped-list">
                <div className="ios-grouped-row justify-between gap-3">
                  <span className="text-base text-white font-medium">Ganar 3 / 2 / 1 juegos iniciales</span>
                  <span className="font-mono text-base font-bold text-[#30D158] flex-shrink-0">+.05 / +.03 / +.01</span>
                </div>
                <div className="ios-grouped-row justify-between gap-3">
                  <span className="text-base text-white font-medium">Perder 3 / 2 / 1 juegos iniciales</span>
                  <span className="font-mono text-base font-bold text-[#FF453A] flex-shrink-0">-.05 / -.03 / -.01</span>
                </div>
                <div className="ios-grouped-row justify-between gap-3">
                  <span className="text-base text-white font-medium">Ganar 6-1 o 7-0 (paliza)</span>
                  <span className="font-mono text-base font-bold text-[#30D158] flex-shrink-0">+0.05</span>
                </div>
                <div className="ios-grouped-row justify-between gap-3">
                  <span className="text-base text-white font-medium">Perder 1-6 o 0-7</span>
                  <span className="font-mono text-base font-bold text-[#FF453A] flex-shrink-0">-0.05</span>
                </div>
                <div className="ios-grouped-row justify-between gap-3">
                  <span className="text-base text-white font-medium">Ganar con -2 pts de handicap</span>
                  <span className="font-mono text-base font-bold text-[#30D158] flex-shrink-0">+0.002</span>
                </div>
                <div className="ios-grouped-row justify-between gap-3">
                  <span className="text-base text-white font-medium">Perder con +2 pts de handicap</span>
                  <span className="font-mono text-base font-bold text-[#FF453A] flex-shrink-0">-0.001</span>
                </div>
                <div className="ios-grouped-row justify-between gap-3">
                  <span className="text-base text-white font-medium">Orden al confirmar asistencia</span>
                  <span className="font-mono text-base font-bold text-[#FFD60A] flex-shrink-0">+.0016 → +.0001</span>
                </div>
              </div>

              <p className="text-sm text-[#AEAEB2]">
                El 1° en confirmar asistencia en la convocatoria recibe <strong className="text-white">+0.0016</strong>, el 2° <strong className="text-white">+0.0015</strong>, y así hasta el 16° (<strong className="text-white">+0.0001</strong>).
              </p>
            </>
          )}

          {/* ========================================================== */}
          {/* STEP 5: LISTA DE ESPERA Y PENALIZACIONES                   */}
          {/* ========================================================== */}
          {step === 4 && (
            <>
              <div className="p-4 rounded-2xl bg-[#1C1C1E] border border-white/10 space-y-2">
                <div className="text-base font-bold text-[#FFD60A]">📋 Cupo y Lista de Espera</div>
                <p className="text-base text-[#EBEBF5]">
                  El cupo estándar es de <strong>16 jugadores (4 pistas)</strong>.
                </p>
                <p className="text-base text-[#EBEBF5]">
                  Si te registras del <strong>#17 en adelante</strong>, quedas en <strong>Lista de Espera</strong>: entras automáticamente si alguien cancela, o si se juntan <strong>24 jugadores</strong> para abrir 6 pistas.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-[#FF453A]/15 border border-[#FF453A]/40 space-y-3">
                <div className="text-base font-bold text-[#FF453A]">⚠️ Multas por Cancelar</div>
                <p className="text-sm text-[#EBEBF5]">
                  Para respetar el tiempo y las pistas de todos, cancelar a destiempo descuenta puntos de tu total del torneo:
                </p>
                <div className="space-y-2">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-black/50">
                    <span className="text-base font-medium text-white">Un día antes</span>
                    <span className="font-mono text-lg font-black text-[#FFD60A]">-2 pts</span>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-black/50">
                    <span className="text-base font-medium text-white">El mismo día</span>
                    <span className="font-mono text-lg font-black text-[#FF9F0A]">-5 pts</span>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-black/50">
                    <span className="text-base font-medium text-white">≤ 2 horas antes o no ir</span>
                    <span className="font-mono text-lg font-black text-[#FF453A]">-10 pts</span>
                  </div>
                </div>
                <p className="text-sm text-[#AEAEB2]">
                  Salir de la Lista de Espera no tiene ninguna penalización.
                </p>
              </div>
            </>
          )}
        </div>

        {/* Bottom Stepper Navigation */}
        <div className="px-5 py-4 border-t border-white/10 bg-[#141416] flex items-center justify-between gap-3 flex-shrink-0">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              className="min-h-[50px] px-4 rounded-2xl bg-[#2C2C2E] text-white font-bold text-base flex items-center gap-1 ios-touch"
            >
              <ChevronLeft className="w-5 h-5" />
              <span>Anterior</span>
            </button>
          ) : (
            <div />
          )}

          {!isLast ? (
            <button
              type="button"
              onClick={() => setStep(step + 1)}
              className="min-h-[50px] px-6 rounded-2xl bg-[#30D158] text-black font-black text-base flex items-center gap-1.5 ios-touch shadow-lg shadow-[#30D158]/20"
            >
              <span>Siguiente</span>
              <ChevronRight className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[50px] px-6 rounded-2xl bg-[#30D158] text-black font-black text-base flex items-center gap-1.5 ios-touch shadow-lg shadow-[#30D158]/20"
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>¡Entendido!</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
