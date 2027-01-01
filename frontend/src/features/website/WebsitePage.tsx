import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts'
import {
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  ExternalLink,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  Play,
  Search,
  ShieldCheck,
  TrendingUp,
  Zap,
} from 'lucide-react'
import {
  BLOGS_SEED,
  COMPARISON_MATRIX_SEED,
  HOTEL_JARGON_SOLUTIONS,
  PUBLIC_AUDIT_SEED,
  TIER_SEED,
} from '../../data/demoSeed'
import type { PublicAuditResponse, TierPlan } from '../../types/hospitality'
import { usePortalStore } from '../../store/usePortalStore'
import { VoiceConcierge } from '../../components/concierge/VoiceConcierge'
import { ModalDialog } from '../../components/ui/ModalDialog'
import { Hero3DGlassStage } from '../../components/website/Hero3DGlassStage'
import { PendulumHero } from '../../components/website/PendulumHero'
import { trackHriConversion } from '../../lib/analytics'

const registerSchema = z.object({
  hotel_name: z.string().min(2, 'Enter your hotel name'),
  area: z.string().min(2, 'Select corridor / city'),
  email: z.string().email('Enter a valid work email'),
  username: z.string().min(3, 'Username must be at least 3 characters'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  tier: z.enum(['free', 'core_99', 'pro_199', 'portfolio_399']),
})

type RegisterFormValues = z.infer<typeof registerSchema>

interface WebsitePageProps {
  initialSection?: string
}

export const WebsitePage: React.FC<WebsitePageProps> = ({ initialSection }) => {
  const navigate = useNavigate()
  const { pushToast, setAuthParams, hydratePortal } = usePortalStore()

  const [rooms, setRooms] = useState(48)
  const [adr, setAdr] = useState(225)
  const [selectedSampleId, setSelectedSampleId] = useState('23')
  const [auditUrl, setAuditUrl] = useState('')
  const [auditLoading, setAuditLoading] = useState(false)
  const [auditResult, setAuditResult] = useState<PublicAuditResponse>(PUBLIC_AUDIT_SEED)
  const [tiers, setTiers] = useState<TierPlan[]>(TIER_SEED)
  const [compMatrix, setCompMatrix] = useState(COMPARISON_MATRIX_SEED)
  const [demoDirectory, setDemoDirectory] = useState<Array<{ id: number; name: string; price?: number | null }>>([
    { id: 23, name: 'Avalon Hotel South Beach', price: 238 },
    { id: 4, name: 'Oceanside Hotel & Suites North Beach', price: 71 },
    { id: 1, name: 'Seaside All Suites North Beach', price: 82 },
    { id: 38, name: 'The Betsy Hotel South Beach', price: 478 },
  ])
  const [isLiveApi, setIsLiveApi] = useState(false)
  const [contactName, setContactName] = useState('')
  const [contactRole, setContactRole] = useState('General Manager / Owner')
  const [contactHotel, setContactHotel] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [contactChannel, setContactChannel] = useState<'sms' | 'email' | 'call' | 'whatsapp'>('sms')
  const [contactNote, setContactNote] = useState('')
  const [contactSending, setContactSending] = useState(false)
  const [contactConfirmation, setContactConfirmation] = useState('')
  const [activeBlogIndex, setActiveBlogIndex] = useState<number | null>(null)
  const [schedSlot, setSchedSlot] = useState('Tomorrow · 9:30 AM EST')
  const [schedHotel, setSchedHotel] = useState('')
  const [schedContact, setSchedContact] = useState('')
  const [schedSending, setSchedSending] = useState(false)
  const [schedConfirmed, setSchedConfirmed] = useState('')
  const [trialHotel, setTrialHotel] = useState('')
  const [trialContact, setTrialContact] = useState('')
  const [trialWebsite, setTrialWebsite] = useState('')
  const [trialSending, setTrialSending] = useState(false)
  const [trialConfirmed, setTrialConfirmed] = useState('')
  const [videoTab, setVideoTab] = useState<'en_reel' | 'es_reel' | 'walkthrough'>('en_reel')

  useEffect(() => {
    if (!initialSection) return
    const timer = setTimeout(() => {
      document.getElementById(initialSection)?.scrollIntoView({ behavior: 'smooth' })
    }, 80)
    return () => clearTimeout(timer)
  }, [initialSection])

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!schedContact.trim()) {
      pushToast({ tone: 'warning', title: 'Add Phone or Email', detail: 'Enter your phone number or email to lock in a 15-minute walkthrough.' })
      return
    }
    setSchedSending(true)
    setSchedConfirmed('')
    try {
      const res = await fetch('/api/public/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: schedHotel.trim() || 'Miami Hotel Demo Request',
          hotel_name: schedHotel.trim() || 'Miami Independent Hotel',
          phone: schedContact.trim(),
          email: schedContact.includes('@') ? schedContact.trim() : '',
          preferred_channel: 'call',
          notes: `Scheduled 15-min walkthrough slot: ${schedSlot}`,
          hotel_id: Number(selectedSampleId || 23),
        }),
      })
      const d = await res.json()
      if (res.ok && d?.ok !== false) {
        trackHriConversion('Schedule', {
          content_name: '15-Min HRI Walkthrough',
          slot: schedSlot,
        })
      }
      setSchedConfirmed(d?.message || `Confirmed for ${schedSlot}. Jasmel will reach out at ${schedContact}.`)
      setSchedHotel('')
      setSchedContact('')
    } catch {
      setSchedConfirmed(`Demo request queued for ${schedSlot}. Direct Miami desk: +1 (786) 970-8366.`)
    } finally {
      setSchedSending(false)
    }
  }

  const handleQuickTrialSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const hInput = trialHotel.trim()
    const val = trialContact.trim()
    if (!hInput || hInput.length < 3) {
      pushToast({
        tone: 'warning',
        title: 'Enter Your Hotel Name',
        detail: 'Add your property name so we prepare the right 6 AM comp-set sheet.',
      })
      return
    }
    if (!val || (!val.includes('@') && val.replace(/\D/g, '').length < 7)) {
      pushToast({
        tone: 'warning',
        title: 'Enter Email or WhatsApp',
        detail: 'Add your work email or WhatsApp/phone so we can deliver tomorrow’s 6 AM rate sheet.',
      })
      return
    }
    const isEmail = val.includes('@')
    const hName = hInput
    const hId = Number(auditResult?.hotel_id || selectedSampleId || 23)
    setTrialSending(true)
    setTrialConfirmed('')
    try {
      const res = await fetch('/api/public/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: '7-Day Free Trial Lead',
          hotel_name: hName,
          email: isEmail ? val : '',
          phone: isEmail ? '' : val,
          website_url: trialWebsite,
          preferred_channel: isEmail ? 'email' : 'whatsapp',
          explicit_opt_in: true,
          notes: `Explicit Opt-In 7-Day Free 6 AM Sheet Trial from / (${auditResult?.decision_assistant?.verdict || 'OTA Parity Check'})`,
          hotel_id: hId,
        }),
      })
      const d = await res.json()
      if (res.ok && d?.ok) {
        trackHriConversion('StartTrial', {
          content_name: '7-Day Free 6 AM Brief',
          hotel_id: hId,
          channel: isEmail ? 'email' : 'whatsapp',
        })
      }
      const msg = d?.message || `Active! Tomorrow's 6:00 AM rate sheet for ${hName} will be sent to ${val}.`
      setTrialConfirmed(msg)
      setTrialHotel('')
      setTrialContact('')
      setTrialWebsite('')
      pushToast({ tone: 'success', title: '7-Day Free Trial Activated', detail: msg })
    } catch {
      const fallbackMsg = `Trial queued for ${val} (${hName}). Direct Miami desk: +1 (786) 970-8366.`
      setTrialConfirmed(fallbackMsg)
      pushToast({ tone: 'success', title: 'Trial Queued', detail: fallbackMsg })
    } finally {
      setTrialSending(false)
    }
  }

  const renderQuickTrialBar = (darkSurface = false) => (
    <form
      onSubmit={handleQuickTrialSubmit}
      className={
        darkSurface
          ? 'mt-2.5 pt-2.5 border-t border-white/20 space-y-1.5'
          : 'rounded-2xl border border-blue-200 bg-gradient-to-r from-[#EFF6FF] via-white to-[#F0FDF4] p-3.5 sm:p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3'
      }
    >
      {!darkSurface && (
        <div className="space-y-0.5">
          <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-blue-700">
            Zero Password · 1-Step 7-Day Free Trial
          </div>
          <div className="text-xs sm:text-sm font-black text-[#0B1B3B]">
            Get tomorrow’s 6:00 AM Rate Parity &amp; Comp-Set Sheet free for 7 mornings
          </div>
        </div>
      )}
      <div className={darkSurface ? 'flex flex-col sm:flex-row gap-1.5 relative' : 'flex flex-col sm:flex-row gap-2 flex-1 max-w-2xl relative'}>
        <input
          type="text"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          value={trialWebsite}
          onChange={(e) => setTrialWebsite(e.target.value)}
          className="absolute -left-[9999px] w-px h-px opacity-0 pointer-events-none"
          name="website_url"
        />
        <input
          type="text"
          value={trialHotel}
          onChange={(e) => setTrialHotel(e.target.value)}
          placeholder="Your hotel name"
          aria-label="Hotel name for 7-day free trial"
          required
          className={
            darkSurface
              ? 'sm:w-[170px] px-3 py-1.5 rounded-lg bg-white/95 text-[#0B1B3B] placeholder:text-slate-500 text-xs font-semibold outline-none'
              : 'sm:w-[190px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white/90 text-[#0B1B3B] text-xs font-semibold outline-none focus:border-blue-600'
          }
        />
        <input
          type="text"
          value={trialContact}
          onChange={(e) => setTrialContact(e.target.value)}
          placeholder="Work email or WhatsApp (e.g. gm@hotel.com)"
          aria-label="Work email or WhatsApp for 7-day free trial"
          required
          className={
            darkSurface
              ? 'flex-1 min-w-[180px] px-3 py-1.5 rounded-lg bg-white/95 text-[#0B1B3B] placeholder:text-slate-500 text-xs font-semibold outline-none'
              : 'flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white/90 text-[#0B1B3B] text-xs font-semibold outline-none focus:border-blue-600'
          }
        />
        <button
          type="submit"
          disabled={trialSending}
          className={
            darkSurface
              ? 'px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#0B1B3B] text-[11px] font-black whitespace-nowrap disabled:opacity-60 transition'
              : 'px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black whitespace-nowrap shadow-sm disabled:opacity-60 transition'
          }
        >
          {trialSending ? 'Activating...' : 'Send Me Tomorrow’s 6 AM Sheet Free →'}
        </button>
      </div>
      <div className={darkSurface ? 'text-[10px] text-slate-300/90 leading-snug' : 'text-[10.5px] text-slate-500 w-full leading-snug'}>
        Explicit opt-in: By submitting, you consent to receive your requested 6 AM parity snapshot from HotelRateIntel (401 69th St, Miami Beach, FL 33141) via email or WhatsApp. Reply STOP or unsubscribe anytime.
      </div>
      {trialConfirmed && (
        <div className={darkSurface ? 'text-[11px] font-bold text-emerald-200' : 'text-xs font-bold text-emerald-700 w-full md:w-auto'}>
          {trialConfirmed}
        </div>
      )}
    </form>
  )

  const openCoordinatedContact = (channel: 'sms' | 'email' | 'call' | 'whatsapp') => {
    setContactChannel(channel)
    document.getElementById('contact-desk')?.scrollIntoView({ behavior: 'smooth' })
  }

  const handleDirectContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!contactPhone.trim() && !contactEmail.trim()) {
      pushToast({ tone: 'warning', title: 'Add Phone or Email', detail: 'Enter a phone number or work email so our Miami desk can reach you.' })
      return
    }
    setContactSending(true)
    setContactConfirmation('')
    try {
      const res = await fetch('/api/public/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `${contactName || 'Miami Hotel Leader'} (${contactRole})`,
          hotel_name: contactHotel || 'Miami Boutique Property',
          phone: contactPhone || contactEmail,
          email: contactEmail,
          role: contactRole,
          preferred_channel: contactChannel,
          notes: contactNote,
          hotel_id: Number(selectedSampleId || 23),
        }),
      })
      const d = await res.json()
      if (res.ok && d?.ok) {
        trackHriConversion('Lead', {
          content_name: 'HRI Direct Desk Inquiry',
          channel: contactChannel,
        })
      }
      const msg = d.ok ? d.message : d.error || 'Request received by our Miami team.'
      setContactConfirmation(msg)
      pushToast({ tone: 'success', title: 'Message Sent to Miami Desk', detail: 'Jasmel received your inquiry via instant alert.' })
      setContactName('')
      setContactHotel('')
      setContactPhone('')
      setContactEmail('')
      setContactNote('')
    } catch {
      setContactConfirmation('Received! You can also call or WhatsApp our Miami desk directly at +1 (786) 970-8366.')
    } finally {
      setContactSending(false)
    }
  }

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      hotel_name: '',
      area: 'South Beach',
      email: '',
      username: '',
      password: '',
      tier: 'free',
    },
  })

  useEffect(() => {
    let active = true
    fetch('/api/public/landing')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d?.ok) return
        setIsLiveApi(true)
        if (Array.isArray(d.tiers) && d.tiers.length) setTiers(d.tiers)
        if (Array.isArray(d.comparison_matrix) && d.comparison_matrix.length) setCompMatrix(d.comparison_matrix)
        if (Array.isArray(d.hotels_directory) && d.hotels_directory.length) {
          setDemoDirectory(d.hotels_directory)
          setSelectedSampleId(String(d.hotels_directory[0].id))
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const roiStats = useMemo(() => {
    const soldMo = Math.round(rooms * 30 * 0.72)
    const revMo = Math.round(soldMo * Math.max(8, adr * 0.04) * 0.4 + soldMo * 0.1 * adr * 0.18)
    const laborSaved = 1125
    const netMo = revMo + laborSaved - 99
    const mult = Math.max(1, Math.round(netMo / 99))
    return { revMo, laborSaved, netMo, mult }
  }, [rooms, adr])

  const costComparisonChart = [
    { name: 'Manual Checks (45h)', cost: 1125, fill: '#E11D48' },
    { name: 'RoomPriceGenie / Pricepoint (45 rms)', cost: 450, fill: '#475569' },
    { name: 'Lighthouse / RateGain', cost: 400, fill: '#64748B' },
    { name: 'HRI Core (Flat)', cost: 99, fill: '#2563EB' },
    { name: 'HRI Free Starter', cost: 0, fill: '#059669' },
  ]

  const runLiveAudit = async (explicitHotelId?: number) => {
    setAuditLoading(true)
    const hidNum = explicitHotelId || Number(selectedSampleId || 23)
    try {
      const res = await fetch('/api/audit/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          website_url: auditUrl.trim() || undefined,
          hotel_id: auditUrl.trim() ? undefined : hidNum,
          force_scrape: Boolean(auditUrl.trim()),
        }),
      })
      if (res.ok) {
        const d = (await res.json()) as PublicAuditResponse
        if (d?.ok) {
          trackHriConversion('ViewContent', {
            content_name: d.form_autofill.hotel_name || 'Live Hotel Audit',
            hotel_id: d.hotel_id,
          })
          setAuditResult(d)
          setIsLiveApi(true)
          setValue('hotel_name', d.form_autofill.hotel_name || '')
          setValue('area', d.form_autofill.area || 'Miami Beach')
          pushToast({
            tone: 'success',
            title: `Audited ${d.form_autofill.hotel_name}`,
            detail: d.decision_assistant.verdict,
          })
          setAuditLoading(false)
          return
        }
      }
    } catch {
      // Fallback to illustrative snapshot audit
    }
    pushToast({
      tone: 'info',
      title: 'Sample Benchmark Audit Ready',
      detail: 'Showing verified illustrative hospitality audit dataset.',
    })
    setAuditLoading(false)
  }

  const onSubmitRegister = async (values: RegisterFormValues) => {
    try {
      const res = await fetch('/api/accounts/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      })
      const d = await res.json()
      if (d?.ok && d.token) {
        setAuthParams(d.token, null)
        if (d.checkout_url) {
          trackHriConversion('InitiateCheckout', {
            content_name: values.tier,
            currency: 'USD',
          })
          window.location.href = d.checkout_url
          return
        }
        trackHriConversion('Lead', {
          content_name: `Workspace Registration (${values.tier})`,
        })
        await hydratePortal(null, null)
        pushToast({
          tone: 'success',
          title: 'Hotel Portal Activated',
          detail: `${values.hotel_name} isolated workspace is live.`,
        })
        navigate(`/portal?token=${encodeURIComponent(d.token)}`)
        return
      }
      pushToast({ tone: 'error', title: 'Registration Error', detail: d?.error || 'Could not create account.' })
    } catch {
      setAuthParams('', selectedSampleId)
      pushToast({
        tone: 'info',
        title: 'Demo Account Provisioned Locally',
        detail: `${values.hotel_name} (${values.tier}) opening in Client WebApp.`,
      })
      navigate(`/portal?demo_hotel=${selectedSampleId}`)
    }
  }

  const otaChartData = (auditResult.rate_intel.channels || []).map((c) => ({
    name: c.name.replace('.com', ''),
    rate: Number(c.rate || 0),
    isDirect: c.code === 'DIRECT' || /direct/i.test(c.name),
  }))

  const compChartData = [
    ...(auditResult.rate_intel.direct_bar || auditResult.rate_intel.direct_price
      ? [
          {
            name: 'Your BAR',
            price: Number(auditResult.rate_intel.direct_bar || auditResult.rate_intel.direct_price),
            isPrimary: true,
          },
        ]
      : []),
    ...(auditResult.rate_intel.neighbors || []).slice(0, 5).map((n) => ({
      name: n.name.split(' ').slice(0, 2).join(' '),
      price: Number(n.price || 0),
      isPrimary: false,
    })),
  ]

  return (
    <div className="min-h-screen ember-gradient-bg py-3 px-2.5 sm:px-5 pb-24">
      <div className="max-w-[1340px] mx-auto space-y-5">
        {/* Top Ember Glass Navbar */}
        <header className="sticky top-3 z-40 rounded-2xl ember-sidebar-glass px-4 py-2.5 text-white flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center border border-blue-300/30">
              <img
                src="/assets/logo.png"
                alt="HotelRateIntel"
                className="w-5 h-5 rounded object-cover"
                onError={(e) => {
                  ;(e.currentTarget as HTMLImageElement).style.display = 'none'
                }}
              />
            </div>
            <span className="text-sm font-extrabold tracking-tight">HotelRateIntel</span>
            <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-blue-500/25 border border-blue-300/30 text-[10px] font-bold text-blue-100">
              MIAMI HOTELIERS · SINCE 2006
            </span>
          </div>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1 text-xs font-semibold text-blue-100">
            <a href="#industry-roi" className="px-2.5 py-1.5 rounded-lg hover:bg-white/10">Product</a>
            <button type="button" onClick={() => navigate('/pricing')} className="px-2.5 py-1.5 rounded-lg hover:bg-white/10">Pricing</button>
            <button type="button" onClick={() => navigate('/demo')} className="px-2.5 py-1.5 rounded-lg hover:bg-white/10">Live Demo</button>
            <button type="button" onClick={() => navigate('/blog')} className="px-2.5 py-1.5 rounded-lg hover:bg-white/10">Blogs</button>
            <button type="button" onClick={() => navigate('/contact')} className="px-2.5 py-1.5 rounded-lg hover:bg-white/10">Contact</button>
          </nav>

          <div className="flex items-center gap-1.5 flex-wrap">
            <a
              href="tel:+17869708366"
              className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold text-blue-100"
            >
              <Phone className="w-3 h-3 text-emerald-300" />
              (786) 970-8366
            </a>
            <button
              type="button"
              onClick={() => navigate('/portal')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition"
            >
              <Lock className="w-3 h-3 text-blue-200" />
              Client Login
            </button>
            <button
              type="button"
              onClick={() => navigate(`/portal?demo_hotel=${selectedSampleId}`)}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-blue-500 to-blue-600 text-white text-xs font-bold shadow-lg hover:brightness-110 transition"
            >
              See Rates Free →
            </button>
          </div>
        </header>

        {/* UPPER HERO: 3D PENDULUM WIPER HERO */}
        <PendulumHero
          className="rounded-[28px] border border-blue-300/25 shadow-[0_28px_70px_rgba(3,10,28,0.55)]"
          questions={[
            { text: 'OTAs undercutting you?', link: '/portal/comp-set?demo_hotel=23' },
            { text: 'Guessing room rates?', link: '/portal/auto-pricing?demo_hotel=23' },
            { text: 'Suites mismatched?', link: '/portal/room-match?demo_hotel=23' },
            { text: 'Missing night calls?', link: '/portal/call-desk?demo_hotel=23' },
            { text: 'Overpaying for RMS?', link: '/pricing' },
          ]}
          answer="Fixed by 6 AM."
          answerLink="/portal?demo_hotel=23"
          colors={{
            bg: '#0B1B3B',
            bg2: '#2563EB',
            paper: '#F7FAFF',
            ink: '#93C5FD',
            tile: '#07122B',
          }}
          cordColor="#60A5FA"
          wipe={true}
          speed={1}
          tileScale={1}
          letters="HRI"
          logo=""
          uppercase={true}
        >
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#07122B]/80 backdrop-blur-md border border-blue-300/35 text-[11px] font-extrabold text-blue-100 tracking-wide">
              6:00 AM Miami Rate Intel · Direct BAR Protection
            </span>
            <button
              type="button"
              onClick={() => navigate(`/portal?demo_hotel=${selectedSampleId}`)}
              className="px-4 py-1.5 rounded-full bg-white text-[#0B1B3B] hover:bg-blue-50 text-xs font-extrabold shadow-lg transition"
            >
              See Rates Free →
            </button>
          </div>
        </PendulumHero>

        {/* SEGMENT 1: 6:00 AM MIAMI ART DECO HERO + INTERACTIVE 3D FLOATING GLASS FUNCTIONS DECK */}
        <Hero3DGlassStage
          demoDirectory={demoDirectory}
          selectedSampleId={selectedSampleId}
          onSelectSampleId={setSelectedSampleId}
          onNavigate={navigate}
        />

        {/* SPEC 1: ZERO-FRICTION 1-FIELD 7-DAY FREE TRIAL CAPTURE */}
        <section id="free-trial" aria-label="7-Day Free 6 AM Sheet Trial">
          {renderQuickTrialBar(false)}
        </section>

        {/* SEGMENT 1B: INTERACTIVE HOTELIER ROI CALCULATOR, COST BENCHMARK & LIVE PORTAL PREVIEW */}
        <section className="rounded-[26px] ember-canvas-panel p-5 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-5 ember-card p-5 bg-gradient-to-br from-white to-blue-50/40 flex flex-col justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-extrabold uppercase">
                  <DollarSign className="w-3 h-3" />
                  Interactive Hotelier ROI Calculator
                </span>
                <h2 className="text-base font-extrabold text-[#0B1B3B] mt-1.5">Estimate Monthly Profit + Payroll Savings</h2>

                <div className="grid grid-cols-2 gap-3 mt-2.5">
                  <div>
                    <label htmlFor="roiRooms" className="block text-[10.5px] font-extrabold text-[#475B80] uppercase mb-1">
                      Sellable Rooms
                    </label>
                    <input
                      id="roiRooms"
                      type="number"
                      min={5}
                      max={300}
                      value={rooms}
                      onChange={(e) => setRooms(Math.max(5, Number(e.target.value || 45)))}
                      className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-[#DCE7F8] bg-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="roiAdr" className="block text-[10.5px] font-extrabold text-[#475B80] uppercase mb-1">
                      Avg Direct BAR ($)
                    </label>
                    <input
                      id="roiAdr"
                      type="number"
                      min={50}
                      max={2000}
                      value={adr}
                      onChange={(e) => setAdr(Math.max(50, Number(e.target.value || 220)))}
                      className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-[#DCE7F8] bg-white tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-[#F7FAFF] border border-[#DCE7F8] p-3.5 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#475B80]">Staff Payroll Saved (45 hrs × $25/hr)</span>
                  <b className="text-blue-700 tabular-nums">${roiStats.laborSaved.toLocaleString()}/mo</b>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#475B80]">New Profit (Direct Bookings + ADR Lift)</span>
                  <b className="text-emerald-700 tabular-nums">+${roiStats.revMo.toLocaleString()}/mo</b>
                </div>
                <div className="flex justify-between border-t border-[#DCE7F8] pt-2 text-sm font-black text-[#0B1B3B]">
                  <span>NET MONTHLY GAIN ON $99/MO</span>
                  <span className="text-blue-700 tabular-nums">+${roiStats.netMo.toLocaleString()}/mo ({roiStats.mult}x)</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 ember-card p-5 flex flex-col justify-between">
              <div className="text-[10.5px] font-extrabold uppercase text-[#475B80] mb-1">
                Monthly Software &amp; Labor Cost Comparison ($)
              </div>
              <div className="h-[168px] w-full">
                <ResponsiveContainer width="100%" height={160}>
                  <BarChart data={costComparisonChart} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EAF1FC" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: '#475B80' }} />
                    <YAxis type="category" dataKey="name" width={108} tick={{ fontSize: 10, fill: '#0B1B3B', fontWeight: 700 }} />
                    <Tooltip formatter={(v: number) => `$${v}/mo`} />
                    <Bar dataKey="cost" radius={[0, 6, 6, 0]}>
                      {costComparisonChart.map((entry, idx) => (
                        <Cell key={idx} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-3 relative rounded-2xl overflow-hidden border border-[#DCE7F8] bg-[#0B1B3B] p-3.5 flex flex-col justify-between text-white">
              <img
                src="/assets/hotel-bg-blur.jpg"
                alt="Miami boutique hotel beachfront facade"
                className="absolute inset-0 w-full h-full object-cover opacity-25"
              />
              <div className="relative space-y-1.5">
                <div className="text-[10px] font-extrabold text-amber-300 uppercase tracking-wider">
                  Live Client Console
                </div>
                <div className="text-xs font-extrabold leading-snug">
                  Inspect All 10 Connected Hotel Screens
                </div>
                <img
                  src="/assets/hri_10s_poster.png"
                  alt="HotelRateIntel client dashboard showing OTA rate ladder and comp-set monitor"
                  className="w-full h-[108px] object-cover object-top rounded-xl border border-white/20 shadow-md mt-1"
                />
              </div>
              <button
                type="button"
                onClick={() => navigate(`/portal?demo_hotel=${selectedSampleId}`)}
                className="relative mt-2 w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition"
              >
                Open Interactive Demo →
              </button>
            </div>
          </div>
        </section>

        {/* SECTION 2: PLAIN-ENGLISH OPERATIONS, GLOSSARY & COMPARISON */}
        <section id="industry-roi" className="rounded-[26px] ember-canvas-panel p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-700">
                Made for Reservations, Front Office, Night Audit &amp; Housekeeping
              </span>
              <h2 className="text-2xl font-black text-[#0B1B3B] tracking-tight mt-0.5">
                6 Everyday Hotel Problems We Solve Before 6:00 AM
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate(`/portal?demo_hotel=${selectedSampleId}`)}
              className="px-4 py-2 rounded-xl bg-[#0D255B] text-white text-xs font-bold hover:bg-blue-800 transition"
            >
              Inspect Live in Client WebApp →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {HOTEL_JARGON_SOLUTIONS.map((sol) => (
              <div key={sol.code} className="ember-card p-5 space-y-1.5">
                <div className="text-[10.5px] font-extrabold text-blue-700 uppercase tracking-wider">{sol.code}</div>
                <h3 className="text-sm font-extrabold text-[#0B1B3B]">{sol.title}</h3>
                <p className="text-xs text-[#475B80] leading-relaxed">{sol.detail}</p>
              </div>
            ))}
          </div>

          <div className="ember-subtle-card p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-[11px]">
            <div>
              <div className="font-extrabold text-[#0B1B3B]">BAR (Best Available Rate)</div>
              <div className="text-[#475B80]">Your public direct nightly rate before discounts.</div>
            </div>
            <div>
              <div className="font-extrabold text-[#0B1B3B]">Rate Parity</div>
              <div className="text-[#475B80]">Ensuring OTAs never sell cheaper than your direct site.</div>
            </div>
            <div>
              <div className="font-extrabold text-[#0B1B3B]">OOO / OOS</div>
              <div className="text-[#475B80]">Out-of-Order / Out-of-Service maintenance room holds.</div>
            </div>
            <div>
              <div className="font-extrabold text-[#0B1B3B]">DD-vs-DD Match</div>
              <div className="text-[#475B80]">Double-Double room matched fairly against Double-Double.</div>
            </div>
            <div>
              <div className="font-extrabold text-[#0B1B3B]">Bedbank Leak</div>
              <div className="text-[#475B80]">Wholesale inventory resold publicly on Agoda or Vio.</div>
            </div>
            <div>
              <div className="font-extrabold text-[#0B1B3B]">6:00 AM Brief</div>
              <div className="text-[#475B80]">Scheduled daily rate &amp; occupancy report sent before shift start.</div>
            </div>
          </div>

          <div className="ember-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-blue-700">
                  Zero PMS IT Setup Day 1 · Compatible With Every Miami Stack
                </span>
                <h3 className="text-base font-extrabold text-[#0B1B3B] mt-0.5">
                  Works Alongside Your Booking Engine — Replaces $300–$900/mo Rate &amp; Parity Tools
                </h3>
              </div>
              <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-extrabold border border-emerald-200">
                Flat $0 Free · $99/mo Core · No Per-Room Tax
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-[#F5F9FF] border border-[#DCE7F8] space-y-1">
                <div className="font-extrabold text-[#0B1B3B]">Keep Your Existing PMS &amp; CRS</div>
                <p className="text-[#475B80] leading-relaxed">
                  Runs cleanly alongside <strong>SynXis / Sabre</strong>, <strong>TravelClick / iHotelier</strong>, <strong>Cloudbeds</strong>, <strong>Mews</strong>, <strong>SiteMinder</strong>, and <strong>Opera PMS</strong> with zero IT integration required on Day 1.
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#F5F9FF] border border-[#DCE7F8] space-y-1">
                <div className="font-extrabold text-[#0B1B3B]">Beat Per-Room &amp; Quote-Based Pricing</div>
                <p className="text-[#475B80] leading-relaxed">
                  <strong>Lighthouse / RateGain</strong> quote ~$300–$500+/mo and <strong>RoomPriceGenie / Pricepoint</strong> charge $6–$20/room/mo ($270–$900/mo on 45 rooms). HotelRateIntel is flat <strong>$99/mo</strong> month-to-month.
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#F5F9FF] border border-[#DCE7F8] space-y-1">
                <div className="font-extrabold text-[#0B1B3B]">Built-In Features Legacy Tools Skip</div>
                <p className="text-[#475B80] leading-relaxed">
                  Includes <strong>Suite-vs-Suite + 14% Miami Tax OTD</strong>, <strong>5-sec OOO/HK Hold recalc</strong>, <strong>Triptease-style OTA leak proof</strong>, and an <strong>11:30 PM Overnight Clerk Courtesy Call Desk</strong>.
                </p>
              </div>
            </div>
          </div>

          <div className="ember-card p-5 overflow-x-auto">
            <h3 className="text-base font-extrabold text-[#0B1B3B] mb-3">
              Head-to-Head Industry Comparison (Boutique Hotels 15–75 Rooms)
            </h3>
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#F5F9FF] border-b border-[#DCE7F8]">
                <tr>
                  <th className="p-2.5 text-[10.5px] font-extrabold uppercase text-[#475B80]">Hospitality Requirement</th>
                  <th className="p-2.5 text-[10.5px] font-extrabold uppercase text-blue-700 bg-blue-50/60">Free Starter ($0)</th>
                  <th className="p-2.5 text-[10.5px] font-extrabold uppercase text-blue-900 bg-blue-100/60">Boutique Core ($99)</th>
                  <th className="p-2.5 text-[10.5px] font-extrabold uppercase text-[#475B80]">Lighthouse / RateGain / RoomPriceGenie</th>
                  <th className="p-2.5 text-[10.5px] font-extrabold uppercase text-[#6D81A8]">Manual Spreadsheets</th>
                </tr>
              </thead>
              <tbody>
                {compMatrix.map((row, idx) => (
                  <tr key={idx} className="border-b border-[#EEF4FD] last:border-b-0">
                    <td className="p-2.5 font-bold text-[#0B1B3B]">{row.feature}</td>
                    <td className="p-2.5 font-bold text-blue-700 bg-blue-50/35">{row.us_free}</td>
                    <td className="p-2.5 font-extrabold text-[#0B1B3B] bg-blue-50/75">{row.us_core}</td>
                    <td className="p-2.5 text-[#475B80]">{row.enterprise}</td>
                    <td className="p-2.5 text-[#6D81A8]">{row.spreadsheets}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* SECTION 3: LIVE HOTEL WEBSITE AUDITOR WITH RECHARTS */}
        <section id="auditor" className="rounded-[26px] ember-canvas-panel p-5 sm:p-7 space-y-5">
          <div className="ember-card p-5 flex flex-wrap items-end justify-between gap-4">
            <div className="flex-1 min-w-[260px]">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-700">
                Public Live Website &amp; Multi-OTA Parity Scanner
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-[#0B1B3B] mt-0.5">
                Audit Your Booking Engine &amp; OTA Ladder in Seconds
              </h2>
            </div>
            <div className="flex flex-wrap gap-2 flex-1 min-w-[300px]">
              <input
                value={auditUrl}
                onChange={(e) => setAuditUrl(e.target.value)}
                placeholder="https://yourboutiquehotel.com"
                className="flex-1 min-w-[200px] px-3 py-2 text-xs rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]"
              />
              <button
                type="button"
                onClick={() => runLiveAudit()}
                disabled={auditLoading}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-blue-700 disabled:opacity-60"
              >
                <Search className="w-3.5 h-3.5" />
                {auditLoading ? 'Scanning...' : 'Scan Website & Rates'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 ember-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#0B1B3B]">{auditResult.form_autofill.hotel_name}</h3>
                <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10.5px] font-extrabold">
                  {auditResult.form_autofill.booking_engine}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#0D255B] to-[#1744A6] text-white space-y-1">
                <div className="text-[10px] font-bold text-blue-200 uppercase">Decision-Making Assistant Verdict</div>
                <div className="text-sm font-extrabold">{auditResult.decision_assistant.verdict}</div>
                <div className="text-xs text-blue-100 tabular-nums">
                  Target Direct BAR: <b>${auditResult.decision_assistant.recommended_bar}/nt</b> · Est. Upside:{' '}
                  <b>+${auditResult.decision_assistant.total_annual_roi.toLocaleString()}/yr</b>
                </div>
                {renderQuickTrialBar(true)}
              </div>
              <ul className="space-y-1.5 text-xs text-[#475B80]">
                {auditResult.decision_assistant.actions.map((act, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                    <span>{act}</span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => navigate(auditResult.urls.demo_url || `/portal?demo_hotel=${auditResult.hotel_id}`)}
                  className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold"
                >
                  Open Isolated Portal Demo →
                </button>
                <a
                  href={auditResult.urls.audit_url || `/audit?hotel_id=${auditResult.hotel_id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-[#F2F6FD] border border-[#DCE7F8] text-xs font-bold text-[#0B1B3B]"
                >
                  Printable 1-Page Audit ↗
                </a>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="ember-card p-4">
                <h4 className="text-xs font-extrabold uppercase text-[#475B80] mb-2">OTA Channel Parity Ladder ($)</h4>
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height={210}>
                    <BarChart data={otaChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EAF1FC" />
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#475B80' }} />
                      <YAxis tick={{ fontSize: 10, fill: '#475B80' }} />
                      <Tooltip formatter={(v: number) => `$${v}/nt`} />
                      <Bar dataKey="rate" radius={[8, 8, 0, 0]}>
                        {otaChartData.map((c, idx) => (
                          <Cell key={idx} fill={c.isDirect ? '#2563EB' : '#E11D48'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="ember-card p-4">
                <h4 className="text-xs font-extrabold uppercase text-[#475B80] mb-2">Corridor Comp-Set BAR ($)</h4>
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height={210}>
                    <BarChart data={compChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EAF1FC" />
                      <XAxis dataKey="name" tick={{ fontSize: 9.5, fill: '#475B80' }} />
                      <YAxis tick={{ fontSize: 10, fill: '#475B80' }} />
                      <Tooltip formatter={(v: number) => `$${v}/nt`} />
                      <Bar dataKey="price" radius={[8, 8, 0, 0]}>
                        {compChartData.map((c, idx) => (
                          <Cell key={idx} fill={c.isPrimary ? '#2563EB' : '#64748B'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: PRICING LADDER + SELF-SERVE REGISTRATION */}
        <section id="pricing" className="rounded-[26px] ember-canvas-panel p-5 sm:p-7 space-y-5">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-700">
              Transparent Month-to-Month Hospitality Pricing · Zero Annual Contracts
            </span>
            <h2 className="text-2xl font-black text-[#0B1B3B] mt-0.5">Start Free ($0/mo) or Unlock Full Automation ($99–$399/mo)</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {tiers.map((t) => {
              const highlight = t.tier_id === 'core_99'
              return (
                <div
                  key={t.tier_id}
                  className={`rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                    highlight
                      ? 'bg-gradient-to-br from-[#0D255B] to-[#1744A6] text-white shadow-emberSidebar'
                      : 'ember-card text-[#0B1B3B]'
                  }`}
                >
                  <div className="space-y-2.5">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        highlight ? 'bg-blue-400/25 text-blue-100 border border-blue-300/30' : 'bg-blue-50 text-blue-700'
                      }`}
                    >
                      {t.badge}
                    </span>
                    <h3 className="text-base font-extrabold">{t.name}</h3>
                    <div className="text-3xl font-black tabular-nums">
                      ${t.monthly_price}
                      <span className="text-xs font-semibold opacity-80">/mo</span>
                    </div>
                    <div className={`text-[11px] font-semibold ${highlight ? 'text-blue-200' : 'text-[#475B80]'}`}>
                      Saves ~{t.staff_hours_saved_mo} hrs/mo · Up to {t.max_competitors} comps
                    </div>
                    <ul className="space-y-1.5 text-[11.5px]">
                      {t.features.slice(0, 4).map((f, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <CheckCircle2 className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${highlight ? 'text-emerald-300' : 'text-emerald-600'}`} />
                          <span className={highlight ? 'text-blue-50' : 'text-[#475B80]'}>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setValue('tier', t.tier_id)
                      document.getElementById('register')?.scrollIntoView({ behavior: 'smooth' })
                    }}
                    className={`w-full py-2 rounded-xl text-xs font-bold transition ${
                      highlight ? 'bg-white text-[#0B1B3B] hover:bg-blue-50' : 'bg-blue-600 text-white hover:bg-blue-700'
                    }`}
                  >
                    Select {t.tier_id === 'free' ? 'Free Starter' : `$${t.monthly_price}/mo Plan`}
                  </button>
                </div>
              )
            })}
          </div>

          {/* Zod-Validated Self-Serve Registration */}
          <div id="register" className="ember-card p-6">
            <h3 className="text-base font-extrabold text-[#0B1B3B] mb-1">
              Provision Your Isolated Hotel Client Account Now
            </h3>
            <p className="text-xs text-[#475B80] mb-4">
              Your workspace is strictly isolated to your hotel and assigned street competitors—other hotels never see your OOO inventory, BAR moves, or notes.
            </p>
            <form onSubmit={handleSubmit(onSubmitRegister)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-extrabold uppercase text-[#475B80] mb-1">Hotel Property Name</label>
                <input
                  {...register('hotel_name')}
                  placeholder="e.g. Avalon Hotel South Beach"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]"
                />
                {errors.hotel_name && <span className="text-[11px] font-bold text-rose-600">{errors.hotel_name.message}</span>}
              </div>
              <div>
                <label className="block text-[10px] font-extrabold uppercase text-[#475B80] mb-1">Corridor / Market</label>
                <input
                  {...register('area')}
                  placeholder="South Beach / Mid-Beach / Miami"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]"
                />
                {errors.area && <span className="text-[11px] font-bold text-rose-600">{errors.area.message}</span>}
              </div>
              <div>
                <label className="block text-[10px] font-extrabold uppercase text-[#475B80] mb-1">Work / Brief Email</label>
                <input
                  {...register('email')}
                  placeholder="reservations@yourhotel.com"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]"
                />
                {errors.email && <span className="text-[11px] font-bold text-rose-600">{errors.email.message}</span>}
              </div>
              <div>
                <label className="block text-[10px] font-extrabold uppercase text-[#475B80] mb-1">Portal Username</label>
                <input
                  {...register('username')}
                  placeholder="e.g. avalon_res"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]"
                />
                {errors.username && <span className="text-[11px] font-bold text-rose-600">{errors.username.message}</span>}
              </div>
              <div>
                <label className="block text-[10px] font-extrabold uppercase text-[#475B80] mb-1">Password</label>
                <input
                  type="password"
                  {...register('password')}
                  placeholder="Min 6 characters"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]"
                />
                {errors.password && <span className="text-[11px] font-bold text-rose-600">{errors.password.message}</span>}
              </div>
              <div className="flex flex-col justify-end">
                <label className="block text-[10px] font-extrabold uppercase text-[#475B80] mb-1">Selected Tier</label>
                <div className="flex gap-2">
                  <select
                    {...register('tier')}
                    className="flex-1 px-3 py-2 text-xs font-bold rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]"
                  >
                    <option value="free">Free Starter ($0/mo)</option>
                    <option value="core_99">Boutique Core ($99/mo)</option>
                    <option value="pro_199">Pro Call Desk ($199/mo)</option>
                    <option value="portfolio_399">Portfolio ($399/mo)</option>
                  </select>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
                  >
                    {isSubmitting ? 'Creating...' : 'Create Account →'}
                  </button>
                </div>
              </div>
            </form>
            <div className="mt-4 pt-4 border-t border-[#DCE7F8] grid grid-cols-1 md:grid-cols-3 gap-3 text-[11.5px]">
              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">1</span>
                <div>
                  <b className="text-[#0B1B3B]">Private Workspace Created Instantly:</b>
                  <span className="text-[#475B80]"> Your comp set, OOO holds, and BAR rules live in your isolated portal immediately.</span>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">2</span>
                <div>
                  <b className="text-[#0B1B3B]">Sign In Anytime at /portal:</b>
                  <span className="text-[#475B80]"> Re-open with your chosen username &amp; password; nothing is visible publicly.</span>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">3</span>
                <div>
                  <b className="text-[#0B1B3B]">Start Free, Upgrade Only If Useful:</b>
                  <span className="text-[#475B80]"> No credit card required for Free Starter; paid plans are month-to-month.</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5: GUIDED SETUP AUDIT, BENCHMARK & 15-MIN DEMO SCHEDULER */}
        <section id="consultation" className="rounded-[26px] ember-canvas-panel p-5 sm:p-7 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="rounded-2xl p-6 text-white bg-gradient-to-br from-[#06122E] via-[#0D255B] to-[#1744A6] space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-400/25 text-[10px] font-extrabold uppercase">
                  <Zap className="w-3 h-3 text-amber-300" />
                  Guided Onboarding &amp; Audit Guarantee
                </span>
                <h3 className="text-xl font-black">48-Hour Hotel Rate Setup &amp; Custom Audit</h3>
                <div className="text-3xl font-black tabular-nums">
                  $99 <span className="text-xs font-medium text-blue-200">one-time setup · 100% refundable</span>
                </div>
                <p className="text-xs text-blue-100 leading-relaxed">
                  Optional hands-on onboarding for busy GMs. We verify your direct booking engine, configure up to 8 local competitors, calibrate Suite-vs-Suite matching, and hand you a custom 48-hour rate recovery plan—guaranteed or refunded.
                </p>
              </div>
              <div className="space-y-2">
                <a
                  href="#register"
                  className="block text-center w-full py-2.5 rounded-xl bg-white text-[#0B1B3B] text-xs font-extrabold hover:bg-blue-50"
                >
                  Start Free ($0) or Add $99 Setup →
                </a>
                <a
                  href="/audit?hotel_id=23"
                  target="_blank"
                  rel="noreferrer"
                  className="block text-center text-[11px] font-bold text-blue-200 hover:text-white underline"
                >
                  Prefer free? View Sample 1-Page Public Audit ↗
                </a>
              </div>
            </div>

            <div className="ember-card p-6 space-y-3 flex flex-col justify-between">
              <div className="space-y-2.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-extrabold uppercase">
                  <TrendingUp className="w-3 h-3" />
                  Public Market Benchmark · Miami Beach
                </span>
                <h3 className="text-base font-extrabold text-[#0B1B3B]">
                  Avalon Hotel South Beach — Before vs. After Rate Check
                </h3>
                <p className="text-xs text-[#475B80] leading-relaxed">
                  Using live public Miami Beach market data as our transparent reference benchmark (not a paid endorsement):
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="ember-subtle-card p-2.5">
                    <div className="text-[10px] font-extrabold text-rose-700 uppercase">Before (Unmonitored)</div>
                    <div className="font-bold text-[#0B1B3B] mt-0.5">Agoda / Vio at $218</div>
                    <div className="text-[11px] text-[#475B80]">8.4% below direct $238 BAR</div>
                  </div>
                  <div className="ember-subtle-card p-2.5 border-emerald-200 bg-emerald-50/50">
                    <div className="text-[10px] font-extrabold text-emerald-700 uppercase">After 6 AM Parity Radar</div>
                    <div className="font-bold text-[#0B1B3B] mt-0.5">$265 Corridor Match</div>
                    <div className="text-[11px] text-[#475B80]">45 hrs/mo morning checks saved</div>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/portal?demo_hotel=23')}
                className="w-full py-2.5 rounded-xl bg-[#0D255B] text-white text-xs font-bold hover:bg-blue-800 transition"
              >
                Inspect Avalon Benchmark Live →
              </button>
            </div>

            <form onSubmit={handleScheduleSubmit} className="ember-card p-6 flex flex-col justify-between gap-3">
              <div className="space-y-2.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-extrabold uppercase">
                  <Calendar className="w-3 h-3" />
                  Book a 15-Min Miami Demo
                </span>
                <h3 className="text-base font-extrabold text-[#0B1B3B]">Schedule a Live Property Walkthrough</h3>
                <div className="grid grid-cols-2 gap-1.5">
                  {['Today · 2:00 PM EST', 'Today · 4:30 PM EST', 'Tomorrow · 9:30 AM EST', 'Tomorrow · 1:00 PM EST'].map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setSchedSlot(slot)}
                      className={`px-2 py-1.5 rounded-lg text-[10.5px] font-bold border text-left transition ${
                        schedSlot === slot
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-[#F5F9FF] text-[#475B80] border-[#DCE7F8] hover:bg-blue-50'
                      }`}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
                <input
                  value={schedHotel}
                  onChange={(e) => setSchedHotel(e.target.value)}
                  placeholder="Your Hotel Name (optional)"
                  className="w-full px-3 py-1.5 text-xs rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]"
                />
                <input
                  value={schedContact}
                  onChange={(e) => setSchedContact(e.target.value)}
                  placeholder="Phone or work email (e.g. gm@hotel.com)"
                  className="w-full px-3 py-1.5 text-xs rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]"
                />
              </div>
              <div className="space-y-2">
                <button
                  type="submit"
                  disabled={schedSending}
                  className="w-full py-2.5 rounded-xl bg-blue-600 text-white text-xs font-extrabold hover:bg-blue-700 disabled:opacity-60 transition"
                >
                  {schedSending ? 'Booking Walkthrough...' : `Confirm ${schedSlot.split('·')[0].trim()} Walkthrough →`}
                </button>
                {schedConfirmed && (
                  <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800">
                    {schedConfirmed}
                  </div>
                )}
              </div>
            </form>
          </div>
        </section>

        {/* SECTION 5B: EASY MIAMI HOTEL CONTACT DESK (MONITORED INSTANT ALERTS) */}
        <section id="contact-desk" className="rounded-[26px] ember-canvas-panel p-5 sm:p-7">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 ember-card p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold uppercase">
                  Local Miami Hospitality Desk · South Beach to Sunny Isles
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-[#0B1B3B] leading-tight">
                  Contact Us Directly — Real Miami Hoteliers Answer.
                </h2>
                <p className="text-xs text-[#475B80] leading-relaxed">
                  Serving independent boutique hotels across <b>South Beach, Mid-Beach, North Beach, Brickell, Wynwood, Coral Gables &amp; Sunny Isles</b>. Reach out for a free 1-page rate parity check, Suite-vs-Suite walkthrough, or overnight Night Audit call desk demo.
                </p>
                <div className="space-y-2 pt-1 text-xs">
                  <div className="ember-subtle-card p-3 flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0B1B3B]">Call Us Direct (EN / ES)</span>
                    <a href="tel:+17869708366" className="font-extrabold text-blue-700 hover:underline">+1 (786) 970-8366</a>
                  </div>
                  <div className="ember-subtle-card p-3 flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0B1B3B]">Text Us Now (SMS)</span>
                    <a href="sms:+17869708366?&body=Hi%20HotelRateIntel%20Miami%2C%20I%27d%20like%20a%20parity%20audit." className="font-extrabold text-blue-700 hover:underline">Text (786) 970-8366 →</a>
                  </div>
                  <div className="ember-subtle-card p-3 flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0B1B3B]">Email Us Direct</span>
                    <a href="mailto:jasmel@hotelrateintel.com?subject=Miami%20Hotel%20Parity%20Check" className="font-extrabold text-blue-700 hover:underline">jasmel@hotelrateintel.com</a>
                  </div>
                  <div className="ember-subtle-card p-3 flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0B1B3B]">WhatsApp Hospitality Desk</span>
                    <a href="https://wa.me/17869708366" target="_blank" rel="noreferrer" className="font-extrabold text-emerald-700 hover:underline">Message on WhatsApp →</a>
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-[#6D81A8]">
                Every website inquiry is logged &amp; monitored immediately by our North Miami team (typical reply under 15 minutes).
              </div>
            </div>

            <form onSubmit={handleDirectContactSubmit} className="lg:col-span-7 ember-card p-6 space-y-3">
              <div>
                <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-blue-700">
                  Prefer That We Reach Out? Pick How You Want to Hear From Us
                </span>
                <h3 className="text-base font-extrabold text-[#0B1B3B]">We&apos;ll Text You, Email You, or Call You Directly</h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'sms' as const, label: "I'll Text You (SMS)" },
                  { id: 'email' as const, label: "I'll Email You" },
                  { id: 'call' as const, label: "I'll Call You" },
                  { id: 'whatsapp' as const, label: "I'll WhatsApp You" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setContactChannel(opt.id)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition ${
                      contactChannel === opt.id
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-[#F5F9FF] text-[#475B80] border-[#DCE7F8] hover:bg-blue-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#475B80] mb-1">Your Name</label>
                  <input
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="e.g., Maria Lopez"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#475B80] mb-1">Hotel Department / Role</label>
                  <select
                    value={contactRole}
                    onChange={(e) => setContactRole(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F8] bg-[#F7FAFF] font-semibold"
                  >
                    <option>General Manager / Owner</option>
                    <option>Reservations Manager</option>
                    <option>Director of Revenue / Yield</option>
                    <option>Front Office Manager / MOD</option>
                    <option>Night Audit / Overnight Staff</option>
                    <option>Director of Sales &amp; Groups</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#475B80] mb-1">Miami Hotel Name</label>
                  <input
                    value={contactHotel}
                    onChange={(e) => setContactHotel(e.target.value)}
                    placeholder="e.g., Avalon Hotel South Beach"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#475B80] mb-1">Phone / WhatsApp</label>
                  <input
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+1 (305) 555-0199"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-[#475B80] mb-1">Work Email (for 1-Page Parity PDF)</label>
                  <input
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="gm@yourmiamihotel.com"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-[#475B80] mb-1">What would you like to inspect?</label>
                  <input
                    value={contactNote}
                    onChange={(e) => setContactNote(e.target.value)}
                    placeholder="OTA undercut check, Suite-vs-Suite setup, OOO/OOS AI auto-pricing, or $99 AI Audit..."
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={contactSending}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-extrabold hover:bg-blue-700 disabled:opacity-60 transition"
                >
                  {contactSending ? 'Sending to Miami Desk...' : 'Send to Miami Hospitality Desk →'}
                </button>
                <a
                  href="https://wa.me/17869708366"
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition"
                >
                  Chat on WhatsApp Now
                </a>
              </div>
              {contactConfirmation && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
                  {contactConfirmation}
                </div>
              )}
            </form>
          </div>
        </section>

        {/* SECTION 6: BLOGS & 10-SECOND WALKTHROUGH VIDEO */}
        <section id="blogs" className="rounded-[26px] ember-canvas-panel p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-700">
                10-Second Walkthrough &amp; Miami Hospitality Field Guides
              </span>
              <h2 className="text-2xl font-black text-[#0B1B3B] mt-0.5">Miami Hotelier Field Guides &amp; Blog</h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/portal?demo_hotel=23')}
              className="px-3.5 py-1.5 rounded-xl bg-white border border-[#DCE7F8] text-xs font-bold text-blue-700 hover:bg-blue-50"
            >
              Inspect Interactive Portal →
            </button>
          </div>

          {/* Bilingual Video Walkthrough & Real Human Presenter Reels */}
          <div id="blogs-video" className="ember-card p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-6 space-y-3">
              <div className="inline-flex flex-wrap gap-1.5 p-1 rounded-xl bg-[#F2F6FD] border border-[#DCE7F8]">
                <button
                  type="button"
                  onClick={() => setVideoTab('en_reel')}
                  className={`px-3 py-1 rounded-lg text-[11px] font-extrabold transition ${
                    videoTab === 'en_reel'
                      ? 'bg-[#0D255B] text-white shadow-sm'
                      : 'text-[#475B80] hover:text-[#0B1B3B]'
                  }`}
                >
                  English Presenter (0:30)
                </button>
                <button
                  type="button"
                  onClick={() => setVideoTab('es_reel')}
                  className={`px-3 py-1 rounded-lg text-[11px] font-extrabold transition ${
                    videoTab === 'es_reel'
                      ? 'bg-[#0D255B] text-white shadow-sm'
                      : 'text-[#475B80] hover:text-[#0B1B3B]'
                  }`}
                >
                  Español (0:20)
                </button>
                <button
                  type="button"
                  onClick={() => setVideoTab('walkthrough')}
                  className={`px-3 py-1 rounded-lg text-[11px] font-extrabold transition ${
                    videoTab === 'walkthrough'
                      ? 'bg-[#0D255B] text-white shadow-sm'
                      : 'text-[#475B80] hover:text-[#0B1B3B]'
                  }`}
                >
                  Portal Tour (0:10)
                </button>
              </div>
              {videoTab === 'walkthrough' ? (
                <div className="rounded-2xl overflow-hidden border border-[#DCE7F8] bg-[#F2F6FD] shadow-sm">
                  <video
                    key="walkthrough"
                    controls
                    playsInline
                    preload="metadata"
                    poster="/assets/hri_10s_poster.png"
                    aria-label="HotelRateIntel 10-Second Miami Hotel Rate Comparison Overview"
                    className="w-full aspect-video object-cover block"
                  >
                    <source src="/assets/hri_10s_overview.mp4" type="video/mp4" />
                    Your browser does not support HTML5 video.
                  </video>
                </div>
              ) : (
                <div className="max-w-[270px] mx-auto rounded-2xl overflow-hidden border-2 border-[#0D255B]/20 bg-[#07122B] shadow-lg">
                  <video
                    key={videoTab}
                    controls
                    playsInline
                    preload="metadata"
                    poster={videoTab === 'en_reel' ? '/assets/hri_en_poster.jpg' : '/assets/hri_es_poster.jpg'}
                    aria-label={
                      videoTab === 'en_reel'
                        ? 'HotelRateIntel 30-Second Miami Presenter Video in English'
                        : 'HotelRateIntel Miami Presenter Video in Spanish'
                    }
                    className="w-full aspect-[9/16] object-cover block"
                  >
                    <source
                      src={videoTab === 'en_reel' ? '/assets/hri_en_reel.mp4' : '/assets/hri_es_reel.mp4'}
                      type="video/mp4"
                    />
                    Your browser does not support HTML5 video.
                  </video>
                </div>
              )}
            </div>
            <div className="lg:col-span-6 space-y-3">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[10px] font-extrabold uppercase text-blue-700">
                {videoTab === 'en_reel'
                  ? '0:30 English Presenter · Stop OTA Undercuts'
                  : videoTab === 'es_reel'
                    ? '0:20 Bilingual Presenter · Miami Boutique Hotels'
                    : '0:10 Minimalist Walkthrough · Miami Hotels'}
              </span>
              <h3 className="text-lg sm:text-xl font-black text-[#0B1B3B] leading-snug">
                {videoTab === 'en_reel'
                  ? 'Stop Opening 15 OTA Tabs at 7 AM — Catch Underpriced Weekends'
                  : videoTab === 'es_reel'
                    ? 'Deja de Revisar 15 Pestañas de OTAs a las 7 AM'
                    : 'See How HotelRateIntel Compares Your Rates in 10 Seconds'}
              </h3>
              <p className="text-xs text-[#475B80] leading-relaxed">
                {videoTab === 'en_reel' ? (
                  <>
                    Selling out early means your weekend rates were underpriced, and every hidden OTA undercut drops your direct conversion. Get your <b>6:00 AM Miami comp-set &amp; parity brief</b> free for 7 days — no $5,000 enterprise lock-in.
                  </>
                ) : videoTab === 'es_reel' ? (
                  <>
                    Monitoreamos tu competencia en vivo por <b>corredor de Miami</b>, detectando descuentos ocultos y picos de demanda al instante para proteger tu tarifa directa en recepción — sin contratos corporativos de $5,000.
                  </>
                ) : (
                  <>
                    Every morning at <b>6:00 AM</b>, we automatically scan Booking.com, Expedia, Agoda, Vio.com, Trip.com, and competing Miami hotel websites — then line up exact <b>Suite-vs-Suite</b> pricing and live <b>OOO/OOS</b> room holds on one calm screen.
                  </>
                )}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => navigate(`/portal?demo_hotel=${selectedSampleId}`)}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition"
                >
                  Open Live Client Portal →
                </button>
                <button
                  type="button"
                  onClick={() => openCoordinatedContact('sms')}
                  className="px-3.5 py-2 rounded-xl bg-[#F2F6FD] border border-[#DCE7F8] text-[#0B1B3B] text-xs font-bold hover:bg-blue-50 transition"
                >
                  Text / Email Miami Desk
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {BLOGS_SEED.map((b, i) => (
              <article key={i} className="ember-card p-5 flex flex-col justify-between gap-3">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-extrabold uppercase">
                      {b.tag}
                    </span>
                    <span className="text-[10px] font-bold text-[#6D81A8]">{b.readTime}</span>
                  </div>
                  <h3 className="text-sm font-extrabold text-[#0B1B3B] leading-snug">{b.title}</h3>
                  <div className="text-[10.5px] font-semibold text-[#6D81A8]">
                    By {b.author} · {b.publishedAt}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="ember-subtle-card p-2 text-center">
                      <div className="text-sm font-black text-blue-700">{b.stat1.v}</div>
                      <div className="text-[10px] text-[#6D81A8]">{b.stat1.l}</div>
                    </div>
                    <div className="ember-subtle-card p-2 text-center">
                      <div className="text-sm font-black text-emerald-700">{b.stat2.v}</div>
                      <div className="text-[10px] text-[#6D81A8]">{b.stat2.l}</div>
                    </div>
                  </div>
                  <p className="text-xs text-[#475B80] leading-relaxed">{b.summary}</p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EAF1FC]">
                  <button
                    type="button"
                    onClick={() => setActiveBlogIndex(i)}
                    className="text-xs font-extrabold text-blue-700 hover:underline inline-flex items-center gap-1"
                  >
                    Read Full Guide →
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/portal?demo_hotel=${selectedSampleId}`)}
                    className="text-[11px] font-bold text-[#6D81A8] hover:text-blue-700"
                  >
                    Live Demo ↗
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        <ModalDialog
          open={activeBlogIndex !== null}
          onClose={() => setActiveBlogIndex(null)}
          title={activeBlogIndex !== null ? BLOGS_SEED[activeBlogIndex].title : ''}
          subtitle={
            activeBlogIndex !== null
              ? `${BLOGS_SEED[activeBlogIndex].tag} · By ${BLOGS_SEED[activeBlogIndex].author} · ${BLOGS_SEED[activeBlogIndex].publishedAt}`
              : ''
          }
        >
          {activeBlogIndex !== null && (
            <div className="space-y-4 text-xs text-[#334155] leading-relaxed">
              <div className="p-3.5 rounded-2xl bg-[#F5F9FF] border border-[#DCE7F8] space-y-1.5">
                <div className="text-[10.5px] font-extrabold uppercase text-blue-700">Key Operational Takeaways</div>
                {BLOGS_SEED[activeBlogIndex].takeaways.map((t, idx) => (
                  <div key={idx} className="flex items-start gap-2 font-semibold text-[#0B1B3B]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{t}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-3">
                {BLOGS_SEED[activeBlogIndex].body.map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#EAF1FC]">
                <button
                  type="button"
                  onClick={() => {
                    setActiveBlogIndex(null)
                    navigate(`/portal?demo_hotel=${selectedSampleId}`)
                  }}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
                >
                  Try This Live in Client Portal →
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveBlogIndex(null)
                    openCoordinatedContact('email')
                  }}
                  className="px-4 py-2 rounded-xl bg-[#F2F6FD] border border-[#DCE7F8] text-[#0B1B3B] text-xs font-bold hover:bg-blue-50"
                >
                  Ask Our Miami Desk
                </button>
              </div>
            </div>
          )}
        </ModalDialog>

        <section className="ember-card p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10.5px] font-extrabold uppercase">
              Neighbor GM Referral Credit
            </div>
            <h3 className="text-base font-extrabold text-[#0B1B3B]">
              Refer 1 Neighbor Boutique GM → Both Properties Get 1 Month Free ($99 Credit)
            </h3>
            <p className="text-xs text-[#475B80]">
              Know a GM or owner on Collins Ave, Ocean Dr, or MiMo losing direct bookings to Agoda/Vio undercuts? Share your direct audit link.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={`https://wa.me/?text=${encodeURIComponent('Check out HotelRateIntel (hotelrateintel.com) — catches Agoda/Vio OTA undercuts by 6 AM for $99/mo flat (no contract). Mention my hotel for a free 7-day brief + 1 month free!')}`}
              target="_blank"
              rel="noreferrer"
              className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition inline-flex items-center gap-1.5"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Share via WhatsApp</span>
            </a>
            <a
              href={`mailto:?subject=${encodeURIComponent('6 AM Miami Hotel OTA Rate & Parity Brief ($99/mo flat)')}&body=${encodeURIComponent('Hey — thought of your property. HotelRateIntel (https://hotelrateintel.com) tracks Booking/Agoda/Vio undercuts vs. Direct BAR by 6 AM for $99/mo flat (7-day free trial, zero contract).')}`}
              className="px-3.5 py-2 rounded-xl bg-[#F2F6FD] border border-[#DCE7F8] text-[#0B1B3B] text-xs font-bold hover:bg-blue-50 transition inline-flex items-center gap-1.5"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Refer by Email</span>
            </a>
          </div>
        </section>

        <footer className="text-center text-xs text-blue-100/90 py-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
          <b>HotelRateIntel · Miami Beach, FL 33141</b>
          <span>·</span>
          <a href="mailto:jasmel@hotelrateintel.com" className="underline hover:text-white">jasmel@hotelrateintel.com</a>
          <span>·</span>
          <a href="tel:+17869708366" className="underline hover:text-white">+1 (786) 970-8366</a>
          <span>·</span>
          <button type="button" onClick={() => navigate('/pricing')} className="underline hover:text-white">Pricing</button>
          <span>·</span>
          <button type="button" onClick={() => navigate('/demo')} className="underline hover:text-white">Interactive Demo</button>
          <span>·</span>
          <button type="button" onClick={() => navigate('/portal')} className="underline hover:text-white">Client Sign In</button>
          <span>·</span>
          <button type="button" onClick={() => navigate('/contact')} className="underline hover:text-white">Contact &amp; Trial</button>
          <span>·</span>
          <button type="button" onClick={() => navigate('/privacy')} className="underline hover:text-white">Privacy Policy</button>
          <span>·</span>
          <button type="button" onClick={() => navigate('/terms')} className="underline hover:text-white">Terms</button>
          <span>·</span>
          <a
            href="https://www.instagram.com/hotelrateintel/"
            target="_blank"
            rel="noreferrer"
            className="underline hover:text-white inline-flex items-center gap-1"
          >
            Instagram (@hotelrateintel) <ExternalLink className="w-3 h-3" />
          </a>
          <div className="w-full pt-2 mt-1 border-t border-white/10 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] text-blue-100/75">
            <span className="font-semibold text-blue-100/90">Ecosystem:</span>
            <a href="https://www.aidynamic.pro/?utm_source=hotelrateintel&utm_medium=footer" target="_blank" rel="noopener noreferrer" className="hover:text-white underline-offset-2 hover:underline">AI Dynamics</a>
            <span>·</span>
            <a href="https://medicalbillingmb.com/?utm_source=hotelrateintel&utm_medium=footer" target="_blank" rel="noopener noreferrer" className="hover:text-white underline-offset-2 hover:underline">Medical Billing Miami Beach</a>
            <span>·</span>
            <a href="https://305business.llc/?utm_source=hotelrateintel&utm_medium=footer" target="_blank" rel="noopener noreferrer" className="hover:text-white underline-offset-2 hover:underline">305 Business</a>
            <span>·</span>
            <a href="https://www.cedexx.net/?utm_source=hotelrateintel&utm_medium=footer" target="_blank" rel="noopener noreferrer" className="hover:text-white underline-offset-2 hover:underline">CEDEXX</a>
            <span>·</span>
            <a href="https://buildingapp.us/?utm_source=hotelrateintel&utm_medium=footer" target="_blank" rel="noopener noreferrer" className="hover:text-white underline-offset-2 hover:underline">Building Innovation AI</a>
            <span>·</span>
            <a href="https://www.innovativemedicalwellness.com/?utm_source=hotelrateintel&utm_medium=footer" target="_blank" rel="noopener noreferrer" className="hover:text-white underline-offset-2 hover:underline">Innovative Medical Wellness</a>
            <span>·</span>
            <a href="https://jasmiamimethod.fit/?utm_source=hotelrateintel&utm_medium=footer" target="_blank" rel="noopener noreferrer" className="hover:text-white underline-offset-2 hover:underline">JAS Miami Method</a>
            <span>·</span>
            <a href="https://pocketscribe.online/?utm_source=hotelrateintel&utm_medium=footer" target="_blank" rel="noopener noreferrer" className="hover:text-white underline-offset-2 hover:underline">PocketScribe</a>
            <span>·</span>
            <a href="https://aimedicalscriber.com/?utm_source=hotelrateintel&utm_medium=footer" target="_blank" rel="noopener noreferrer" className="hover:text-white underline-offset-2 hover:underline">AI Medical Scriber</a>
          </div>
        </footer>
      </div>

      <VoiceConcierge
        selectedHotelId={Number(selectedSampleId || 23)}
        onAuditReceived={(a) => setAuditResult(a as PublicAuditResponse)}
      />
    </div>
  )
}
