import { platforms, num } from './pricing.mjs'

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
  const { sku, cost, qty, currency, kit, original, discount, sale, locks, lastDay, ...params } = x
  return structuredClone(params)
}
export function applyPlan(x, plan) {
  if (plan.params.platform !== x.platform) throw Error('请在对应平台载入方案')
  return { ...x, ...migrate(plan.params) }
}

// Translate old flat / per-unit modes without changing archived snapshots.
export function migrate(v) {
  const x = structuredClone(v)
  if (!x.scene) {
    x.scene = num(x.ads) > 0 ? 'ad' : 'natural'
    x.adMode = x.scene === 'ad' ? 'fixed' : 'roi'
    x.adAffiliate = x.affiliate || '0'
    x.roi = ''
  }
  if (['piece', 'order'].includes(x.warehouse)) {
    x.extra = x.warehouse === 'piece' ? x.drop : '0'
    x.warehouse = 'first'
  }
  return x
}
