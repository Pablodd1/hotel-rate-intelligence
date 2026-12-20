import React from 'react'
import { clsx } from 'clsx'

interface MetricCardProps {
  label: string
  value: string | number
  sub: string
  delta?: string
  tone?: 'royal' | 'emerald' | 'rose' | 'amber' | 'slate'
  icon?: React.ReactNode
}

const toneStyles: Record<NonNullable<MetricCardProps['tone']>, { iconBg: string; deltaBg: string; cardAccent: string }> = {
  royal: {
    iconBg: 'bg-blue-500/12 text-blue-700 border-white/80',
    deltaBg: 'bg-blue-500/12 text-blue-700 border border-white/70',
    cardAccent: 'hover:-translate-y-0.5',
  },
  emerald: {
    iconBg: 'bg-emerald-500/12 text-emerald-700 border-white/80',
    deltaBg: 'bg-emerald-500/12 text-emerald-700 border border-white/70',
    cardAccent: 'hover:-translate-y-0.5',
  },
  rose: {
    iconBg: 'bg-rose-500/12 text-rose-700 border-white/80',
    deltaBg: 'bg-rose-500/12 text-rose-700 border border-white/70',
    cardAccent: 'hover:-translate-y-0.5',
  },
  amber: {
    iconBg: 'bg-amber-500/14 text-amber-700 border-white/80',
    deltaBg: 'bg-amber-500/14 text-amber-700 border border-white/70',
    cardAccent: 'hover:-translate-y-0.5',
  },
  slate: {
    iconBg: 'bg-slate-500/12 text-slate-700 border-white/80',
    deltaBg: 'bg-slate-500/12 text-slate-700 border border-white/70',
    cardAccent: 'hover:-translate-y-0.5',
  },
}

export const MetricCard: React.FC<MetricCardProps> = ({ label, value, sub, delta, tone = 'slate', icon }) => {
  const st = toneStyles[tone]
  return (
    <div className={clsx('ember-card p-4 sm:p-5 flex flex-col justify-between gap-2', st.cardAccent)}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#475B80]">{label}</span>
        {icon && (
          <span className={clsx('w-9 h-9 rounded-xl border flex items-center justify-center shrink-0', st.iconBg)}>
            {icon}
          </span>
        )}
      </div>
      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <div className="text-2xl sm:text-[27px] font-extrabold tracking-tight text-[#0B1B3B] tabular-nums">{value}</div>
        {delta && (
          <span className={clsx('px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums', st.deltaBg)}>{delta}</span>
        )}
      </div>
      <div className="text-xs text-[#6D81A8] font-medium leading-snug">{sub}</div>
    </div>
  )
}
