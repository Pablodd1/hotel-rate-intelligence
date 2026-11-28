import React, { useState } from 'react'
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  Globe,
  PhoneCall,
  Play,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wrench,
} from 'lucide-react'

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

interface CutawayHotspot {
  id: string
  shortLabel: string
  title: string
  badge: string
  plainSummary: string
  portalRoute: string
  ctaLabel: string
  pinPos: string
}

const CUTAWAY_HOTSPOTS: CutawayHotspot[] = [
  {
    id: 'parity',
    shortLabel: 'OTA & Competitor Pricing',
    title: 'Competitor & Local Website Pricing',
    badge: 'ALL AUTO · 6:00 AM',
    plainSummary:
      'Automatically checks nearby Miami hotel websites plus Booking.com, Expedia, Agoda, Vio.com & Trip.com so you always know the exact price to charge.',
    portalRoute: '/portal/comp-set',
    ctaLabel: 'See Competitor Rates Live',
    pinPos: 'top-[18%] right-[12%]',
  },
  {
    id: 'suite',
    shortLabel: 'Suite & Local Site Match',
    title: 'Exact Suite-to-Suite & Local Website Check',
    badge: 'AUTO EVALUATION',
    plainSummary:
      'Evaluates neighboring Miami hotel websites apples-to-apples (Suite-vs-Suite, Double-vs-Double) including resort fees and 14% tax.',
    portalRoute: '/portal/room-match',
    ctaLabel: 'Compare Suites Live',
    pinPos: 'top-[25%] left-[12%]',
  },
  {
    id: 'ooo',
    shortLabel: 'OOO Auto-Price',
    title: 'Auto-Price When Rooms Break (OOO / OOS)',
    badge: 'NO HUMAN NEEDED',
    plainSummary:
      'Automatically recalculates net sellable occupancy and recommends your new BAR the moment maintenance or housekeeping holds rooms offline.',
    portalRoute: '/portal/room-ops',
    ctaLabel: 'Test OOO Auto-Pricer',
    pinPos: 'bottom-[20%] left-[13%]',
  },
  {
    id: 'audit',
    shortLabel: 'Auto Night Audit Calls',
    title: 'Auto Calls to Night Auditors + Text & Email Alerts',
    badge: 'SMS · EMAIL · 11:30 PM',
    plainSummary:
      'Runs automated 11:30 PM & 3:30 AM Night Auditor call-arounds for live occupancy data and alerts you instantly by Text (SMS) and Email — you only review.',
    portalRoute: '/portal/call-desk',
    ctaLabel: 'Open Night Audit Desk',
    pinPos: 'bottom-[14%] right-[16%]',
  },
]

const CORE_HIGHLIGHTS = [
  {
    icon: Globe,
    title: 'Competitor & Local Hotel Websites',
    detail: 'Evaluates nearby Miami hotel websites + OTAs automatically so you know what price to charge.',
  },
  {
    icon: TrendingUp,
    title: 'All Auto — You Just Review',
    detail: 'No human rate-shopping needed. Review your 6:00 AM price recommendation in 2 minutes.',
  },
  {
    icon: PhoneCall,
    title: 'Auto Calls to Night Auditors',
    detail: 'Automated 11:30 PM & 3:30 AM Night Audit call-arounds collect live local occupancy & walk-in rates.',
  },
  {
    icon: BellRing,
    title: 'Instant Text (SMS) & Email Alerts',
    detail: 'Get alerted by text message, email, or WhatsApp the moment an OTA undercuts your direct site.',
  },
  {
    icon: Wrench,
    title: 'OOO/OOS & Suite-to-Suite Match',
    detail: 'Auto-adjusts prices when rooms break and matches exact suites + Miami resort fees & 14% tax.',
  },
  {
    icon: ShieldCheck,
    title: 'Save Money, Less Work',
    detail: 'Cuts 45 hrs/mo ($1,125/mo) of manual desk work. Start free at $0/mo — month-to-month.',
  },
]

