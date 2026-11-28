import React, { useState } from 'react'
import { ArrowRight, BedDouble, CheckCircle2, Clock, Play, ShieldCheck, Sparkles, Wrench } from 'lucide-react'

export interface HeroDemoHotel {
  id: number
  name: string
  price?: number | null
}

interface Hero3DGlassStageProps {
  demoDirectory: HeroDemoHotel[]
  selectedSampleId: string
  onSelectSampleId: (id: string) => void
  onNavigate: (path: string) => void
}

interface FunctionCard3D {
  id: string
  title: string
  badge: string
  badgeTone: 'emerald' | 'blue' | 'amber' | 'cyan'
  metricPrimary: string
  metricSecondary: string
  plainSummary: string
  portalRoute: string
  ctaLabel: string
  depthPx: number
  gridPos: string
}

const FUNCTIONS_3D: FunctionCard3D[] = [
  {
    id: 'parity',
    title: '6:00 AM OTA Parity',
    badge: 'IN PARITY',
    badgeTone: 'emerald',
    metricPrimary: 'Direct $238',
    metricSecondary: 'Agoda $218 leak caught',
    plainSummary:
      'Automatically scans Booking.com, Expedia, Agoda, Vio.com & Trip.com before 6:00 AM so you spot wholesale undercuts before morning check-ins.',
    portalRoute: '/portal/comp-set',
    ctaLabel: 'Open Live Parity Radar',
    depthPx: 46,
    gridPos: 'sm:-translate-y-1',
  },
  {
    id: 'suite',
    title: 'Suite-vs-Suite Match',
    badge: 'MATCHED',
    badgeTone: 'blue',
    metricPrimary: 'King Suite',
    metricSecondary: '+$35 fee & 14% tax aligned',
    plainSummary:
      'Lines up true apples-to-apples rooms — Suite-to-Suite and Double-to-Double — including Miami resort fees, parking, and 14% occupancy tax.',
    portalRoute: '/portal/room-match',
    ctaLabel: 'Compare Suites Live',
    depthPx: 34,
    gridPos: 'sm:translate-y-2',
  },
  {
    id: 'ooo',
    title: 'OOO/OOS Auto-Price',
    badge: 'AUTO-PRICED',
    badgeTone: 'amber',
    metricPrimary: '$238 → $254',
    metricSecondary: '2 OOO rooms held live',
    plainSummary:
      'Recalculates your true net sellable occupancy the instant maintenance or housekeeping takes rooms offline, protecting ADR on tight nights.',
    portalRoute: '/portal/room-ops',
    ctaLabel: 'Test OOO Auto-Pricer',
    depthPx: 40,
    gridPos: 'sm:-translate-y-1',
  },
  {
    id: 'audit',
    title: 'Night Audit Desk',
    badge: '11:30 PM & 3:30 AM',
    badgeTone: 'cyan',
    metricPrimary: '92% Occ',
    metricSecondary: '$265 street comp avg',
    plainSummary:
      'Equips overnight Front Desk & Night Audit staff with 11:30 PM pre-audit and 3:30 AM post-audit call scripts and shift rate logs.',
    portalRoute: '/portal/call-desk',
    ctaLabel: 'Open Night Audit Desk',
    depthPx: 28,
    gridPos: 'sm:translate-y-2',
  },
]

