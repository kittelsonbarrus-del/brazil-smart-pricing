import { platforms, num, mlTerms, defaults } from './pricing.mjs'

export function neutral(value) {
  if (Array.isArray(value)) return value.map(neutral)
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .filter(([k]) => !['shop', 'shopId', 'shops', 'profile'].includes(k))
        .map(([k, v]) => [k, neutral(v)]),
    )
  return value
}
export function draft(platform, saved, base, line, day) {
  if (!platforms.includes(platform)) throw Error('无效平台')
  const data = saved?.x?.platform === platform ? neutral(saved) : {}
  const x = { ...base(), ...(data.x ? migrate(data.x) : {}), platform }
  // Migrate the working copy only. Explicit zeros on marked drafts are intentional.
  const rates = ['tax', 'withdrawal', 'returns']
  if (data.x && !data.x.draft059 && rates.every((k) => String(data.x[k]) === '0')) {
    for (const k of rates) x[k] = defaults[k]
  }
  x.draft059 = true
  x.draft057 = true
  x.draft058 = true
  if (x.lastDay !== day) {
    x.date = day
    x.lastDay = day
  }
  return {
    x,
    lines: data.lines?.length ? data.lines : [line()],
    plans: (data.plans || []).filter((p) => p.params.platform === platform),
  }
}
export function parameters(x) {
  const {
    sku,
    cost,
    qty,
    currency,
    kit,
    original,
    discount,
    sale,
    locks,
    lastDay,
    draft057,
    draft058,
    draft059,
    ...params
  } = x
  return structuredClone(params)
}
export function applyPlan(x, plan) {
  if (plan.params.platform !== x.platform) throw Error('请在对应平台载入方案')
  return { ...x, ...migrate(plan.params), draft059: true }
}

// Translate old flat / per-unit modes without changing archived snapshots.
export function migrate(v) {
  const x = structuredClone(v)
  if (x.logistics || 'lowMode' in x || 'low' in x) {
    Object.assign(x, mlTerms(x))
    if (!x.logistics) delete x.logistics
    delete x.lowMode
  }
  if (!x.scene) {
    x.scene = num(x.ads) > 0 ? 'ad' : 'natural'
    x.adMode = x.scene === 'ad' ? 'fixed' : 'roi'
    x.adAffiliate = x.affiliate || '0'
    x.roi = ''
  }
  if (x.warehouse === 'free') x.drop = x.extra = '0'
  if (['piece', 'order'].includes(x.warehouse)) {
    x.extra = x.warehouse === 'piece' ? x.drop : '0'
    x.warehouse = 'first'
  }
  return x
}

export function blankLine() {
  return { qty: '1', original: '0', discount: '0', sale: '0', sku: '', cost: '', currency: 'BRL' }
}
export function resetDraft(platform, base, day, plans) {
  return { ...draft(platform, null, base, blankLine, day), plans }
}
