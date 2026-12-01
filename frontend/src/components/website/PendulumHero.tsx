import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  createPendulum,
  type PendulumHandle,
  type PendulumOptions,
  type PendulumQuestion,
} from '../../lib/pendulum/engine'
import '../../lib/pendulum/pendulum.css'

export type PendulumHeroProps = PendulumOptions & {
  font?: string
  tracking?: string
  className?: string
  children?: ReactNode
}

const textOf = (q: PendulumQuestion) => (typeof q === 'string' ? q : q.text)

export function PendulumHero({
  font,
  tracking,
  className,
  children,
  ...options
}: PendulumHeroProps) {
  const rootRef = useRef<HTMLElement | null>(null)
  const handleRef = useRef<PendulumHandle | null>(null)
  const [initial] = useState(options)
  const latestRef = useRef(options)
  const navigate = useNavigate()

  useEffect(() => {
    if (!rootRef.current) return
    const instance = createPendulum(rootRef.current, latestRef.current)
    handleRef.current = instance
    return () => {
      instance.destroy()
      handleRef.current = null
    }
  }, [])

  const serialized = JSON.stringify(options)
  useEffect(() => {
    latestRef.current = options
    handleRef.current?.update(options)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serialized])

  const handleHitClick = (e: MouseEvent<HTMLAnchorElement>) => {
    const href = e.currentTarget.getAttribute('href') || ''
    if (!href || href === '#') {
      e.preventDefault()
      return
    }
    const hashIdx = href.indexOf('#')
    if (hashIdx !== -1) {
      const pathPart = href.slice(0, hashIdx) || window.location.pathname
      const targetId = href.slice(hashIdx + 1)
      if (pathPart === window.location.pathname && targetId) {
        const targetEl = document.getElementById(targetId)
        if (targetEl) {
          e.preventDefault()
          targetEl.scrollIntoView({ behavior: 'smooth' })
          return
        }
      }
    }
    if (href.startsWith('/') && !href.startsWith('//')) {
      e.preventDefault()
      navigate(href)
    }
  }

  return (
    <section
      ref={rootRef}
      aria-label="HotelRateIntel 3D Pendulum Wiper Hero"
      className={`pd pd-upper${initial.wipe ? ' pd-wipe-on' : ''}${className ? ` ${className}` : ''}`}
      style={
        {
          ...(font ? { '--pd-font': font } : {}),
          ...(tracking ? { '--pd-track': tracking } : {}),
        } as CSSProperties
      }
    >
      <div className="pd-wipe" aria-hidden="true" />
      <div className="pd-glow" aria-hidden="true" />
      <div className="pd-top-scrim" aria-hidden="true" />

      <p className="pd-sr" data-sr>
        {`${initial.questions.map(textOf).join(' ')} ${initial.answer}`}
      </p>

      <div className="pd-lines" aria-hidden="true">
        <p className="pd-line pd-q">
          <span data-q>{textOf(initial.questions[0] ?? 'OTAs undercutting you?')}</span>
        </p>
        <p className="pd-line pd-a">
          <span data-a>{initial.answer}</span>
        </p>
      </div>

      <a
        className="pd-hit"
        href={initial.answerLink || '#'}
        aria-label={initial.answer}
        onClick={handleHitClick}
      />
      <div className="pd-shadow" aria-hidden="true" />
      <svg className="pd-cord" aria-hidden="true">
        <line />
        <circle r="3.4" />
      </svg>
      <canvas className="pd-gl" aria-hidden="true" />
      <span
        className="pd-grab"
        role="slider"
        aria-label="Drag pendulum left or right"
        aria-valuetext="Interactive pendulum"
        tabIndex={0}
      >
        <span className="pd-arrows" aria-hidden="true">
          <svg className="pd-arrow pd-arrow-l" viewBox="0 0 24 24" fill="none">
            <path d="M15 6L9 12L15 18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <svg className="pd-arrow pd-arrow-r" viewBox="0 0 24 24" fill="none">
            <path d="M9 6L15 12L9 18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </span>

      {children ? <div className="pd-foot">{children}</div> : null}
    </section>
  )
}
