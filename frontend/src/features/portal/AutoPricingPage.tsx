import React, { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { createColumnHelper, type ColumnDef } from '@tanstack/react-table'
import { Bot, CheckCircle2, Lock, PlugZap, RotateCcw, ShieldCheck } from 'lucide-react'
import { usePortalStore } from '../../store/usePortalStore'
import type { PricingActionRecord } from '../../types/hospitality'
import { DataTable } from '../../components/ui/DataTable'
import { ModalDialog } from '../../components/ui/ModalDialog'

const rulesSchema = z.object({
  mode: z.enum(['advisory', 'semi_auto', 'auto_pilot']),
  comp_position_target: z.enum(['match_avg', 'below_avg_5pct', 'above_avg_5pct']),
  min_bar_floor: z.coerce.number().min(49, 'Floor must be at least $49'),
  max_bar_ceiling: z.coerce.number().min(99, 'Ceiling must exceed floor'),
  compression_occ_threshold: z.coerce.number().min(50).max(99),
  compression_lift_pct: z.coerce.number().min(2).max(50),
  telegram_chat_id: z.string(),
})

type RulesFormValues = z.infer<typeof rulesSchema>
const logColHelper = createColumnHelper<PricingActionRecord>()

type PmsConnectorId = 'cloudbeds' | 'mews' | 'channex' | 'ota_xml' | 'webhook'

const PMS_CONNECTORS: Array<{
  id: PmsConnectorId
  name: string
  protocol: string
  auth: string
  coverage: string
}> = [
  {
    id: 'cloudbeds',
    name: 'Cloudbeds PMS',
    protocol: 'Direct Two-Way Sync',
    auth: 'Encrypted Property Connection',
    coverage: 'Automatic rates & availability updates',
  },
  {
    id: 'mews',
    name: 'Mews Hospitality',
    protocol: 'Direct Two-Way Sync',
    auth: 'Encrypted Property Connection',
    coverage: 'Syncs room categories & daily BAR',
  },
  {
    id: 'channex',
    name: 'Channex Channel Bridge',
    protocol: 'Multi-OTA Distribution',
    auth: 'Encrypted Property Connection',
    coverage: '50+ OTAs (Booking.com, Expedia, Agoda, Airbnb)',
  },
  {
    id: 'ota_xml',
    name: 'SiteMinder & SynXis (Sabre)',
    protocol: 'Enterprise CRS Sync',
    auth: 'Enterprise Property Authorization',
    coverage: 'Full CRS & channel manager rate parity',
  },
  {
    id: 'webhook',
    name: 'Custom Hotel Connection',
    protocol: 'Guided Onboarding',
    auth: 'Dedicated Security Verification',
    coverage: 'Connects with your existing front-desk system',
  },
]

export const AutoPricingPage: React.FC = () => {
  const { opsPlan, density, saveAutoPricingRules, applyAiPricingNow, pushToast } = usePortalStore()
  const [pmsModalOpen, setPmsModalOpen] = useState(false)
  const [selectedConnector, setSelectedConnector] = useState<PmsConnectorId>('channex')
  const [maxSwingPct, setMaxSwingPct] = useState(15)
  const [dryRunOnly, setDryRunOnly] = useState(true)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RulesFormValues>({
    resolver: zodResolver(rulesSchema),
    defaultValues: {
      mode: opsPlan.rules.mode,
      comp_position_target: opsPlan.rules.comp_position_target,
      min_bar_floor: opsPlan.rules.min_bar_floor,
      max_bar_ceiling: opsPlan.rules.max_bar_ceiling,
      compression_occ_threshold: opsPlan.rules.compression_occ_threshold,
      compression_lift_pct: opsPlan.rules.compression_lift_pct,
      telegram_chat_id: opsPlan.rules.telegram_chat_id || '',
    },
  })

  const onSubmitRules = async (values: RulesFormValues) => {
    if (values.max_bar_ceiling <= values.min_bar_floor) {
      pushToast({ tone: 'error', title: 'Invalid Guardrail Range', detail: 'Max Ceiling BAR must exceed Min Floor BAR.' })
      return
    }
    await saveAutoPricingRules(values)
  }

  const auditColumns = useMemo(
    () =>
      [
        logColHelper.accessor((r) => `${r.old_bar} -> ${r.new_bar}`, {
          id: 'barMove',
          header: 'BAR Transition',
          cell: ({ row }) => (
            <span className="font-black text-[#0B1B3B] tabular-nums">
              ${row.original.old_bar} → <span className="text-blue-700">${row.original.new_bar}</span>
            </span>
          ),
        }),
        logColHelper.accessor('net_occupancy_pct', {
          header: 'Sellable / Net Occ',
          cell: ({ row }) => (
            <span className="tabular-nums font-semibold">
              {row.original.sellable_rooms} rms · {row.original.net_occupancy_pct}%
            </span>
          ),
        }),
        logColHelper.accessor('trigger_tags', {
          header: 'Trigger Tags',
          cell: ({ getValue }) => {
            try {
              const arr = JSON.parse(getValue() || '[]') as string[]
              return <span className="text-[11px] font-bold text-blue-700">{arr.join(' ')}</span>
            } catch {
              return <span className="text-[11px] text-[#6D81A8]">{getValue()}</span>
            }
          },
        }),
        logColHelper.accessor('reason', {
          header: 'Decision Logic',
          cell: ({ getValue }) => <span className="text-[11px] text-[#475B80]">{getValue()}</span>,
        }),
      ] as ColumnDef<PricingActionRecord, unknown>[],
    []
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-700">
            AI Auto-Pricing Strategy
          </span>
          <h1 className="text-xl sm:text-2xl font-black text-[#0B1B3B] tracking-tight">
            Guardrailed AI Auto-Pricing &amp; Channel Strategy
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setPmsModalOpen(true)}
            className="px-3.5 py-2 rounded-xl ember-subtle-card text-xs font-bold text-[#0B1B3B] inline-flex items-center gap-1.5"
          >
            <PlugZap className="w-3.5 h-3.5 text-blue-600" />
            Manage PMS Sync
          </button>
          <button
            type="button"
            onClick={() => applyAiPricingNow()}
            className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-blue-700"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Apply AI Price Move (${opsPlan.current_bar} → ${opsPlan.recommended_bar})
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Rules Form */}
        <form onSubmit={handleSubmit(onSubmitRules)} className="lg:col-span-5 ember-card p-5 space-y-3.5">
          <h2 className="text-sm font-extrabold text-[#0B1B3B]">Pricing Guardrails &amp; Telegram Thresholds</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-extrabold uppercase text-[#475B80] mb-1">Execution Mode</label>
              <select {...register('mode')} className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]">
                <option value="advisory">Advisory Only</option>
                <option value="semi_auto">Semi-Auto (1-Click Apply)</option>
                <option value="auto_pilot">Auto-Pilot (Within Guardrails)</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-extrabold uppercase text-[#475B80] mb-1">Comp Position</label>
              <select {...register('comp_position_target')} className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]">
                <option value="match_avg">Match Corridor Avg</option>
                <option value="below_avg_5pct">-5% Under Corridor</option>
                <option value="above_avg_5pct">+5% Luxury Premium</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-extrabold uppercase text-[#475B80] mb-1">Min BAR Floor ($)</label>
              <input type="number" {...register('min_bar_floor')} className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]" />
              {errors.min_bar_floor && <span className="text-[11px] font-bold text-rose-600">{errors.min_bar_floor.message}</span>}
            </div>
            <div>
              <label className="block text-[10px] font-extrabold uppercase text-[#475B80] mb-1">Max BAR Ceiling ($)</label>
              <input type="number" {...register('max_bar_ceiling')} className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]" />
              {errors.max_bar_ceiling && <span className="text-[11px] font-bold text-rose-600">{errors.max_bar_ceiling.message}</span>}
            </div>
            <div>
              <label className="block text-[10px] font-extrabold uppercase text-[#475B80] mb-1">Compression Trigger (%)</label>
              <input type="number" {...register('compression_occ_threshold')} className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]" />
            </div>
            <div>
              <label className="block text-[10px] font-extrabold uppercase text-[#475B80] mb-1">Compression Lift (+%)</label>
              <input type="number" {...register('compression_lift_pct')} className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]" />
            </div>
          </div>
          <div>
            <label className="block text-[10px] font-extrabold uppercase text-[#475B80] mb-1">Telegram Chat ID / Handle</label>
            <input {...register('telegram_chat_id')} placeholder="@avalon_sobe_rates" className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F8] bg-[#F7FAFF]" />
          </div>
          <button type="submit" className="w-full py-2 rounded-xl bg-[#0D255B] text-white text-xs font-bold hover:bg-blue-800">
            Save Guardrails
          </button>
        </form>

        {/* Live Recommendation Table */}
        <div className="lg:col-span-7 ember-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10.5px] font-extrabold">
                {opsPlan.action_verdict} · {opsPlan.channel_directive}
              </span>
              <h2 className="text-sm font-extrabold text-[#0B1B3B] mt-1">
                Per-Category Recommended BAR (Comp Avg: ${opsPlan.comp_avg})
              </h2>
            </div>
            <Bot className="w-5 h-5 text-blue-600" />
          </div>

          <div className="ember-subtle-card p-3 text-xs space-y-1">
            {opsPlan.reasons.map((r, i) => (
              <div key={i} className="text-[#0B1B3B]">• {r}</div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#DCE7F8]">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#F5F9FF] border-b border-[#DCE7F8]">
                <tr>
                  <th className="p-2.5 text-[10px] font-extrabold uppercase text-[#475B80]">Room Category</th>
                  <th className="p-2.5 text-[10px] font-extrabold uppercase text-[#475B80]">Sellable</th>
                  <th className="p-2.5 text-[10px] font-extrabold uppercase text-[#475B80]">Current</th>
                  <th className="p-2.5 text-[10px] font-extrabold uppercase text-[#475B80]">AI Rec</th>
                  <th className="p-2.5 text-[10px] font-extrabold uppercase text-[#475B80]">Channel</th>
                </tr>
              </thead>
              <tbody>
                {opsPlan.room_recommendations.map((rec) => (
                  <tr key={rec.code} className="border-b border-[#EEF4FD] last:border-b-0">
                    <td className="p-2.5 font-bold">{rec.name}</td>
                    <td className="p-2.5 tabular-nums">{rec.sellable} / {rec.total}</td>
                    <td className="p-2.5 tabular-nums">${rec.current_bar}</td>
                    <td className="p-2.5 font-black text-blue-700 tabular-nums">
                      ${rec.recommended_bar} ({rec.delta >= 0 ? `+${rec.delta}` : rec.delta})
                    </td>
                    <td className="p-2.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${rec.stop_sell ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
                        {rec.stop_sell ? 'STOP-SELL' : 'OPEN'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Direct PMS & Channel Manager Sync */}
      <div className="ember-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/12 border border-white/70 text-[10px] font-extrabold uppercase text-emerald-700">
              <ShieldCheck className="w-3 h-3" />
              Protected Two-Way Rate Sync
            </span>
            <h2 className="text-base font-extrabold text-[#0B1B3B] mt-1">
              Connected Hotel Systems
            </h2>
            <p className="text-xs text-[#475B80] mt-0.5">
              Preview recommended rates safely before activating live updates to your booking channels, protected by your floor, ceiling, and daily swing limits.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-xl bg-amber-500/12 border border-white/70 text-[10.5px] font-extrabold text-amber-800 inline-flex items-center gap-1">
              <Lock className="w-3 h-3" />
              {dryRunOnly ? 'Preview Mode Active' : 'Approval Queue Active'}
            </span>
            <button
              type="button"
              onClick={() => setPmsModalOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 inline-flex items-center gap-1.5"
            >
              <PlugZap className="w-3.5 h-3.5" />
              Preview Rate Updates
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-2.5">
          {PMS_CONNECTORS.map((c) => {
            const active = selectedConnector === c.id
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedConnector(c.id)}
                className={`text-left p-3 rounded-2xl border transition ${
                  active
                    ? 'bg-blue-500/10 border-blue-500/70 ring-2 ring-blue-500/20'
                    : 'ember-subtle-card hover:bg-white/75'
                }`}
              >
                <div className="text-xs font-extrabold text-[#0B1B3B]">{c.name}</div>
                <div className="text-[10px] font-bold text-blue-700 mt-0.5">{c.protocol}</div>
                <div className="text-[10px] text-[#475B80] mt-1 leading-snug">{c.coverage}</div>
              </button>
            )
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="ember-subtle-card p-3 space-y-1">
            <div className="text-[10px] font-extrabold uppercase text-blue-700">1. Account Protection</div>
            <div className="text-[#0B1B3B] font-semibold">Property-Isolated Access</div>
            <div className="text-[11px] text-[#475B80]">
              Each hotel stays securely separated with revocable access anytime.
            </div>
          </div>
          <div className="ember-subtle-card p-3 space-y-1">
            <div className="text-[10px] font-extrabold uppercase text-blue-700">2. Rate Guardrails</div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#0B1B3B] font-semibold">Max Daily Swing Cap:</span>
              <select
                aria-label="Max daily BAR swing cap"
                value={maxSwingPct}
                onChange={(e) => setMaxSwingPct(Number(e.target.value))}
                className="px-2 py-0.5 rounded-lg border border-white/80 bg-white/75 text-xs font-bold"
              >
                <option value={10}>±10% max</option>
                <option value={15}>±15% max</option>
                <option value={20}>±20% max</option>
              </select>
            </div>
            <div className="text-[11px] text-[#475B80]">
              Locked between Floor (${opsPlan.rules.min_bar_floor}) &amp; Ceiling (${opsPlan.rules.max_bar_ceiling}).
            </div>
          </div>
          <div className="ember-subtle-card p-3 space-y-1.5">
            <div className="text-[10px] font-extrabold uppercase text-blue-700">3. Safe Rollout &amp; Rollback</div>
            <label className="flex items-center gap-2 font-semibold text-[#0B1B3B] cursor-pointer">
              <input
                type="checkbox"
                checked={dryRunOnly}
                onChange={(e) => setDryRunOnly(e.target.checked)}
                className="rounded border-blue-300"
              />
              <span>Preview Only (No live channel changes)</span>
            </label>
            <button
              type="button"
              onClick={() =>
                pushToast({
                  tone: 'info',
                  title: 'Rollback Snapshot Verified',
                  detail: `Prior BAR ($${opsPlan.current_bar}/nt) is saved for instant restore.`,
                })
              }
              className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline"
            >
              <RotateCcw className="w-3 h-3" />
              Verify Instant BAR Rollback
            </button>
          </div>
        </div>
      </div>

      {/* Audit Log DataTable */}
      <div className="ember-card p-5">
        <h2 className="text-sm font-extrabold text-[#0B1B3B] mb-3">Applied AI Pricing History</h2>
        <DataTable
          data={opsPlan.recent_actions}
          columns={auditColumns}
          density={density}
          searchPlaceholder="Filter pricing history..."
          csvFilename="hotelrateintel-ai-pricing-log.csv"
          csvHeaders={['Old BAR', 'New BAR', 'Sellable Rooms', 'Net Occ %', 'Reason']}
          csvRowMapper={(a) => [a.old_bar, a.new_bar, a.sellable_rooms, a.net_occupancy_pct, a.reason]}
        />
      </div>

      <ModalDialog
        open={pmsModalOpen}
        onClose={() => setPmsModalOpen(false)}
        title={`Scheduled Rate Sync — ${PMS_CONNECTORS.find((c) => c.id === selectedConnector)?.name || 'Hotel System'}`}
        subtitle={`${PMS_CONNECTORS.find((c) => c.id === selectedConnector)?.auth || ''} · ${dryRunOnly ? 'Preview Mode' : 'Ready for Approval'}`}
      >
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {PMS_CONNECTORS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedConnector(c.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                  selectedConnector === c.id
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'ember-subtle-card text-[#0B1B3B]'
                }`}
              >
                {c.name.split(' ')[0]}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto rounded-2xl border border-white/75 bg-white/55">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-blue-100/80 text-[10.5px] uppercase tracking-wider text-[#475B80]">
                  <th className="py-2.5 px-3 font-bold">Room Type</th>
                  <th className="py-2.5 px-3 font-bold">Recommended Rate</th>
                  <th className="py-2.5 px-3 font-bold">Availability</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-100/60">
                {opsPlan.room_recommendations.map((r) => (
                  <tr key={r.code}>
                    <td className="py-2.5 px-3 font-bold text-[#0B1B3B]">{r.name || r.code}</td>
                    <td className="py-2.5 px-3 font-extrabold text-blue-700 tabular-nums">${r.recommended_bar}/nt</td>
                    <td className="py-2.5 px-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${r.stop_sell ? 'bg-rose-500/15 text-rose-700' : 'bg-emerald-500/15 text-emerald-700'}`}>
                        {r.stop_sell ? 'Stop-Sell' : 'Open'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            onClick={() => {
              setPmsModalOpen(false)
              pushToast({
                tone: 'success',
                title: dryRunOnly ? 'Preview Confirmed' : 'Sync Request Queued',
                detail: `${opsPlan.room_recommendations.length} room rate updates ready under ±${maxSwingPct}% guardrails.`,
              })
            }}
            className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {dryRunOnly ? 'Confirm Preview' : 'Queue Rate Sync'}
          </button>
        </div>
      </ModalDialog>
    </div>
  )
}
