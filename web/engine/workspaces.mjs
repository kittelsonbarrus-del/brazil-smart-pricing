import { platforms } from './pricing.mjs'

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
  const x = { ...base(), ...data.x, platform }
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
  const { sku, cost, currency, kit, original, discount, sale, locks, lastDay, ...params } = x
  return structuredClone(params)
}
export function applyPlan(x, plan) {
  if (plan.params.platform !== x.platform) throw Error('请在对应平台载入方案')
  return { ...x, ...structuredClone(plan.params) }
}
