/**
 * HotelRateIntel Advertising & Confirmed-Success Conversion Tracking
 * Bootstraps GA4 (VITE_GA4_MEASUREMENT_ID) and Meta Pixel (VITE_META_PIXEL_ID)
 * only when real env IDs are configured, and persists UTM/click-ID attribution.
 */

export type HriConversionEvent =
  | 'ViewContent'
  | 'Lead'
  | 'Schedule'
  | 'StartTrial'
  | 'InitiateCheckout'

interface AttributionData {
  utm_source?: string
  utm_medium?: string
  utm_campaign?: string
  utm_content?: string
  gclid?: string
  fbclid?: string
}

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
    fbq?: ((...args: unknown[]) => void) & {
      callMethod?: (...args: unknown[]) => void
      queue?: unknown[][]
      loaded?: boolean
      version?: string
    }
    _fbq?: Window['fbq']
  }
}

const ATTR_KEY = 'hri_utm_attribution_v1'
let initialized = false

export function getStoredAttribution(): AttributionData {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.sessionStorage.getItem(ATTR_KEY)
    return raw ? (JSON.parse(raw) as AttributionData) : {}
  } catch {
    return {}
  }
}

function captureAttribution(): void {
  if (typeof window === 'undefined') return
  try {
    const sp = new URLSearchParams(window.location.search)
    const keys: Array<keyof AttributionData> = [
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'utm_content',
      'gclid',
      'fbclid',
    ]
    const prev = getStoredAttribution()
    let changed = false
    for (const k of keys) {
      const val = sp.get(k)
      if (val) {
        prev[k] = val
        changed = true
      }
    }
    if (changed) {
      window.sessionStorage.setItem(ATTR_KEY, JSON.stringify(prev))
    }
  } catch {
    // Ignore storage quota / privacy mode blocks
  }
}

export function initHriAnalytics(): void {
  if (typeof window === 'undefined' || initialized) return
  initialized = true
  captureAttribution()

  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {}
  const gaId = (env.VITE_GA4_MEASUREMENT_ID || 'G-Q53GW9L527').trim()
  const pixelId = (env.VITE_META_PIXEL_ID || '').trim()

  if (gaId && !window.gtag) {
    window.dataLayer = window.dataLayer || []
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args)
    }
    const script = document.createElement('script')
    script.async = true
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`
    document.head.appendChild(script)
    window.gtag('js', new Date())
    window.gtag('config', gaId)
  }

  if (pixelId && !window.fbq) {
    const fbqFn: NonNullable<Window['fbq']> = function (...args: unknown[]) {
      if (fbqFn.callMethod) {
        fbqFn.callMethod(...args)
      } else {
        fbqFn.queue?.push(args)
      }
    }
    fbqFn.queue = []
    fbqFn.loaded = true
    fbqFn.version = '2.0'
    window.fbq = fbqFn
    if (!window._fbq) window._fbq = fbqFn

    const pxScript = document.createElement('script')
    pxScript.async = true
    pxScript.src = 'https://connect.facebook.net/en_US/fbevents.js'
    document.head.appendChild(pxScript)
    window.fbq('init', pixelId)
    window.fbq('track', 'PageView')
  }
}

export function trackHriConversion(
  eventName: HriConversionEvent,
  params: Record<string, string | number | boolean | undefined> = {}
): void {
  if (typeof window === 'undefined') return
  const attr = getStoredAttribution()
  const payload = { ...attr, ...params }

  if (typeof window.gtag === 'function') {
    const gaEvent =
      eventName === 'Lead'
        ? 'generate_lead'
        : eventName === 'Schedule'
          ? 'schedule_demo'
          : eventName === 'StartTrial'
            ? 'start_trial'
            : eventName === 'InitiateCheckout'
              ? 'begin_checkout'
              : 'view_item'
    window.gtag('event', gaEvent, payload)
  }

  if (typeof window.fbq === 'function') {
    window.fbq('track', eventName, payload)
  }
}