export const Hero3DGlassStage: React.FC<Hero3DGlassStageProps> = ({
  demoDirectory,
  selectedSampleId,
  onSelectSampleId,
  onNavigate,
}) => {
  const [activeId, setActiveId] = useState<string>('parity')
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 3, ry: -5 })

  const activeSpot = CUTAWAY_HOTSPOTS.find((s) => s.id === activeId) || CUTAWAY_HOTSPOTS[0]

  const handlePointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const nx = (e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5
    const ny = (e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5
    setTilt({
      rx: Number((2 - ny * 7).toFixed(2)),
      ry: Number((-3 + nx * 9).toFixed(2)),
    })
  }

  const resetTilt = () => setTilt({ rx: 3, ry: -5 })

  return (
    <section
      aria-label="Hotel Rate Intel Automated Competitor Pricing and 3D Hotel Cutaway"
      className="relative rounded-[28px] overflow-hidden border border-blue-300/25 shadow-[0_28px_70px_rgba(3,10,28,0.55)] bg-gradient-to-br from-[#06122E] via-[#0B1F4D] to-[#0D2B6B]"
    >
      <div className="absolute inset-0 hero-3d-iso-grid opacity-25 pointer-events-none" />

      <div className="relative z-10 p-5 sm:p-7 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-center">
        {/* LEFT SIDE: HOTEL RATE INTEL BRAND + PLAIN-ENGLISH AUTOMATION PROMISE */}
        <div className="lg:col-span-6 space-y-4 text-white">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/45 text-[11px] font-black tracking-wider text-amber-200 uppercase">
              <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              HOTEL RATE INTEL · MIAMI
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-400/15 border border-emerald-300/35 text-[10.5px] font-extrabold text-emerald-200">
              ALL AUTO · NO HUMAN WORK EXCEPT REVIEW
            </span>
          </div>

          <h1 className="text-2xl sm:text-4xl xl:text-[38px] font-black tracking-tight text-white leading-[1.1]">
            Competitor &amp; Other Hotel Pricing — Automatically Know What Price to Charge.
          </h1>

          <p className="text-xs sm:text-sm text-blue-100/95 leading-relaxed">
            Built for independent Miami hotels: <b className="text-white">save money with less work</b>. Our system checks other local hotel websites and major booking sites, makes <b className="text-white">automatic calls to Night Auditors</b> for live occupancy data, and sends <b className="text-white">instant Text (SMS) &amp; Email alerts</b> — all automatic, no human needed except to review.
          </p>

          {/* 6 Clear, Scannable Automation Highlights */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {CORE_HIGHLIGHTS.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.title}
                  className="rounded-xl p-2.5 bg-white/[0.08] backdrop-blur-md border border-white/15 flex items-start gap-2.5"
                >
                  <div className="w-7 h-7 rounded-lg bg-blue-500/25 border border-blue-300/35 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-3.5 h-3.5 text-amber-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-extrabold text-white leading-snug">{item.title}</div>
                    <div className="text-[10.5px] text-blue-100/85 leading-snug mt-0.5">{item.detail}</div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Interactive Sample Hotel Launcher */}
          <div className="rounded-2xl p-3.5 bg-white/10 backdrop-blur-xl border border-white/20 space-y-2 shadow-lg">
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-blue-200 flex items-center justify-between gap-2">
              <span>Preview Live Competitor Pricing for a Miami Hotel</span>
              <span className="text-amber-300 hidden sm:inline">$0 Free Starter · No Contract</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Select sample hotel benchmark"
                value={selectedSampleId}
                onChange={(e) => onSelectSampleId(e.target.value)}
                className="flex-1 min-w-[205px] px-3 py-2 text-xs font-bold rounded-xl border border-white/25 bg-[#08173A] text-white focus:outline-none focus:ring-2 focus:ring-blue-400"
              >
                {demoDirectory.map((h) => (
                  <option key={h.id} value={h.id} className="bg-[#08173A] text-white">
                    {h.name} {h.price ? `($${Math.round(h.price)}/nt)` : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onNavigate(`/portal?demo_hotel=${selectedSampleId}`)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-400 hover:to-blue-500 text-white text-xs font-extrabold shadow-[0_10px_25px_rgba(37,99,235,0.5)] transition inline-flex items-center gap-1.5"
              >
                See Your Hotel&apos;s Live Rates
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <a
                href="#blogs-video"
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-xs font-bold text-white transition inline-flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 text-amber-300" />
                10-Sec Video
              </a>
            </div>
          </div>
        </div>

        {/* RIGHT SIDE: OPTION 2 — INTERACTIVE 3D ISOMETRIC BOUTIQUE HOTEL CUTAWAY */}
        <div className="lg:col-span-6 flex flex-col gap-3.5">
          <div className="flex items-center justify-between px-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-blue-200">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              Interactive 3D Hotel Automation Map · Tap Any Zone
            </span>
            <span className="text-[10.5px] text-amber-200/90 hidden sm:inline">SMS + Email Alerts Included</span>
          </div>

          <div
            onMouseMove={handlePointerMove}
            onMouseLeave={resetTilt}
            className="hero-3d-perspective relative"
          >
            <div className="pointer-events-none absolute -inset-2 rounded-3xl bg-gradient-to-tr from-blue-500/25 via-sky-400/15 to-amber-400/20 blur-2xl" />

            <div
              className="hero-3d-deck relative rounded-3xl overflow-hidden border border-white/25 shadow-[0_26px_60px_rgba(2,8,24,0.7)] bg-[#08173A]"
              style={{
                transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              }}
            >
              <img
                src="/assets/miami-hotel-3d-cutaway.jpg"
                alt="3D isometric cutaway of a Miami boutique hotel highlighting Suite Match, OOO Auto-Price, OTA Undercut Shield, and 11:30 PM Night Audit"
                className="w-full h-auto block select-none"
                loading="eager"
                decoding="async"
              />

              {/* Subtle Interactive Glowing Hotspot Targets over the 3D Hotel Zones */}
              {CUTAWAY_HOTSPOTS.map((spot) => {
                const isActive = spot.id === activeId
                return (
                  <button
                    key={spot.id}
                    type="button"
                    aria-label={spot.title}
                    aria-pressed={isActive}
                    onMouseEnter={() => setActiveId(spot.id)}
                    onFocus={() => setActiveId(spot.id)}
                    onClick={() => setActiveId(spot.id)}
                    className={`hidden sm:inline-flex items-center gap-1.5 absolute ${spot.pinPos} px-2.5 py-1 rounded-full text-[10px] font-extrabold backdrop-blur-md border transition-all duration-200 ${
                      isActive
                        ? 'bg-amber-400 text-[#0B1B3B] border-white shadow-[0_0_20px_rgba(251,191,36,0.85)] scale-105'
                        : 'bg-[#08173A]/80 text-white border-blue-300/50 hover:bg-blue-600/90'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isActive ? 'bg-[#0B1B3B]' : 'bg-amber-300 animate-pulse'
                      }`}
                    />
                    {spot.shortLabel}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Mobile & Desktop Quick Zone Selector Pills */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {CUTAWAY_HOTSPOTS.map((spot) => {
              const isActive = spot.id === activeId
              return (
                <button
                  key={spot.id}
                  type="button"
                  onClick={() => setActiveId(spot.id)}
                  className={`px-2.5 py-2 rounded-xl text-[10.5px] font-extrabold border transition text-center ${
                    isActive
                      ? 'bg-blue-600 text-white border-blue-300 shadow-lg'
                      : 'bg-white/[0.08] text-blue-100 border-white/15 hover:bg-white/[0.14]'
                  }`}
                >
                  {spot.shortLabel}
                </button>
              )
            })}
          </div>

          {/* Active Function Spotlight & Deep-Link Bar */}
          <div className="rounded-2xl p-3.5 bg-[#08173A]/90 backdrop-blur-xl border border-blue-300/35 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xl">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-amber-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{activeSpot.title}</span>
                <span className="px-2 py-0.5 rounded-full bg-blue-500/25 border border-blue-300/30 text-[9.5px] text-blue-100">
                  {activeSpot.badge}
                </span>
              </div>
              <p className="text-[11.5px] text-blue-100/90 leading-relaxed">{activeSpot.plainSummary}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(`${activeSpot.portalRoute}?demo_hotel=${selectedSampleId}`)}
              className="shrink-0 px-3.5 py-2 rounded-xl bg-white text-[#0B1B3B] hover:bg-blue-50 text-xs font-extrabold transition inline-flex items-center gap-1.5 shadow"
            >
              {activeSpot.ctaLabel} →
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