export const Hero3DGlassStage: React.FC<Hero3DGlassStageProps> = ({
  demoDirectory,
  selectedSampleId,
  onSelectSampleId,
  onNavigate,
}) => {
  const [activeId, setActiveId] = useState<string>('parity')
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 8, ry: -11 })

  const activeFn = FUNCTIONS_3D.find((f) => f.id === activeId) || FUNCTIONS_3D[0]

  const handlePointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const nx = (e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5
    const ny = (e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5
    setTilt({
      rx: Number((6 - ny * 11).toFixed(2)),
      ry: Number((-8 + nx * 14).toFixed(2)),
    })
  }

  const resetTilt = () => setTilt({ rx: 8, ry: -11 })

  const renderCardVisual = (id: string) => {
    if (id === 'parity') {
      return (
        <div className="space-y-2 pt-1">
          <div className="space-y-1">
            <div className="flex justify-between text-[10px] text-emerald-200 font-bold">
              <span>Direct Website BAR</span>
              <span className="tabular-nums">$238/nt</span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full w-[86%] rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 shadow-[0_0_12px_rgba(52,211,153,0.65)]" />
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[10px] text-blue-100/80 font-semibold">
              <span>Booking / Agoda Scan</span>
              <span className="text-amber-300 font-bold tabular-nums">6 Channels</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full w-[72%] rounded-full bg-white/75" />
            </div>
          </div>
        </div>
      )
    }
    if (id === 'suite') {
      return (
        <div className="space-y-1.5 pt-1">
          <div className="grid grid-cols-2 gap-1.5">
            <div className="h-2 rounded-full bg-blue-400 shadow-[0_0_10px_rgba(96,165,250,0.6)]" />
            <div className="h-2 rounded-full bg-blue-400/75" />
            <div className="h-2 rounded-full bg-blue-500" />
            <div className="h-2 rounded-full bg-blue-300/60" />
          </div>
          <div className="flex items-center justify-between text-[10.5px] text-blue-100 pt-1">
            <span className="inline-flex items-center gap-1 font-semibold">
              <BedDouble className="w-3 h-3 text-blue-300" />
              Suite == Suite
            </span>
            <span className="font-bold text-white tabular-nums">+14% Tax</span>
          </div>
        </div>
      )
    }
    if (id === 'ooo') {
      return (
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="space-y-1.5 flex-1">
            <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-amber-300 to-amber-500" />
            <div className="h-1.5 w-4/5 rounded-full bg-amber-300/60" />
            <div className="text-[10px] text-amber-200/90 inline-flex items-center gap-1 font-semibold">
              <Wrench className="w-2.5 h-2.5" /> 2 Rooms Offline
            </div>
          </div>
          <div className="space-y-1 text-right shrink-0">
            <div className="px-2 py-0.5 rounded-md bg-white/95 text-[#0B1B3B] text-[11px] font-black tabular-nums shadow">
              $254
            </div>
            <div className="px-2 py-0.5 rounded-md bg-white/20 text-amber-200 text-[10px] font-bold tabular-nums line-through">
              $238
            </div>
          </div>
        </div>
      )
    }
    return (
      <div className="space-y-1.5 pt-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-lg font-black text-white tabular-nums">92%</span>
          <span className="text-base font-black text-amber-300 tabular-nums">$265</span>
        </div>
        <svg viewBox="0 0 140 26" className="w-full h-5 overflow-visible" aria-hidden="true">
          <path
            d="M2 20 L26 14 L52 17 L78 8 L106 11 L138 4"
            fill="none"
            stroke="#60A5FA"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M2 23 L30 19 L58 21 L88 15 L114 17 L138 12"
            fill="none"
            stroke="#FCD34D"
            strokeWidth="1.8"
            strokeDasharray="3 3"
            strokeLinecap="round"
          />
        </svg>
      </div>
    )
  }

  const badgeClasses: Record<FunctionCard3D['badgeTone'], string> = {
    emerald: 'bg-emerald-400/20 text-emerald-200 border-emerald-300/45 shadow-[0_0_14px_rgba(16,185,129,0.28)]',
    blue: 'bg-blue-400/25 text-blue-100 border-blue-300/45 shadow-[0_0_14px_rgba(59,130,246,0.28)]',
    amber: 'bg-amber-400/20 text-amber-200 border-amber-300/45 shadow-[0_0_14px_rgba(245,158,11,0.28)]',
    cyan: 'bg-sky-400/20 text-sky-200 border-sky-300/45 shadow-[0_0_14px_rgba(56,189,248,0.25)]',
  }

  return (
    <section
      aria-label="Miami Boutique Hotel 6 AM Rate Intelligence Hero and 3D Functions Stage"
      className="relative rounded-[28px] overflow-hidden border border-blue-300/25 shadow-[0_28px_70px_rgba(3,10,28,0.55)] bg-[#071536]"
    >
      {/* Full-Bleed 6:00 AM South Beach Art Deco Dawn Hero Photograph + Seamless Deep-Navy Stage Blend */}
      <div className="absolute inset-0 pointer-events-none select-none">
        <img
          src="/assets/miami-dawn-artdeco-hero.jpg"
          alt="South Beach Miami Art Deco boutique hotel at 6:00 AM golden sunrise"
          className="w-full h-full object-cover object-left"
          loading="eager"
          decoding="async"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(96deg, rgba(6,18,46,0.46) 0%, rgba(7,22,56,0.38) 28%, rgba(7,21,54,0.78) 54%, rgba(6,17,44,0.95) 100%)',
          }}
        />
        <div className="absolute inset-0 hero-3d-iso-grid opacity-30" />
      </div>

      <div className="relative z-10 p-5 sm:p-8 lg:p-9 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
        {/* LEFT COLUMN: CRISP HEADLINE, SAMPLE SELECTOR & PROOF STRIP */}
        <div className="lg:col-span-6 space-y-4 text-white rounded-3xl p-4 sm:p-5 bg-[#061433]/55 backdrop-blur-md border border-white/15 shadow-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-amber-300/35 text-[11px] font-extrabold text-amber-200 tracking-wide">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            BUILT FOR MIAMI BOUTIQUE HOTELS (15–75 ROOMS) · BY HOTELIERS
          </div>

          <h1 className="text-2xl sm:text-4xl xl:text-[40px] font-black tracking-tight text-white leading-[1.1] drop-shadow-sm">
            See What Nearby Miami Hotels &amp; Booking Sites Charge — Every Morning at 6:00 AM.
          </h1>

          <p className="text-xs sm:text-sm text-blue-100/95 leading-relaxed max-w-2xl">
            Stop wasting 45 minutes every morning checking Booking.com, Expedia, Agoda, Vio.com, and nearby hotels by hand.
            Compare <b className="text-white">exact matching rooms</b>, catch hidden OTA undercuts before guests book elsewhere, and update rates automatically when rooms break.
          </p>

          {/* Interactive Property Launcher */}
          <div className="rounded-2xl p-3.5 bg-white/10 backdrop-blur-xl border border-white/20 space-y-2.5 shadow-lg">
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-blue-200 flex items-center justify-between gap-2">
              <span>Explore a Live Miami Hotel Workspace</span>
              <span className="text-amber-300 hidden sm:inline">Zero login needed for sample</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Select sample hotel benchmark"
                value={selectedSampleId}
                onChange={(e) => onSelectSampleId(e.target.value)}
                className="flex-1 min-w-[210px] px-3 py-2.5 text-xs font-bold rounded-xl border border-white/25 bg-[#0B1B3B]/90 text-white focus:outline-none focus:ring-2 focus:ring-blue-400"
              >
                {demoDirectory.map((h) => (
                  <option key={h.id} value={h.id} className="bg-[#0B1B3B] text-white">
                    {h.name} {h.price ? `($${Math.round(h.price)}/nt)` : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onNavigate(`/portal?demo_hotel=${selectedSampleId}`)}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-400 hover:to-blue-500 text-white text-xs font-extrabold shadow-[0_10px_25px_rgba(37,99,235,0.5)] transition inline-flex items-center gap-1.5"
              >
                See Your Hotel&apos;s Live Rates
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <a
                href="#blogs-video"
                className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-xs font-bold text-white transition inline-flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 text-amber-300" />
                10-Sec Video
              </a>
            </div>
          </div>

          {/* 4 Reconciled Frosted KPI Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-0.5">
            <div className="rounded-2xl p-3 bg-white/10 backdrop-blur-md border border-white/15">
              <div className="text-[10px] font-extrabold text-blue-200 uppercase">Staff Time Saved</div>
              <div className="text-lg font-black text-emerald-300 tabular-nums">45 hrs/mo</div>
              <div className="text-[10.5px] text-blue-100/85">$1,125/mo payroll freed</div>
            </div>
            <div className="rounded-2xl p-3 bg-white/10 backdrop-blur-md border border-white/15">
              <div className="text-[10px] font-extrabold text-blue-200 uppercase">OTA Leak Radar</div>
              <div className="text-lg font-black text-rose-300 tabular-nums">18%–44%</div>
              <div className="text-[10.5px] text-blue-100/85">Vio &amp; Agoda spotted</div>
            </div>
            <div className="rounded-2xl p-3 bg-white/10 backdrop-blur-md border border-white/15">
              <div className="text-[10px] font-extrabold text-blue-200 uppercase">Benchmark Lift</div>
              <div className="text-lg font-black text-amber-300 tabular-nums">+$54,300/yr</div>
              <div className="text-[10.5px] text-blue-100/85">+$4,525/mo net impact</div>
            </div>
            <div className="rounded-2xl p-3 bg-gradient-to-br from-blue-600/85 to-indigo-700/85 backdrop-blur-md border border-blue-300/35">
              <div className="text-[10px] font-bold text-blue-100 uppercase">Month-to-Month</div>
              <div className="text-lg font-black text-white tabular-nums">$0 → $99</div>
              <div className="text-[10.5px] text-blue-100">vs $350–$500+ RMS</div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: INTERACTIVE 3D FLOATING GLASS DECK OF CORE HOTEL FUNCTIONS */}
        <div className="lg:col-span-6 flex flex-col gap-3.5">
          <div className="flex items-center justify-between px-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-blue-200">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              Interactive 3D Core Functions · Click Any Module
            </span>
            <span className="text-[10.5px] text-blue-200/80 hidden sm:inline">Move cursor to tilt 3D deck</span>
          </div>

          <div
            onMouseMove={handlePointerMove}
            onMouseLeave={resetTilt}
            className="hero-3d-perspective relative py-3 px-1 sm:px-3"
          >
            {/* Ambient 3D Stage Glow */}
            <div className="pointer-events-none absolute -inset-2 rounded-3xl bg-gradient-to-tr from-blue-500/20 via-emerald-400/10 to-amber-400/15 blur-2xl" />

            <div
              className="hero-3d-deck grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4"
              style={{
                transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              }}
            >
              {FUNCTIONS_3D.map((fn) => {
                const isSelected = fn.id === activeId
                const zLift = isSelected ? fn.depthPx + 18 : fn.depthPx
                return (
                  <button
                    key={fn.id}
                    type="button"
                    onMouseEnter={() => setActiveId(fn.id)}
                    onFocus={() => setActiveId(fn.id)}
                    onClick={() => setActiveId(fn.id)}
                    aria-pressed={isSelected}
                    style={{
                      transform: `translateZ(${zLift}px)`,
                    }}
                    className={`hero-3d-glass-card text-left rounded-2xl p-4 transition-all duration-300 ${fn.gridPos} ${
                      isSelected
                        ? 'ring-2 ring-amber-300/80 bg-white/[0.16] border-white/45 shadow-[0_26px_50px_rgba(2,8,24,0.68)]'
                        : 'bg-white/[0.10] border-white/25 hover:bg-white/[0.14] shadow-[0_18px_36px_rgba(2,8,24,0.5)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <h2 className="text-sm sm:text-[15px] font-black text-white leading-snug tracking-tight">
                        {fn.title}
                      </h2>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[9.5px] font-extrabold uppercase tracking-wider border ${
                          badgeClasses[fn.badgeTone]
                        }`}
                      >
                        {fn.badge}
                      </span>
                    </div>

                    {renderCardVisual(fn.id)}

                    <div className="mt-3 pt-2 border-t border-white/15 flex items-center justify-between text-[10.5px]">
                      <span className="font-bold text-blue-100">{fn.metricSecondary}</span>
                      <span className="font-extrabold text-amber-300">Inspect →</span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Active 3D Function Spotlight & Deep-Link Bar */}
          <div className="rounded-2xl p-3.5 bg-[#091A42]/90 backdrop-blur-xl border border-blue-300/30 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xl">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{activeFn.title}</span>
                <span className="text-blue-200/70 font-semibold">· {activeFn.metricPrimary}</span>
              </div>
              <p className="text-[11.5px] text-blue-100/90 leading-relaxed">{activeFn.plainSummary}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(`${activeFn.portalRoute}?demo_hotel=${selectedSampleId}`)}
              className="shrink-0 px-3.5 py-2 rounded-xl bg-white text-[#0B1B3B] hover:bg-blue-50 text-xs font-extrabold transition inline-flex items-center gap-1.5 shadow"
            >
              <Clock className="w-3.5 h-3.5 text-blue-600" />
              {activeFn.ctaLabel} →
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
