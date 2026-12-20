// Integer cents, 1/10000 percentage points. Products and quotients use BigInt.
export const P = 1000000,
  platforms = ['tiktok_shop', 'shopee', 'mercado_livre']
// Sparse requests from earlier clients retain omitted-price behavior.
const calculationInput = {
  platform: platforms[0],
  tax: '1.4',
  withdrawal: '0.4',
  returns: '2',
  affiliate: '0',
  promo: '0',
  adAffiliate: '0',
  inbound: '0',
  drop: '0',
  extra: '0',
  ads: '0',
  pack: '0',
  label: '0',
  storage: '0',
  shipping: '0',
  sfp: false,
  warehouse: 'free',
  inboundMode: 'piece',
  relief: 'normal',
  seller: 'cnpj',
  listing: 'classic',
  logistics: 'drop',
  low: '0',
  allocation: 'sales',
  target: '20',
  original: '100',
  discount: '20',
}
export const defaults = {
  ...calculationInput,
  original: '0',
  discount: '0',
  sale: '0',
  target: '0',
  qty: '1',
  cost: '',
  roi: '',
}
const blank = (v) => v == null || v === ''
function safe(n) {
  if (!Number.isSafeInteger(n)) throw Error('超出精确计算范围')
  return n
}
export function num(v, d = 2) {
  const s = String(v || 0)
    .trim()
    .replace(',', '.')
  if (!/^\d*\.?\d+$/.test(s)) throw Error('请输入非负数字')
  const [a, b = ''] = s.split('.')
  if (/[1-9]/.test(b.slice(d))) throw Error('最多 ' + d + ' 位小数')
  const val = safe(Number(a + b.slice(0, d).padEnd(d, '0')))
  if (val > 10000000 * 10 ** d) throw Error('超过单项上限')
  return val
}
export function fmt(v, d = 2) {
  if (v == null) return '—'
  const s = String(Math.abs(safe(v))).padStart(d + 1, '0')
  return (v < 0 ? '-' : '') + s.slice(0, -d) + '.' + s.slice(-d)
}
function mul(a, b, d, mode = 'round') {
  const n = BigInt(safe(a)) * BigInt(safe(b)),
    den = BigInt(d)
  const u = n < 0n ? -n : n
  return (
    safe(Number((u + (mode === 'floor' ? 0n : mode === 'ceil' ? den - 1n : den / 2n)) / den)) *
    (n < 0n ? -1 : 1)
  )
}
export const saleFor = (o, d) => mul(o, P - d, P)
export const discountFor = (o, s) => (o ? mul(o - s, P, o) : 0)
const sum = (a) => a.reduce((u, v) => safe(u + v), 0)
function split(total, w) {
  if (!sum(w)) w = w.map(() => 1)
  const den = sum(w),
    parts = w.map((t) => mul(total, t, den, 'floor'))
  const rem = w.map((t) => (BigInt(t) * BigInt(total)) % BigInt(den))
  const priority = w.map((_, i) => i).sort((a, b) => Number(rem[b] - rem[a]))
  for (const i of priority.slice(0, total - sum(parts))) parts[i]++
  return parts
}
export function mlTerms(x) {
  const legacy = ['label', 'manual'].includes(x.logistics)
  const logistics = legacy ? 'me1' : x.logistics
  const simulated = x.lowMode === 'old' || (legacy && !x.lowMode && String(x.low) === '2')
  return { logistics, low: simulated || blank(x.low) ? '0' : x.low }
}
export const chargesLowFee = (mode) => ['flex', 'me1'].includes(mode)
export function price(input, quick = false) {
  const x = { ...calculationInput, ...input },
    tk = x.platform === platforms[0],
    sh = x.platform === platforms[1]
  const m = (k) => num(x[k]),
    rate = (k) => {
      const r = num(x[k], 4)
      if (r > P) throw Error('百分比不能超过 100')
      return r
    }
  const fx = (v, c) => {
    if (c !== 'CNY') return v
    const r = num(x.fx, 6)
    if (!r) throw Error('请填写人民币汇率')
    return mul(v, r, P)
  }
  const lines = x.lines || [x],
    q = lines.map((l) => num(l.qty ?? 1, 0)),
    count = sum(q)
  if (!count || q.some((n) => !n || n > 10000) || lines.length > 200) throw Error('请检查件数和行数')
  const prices = lines.map((l) =>
    blank(l.sale) ? saleFor(num(l.original), num(l.discount, 4)) : num(l.sale),
  )
  if (prices.some((v) => v === 0)) {
    return {
      idle: true,
      qty: count,
      sale: 0,
      original: m('original'),
      discount: rate('discount'),
      target: rate('target'),
      cost: blank(x.cost) ? null : m('cost'),
      profit: null,
      fees: null,
      total: null,
      margin: null,
      conflict: [],
    }
  }
  const costs = lines.map((l) => {
    const kit = l.kit?.length ? l.kit : [l]
    if (kit.some((p) => !num(p.units ?? 1, 0))) throw Error('组成数量必须为正整数')
    return kit.some((p) => blank(p.cost))
      ? null
      : sum(kit.map((p) => fx(safe(num(p.cost) * num(p.units ?? 1, 0)), p.currency)))
  })
  const drop = {
    free: 0,
    order: m('drop'),
    piece: m('drop') * count,
    first: m('drop') + m('extra') * (count - 1),
  }[x.warehouse]
  const inbound = fx(m('inbound'), x.inboundCurrency) * (x.inboundMode === 'order' ? 1 : count)
  const common = sum([drop, inbound, m('shipping'), count * (m('pack') + m('label') + m('storage'))])
  let relief = 0,
    cap = null
  if (tk && x.relief === 'new') {
    if (!x.start || !x.date) throw Error('请填写开店日和业务日期')
    const age = Date.parse(x.date) - Date.parse(x.start)
    if (age >= 0 && age < 60 * 86400000) relief = P
  }
  if (tk && x.relief === 'auto' && x.enabled && (!x.start || !x.end || x.end < x.start))
    throw Error('自定义减免日期无效')
  if (
    tk &&
    x.relief === 'auto' &&
    x.enabled &&
    x.start &&
    x.end &&
    x.start <= x.date &&
    x.date <= x.end
  ) {
    relief = blank(x.percent) ? P : rate('percent')
    if (!blank(x.cap)) cap = blank(x.used) ? 0 : Math.max(0, m('cap') - m('used'))
  }
  const tax = rate('tax'),
    reserve = rate('returns'),
    affiliate = rate('affiliate'),
    promo = sh ? rate('promo') : 0,
    withdraw = rate('withdrawal')
  const ml = mlTerms(x)
  const category = blank(x.category) ? (x.listing === 'premium' ? 170000 : 120000) : rate('category')
  const legacy = !['scene', 'adMode', 'adAffiliate', 'roi'].some((k) => k in input)
  const paid = (x.scene ?? (legacy && m('ads') ? 'ad' : 'natural')) === 'ad'
  const fixed = (x.adMode ?? (legacy ? 'fixed' : 'roi')) === 'fixed'
  const promoted = legacy ? affiliate : rate('adAffiliate'),
    roi = num(x.roi, 4),
    target = rate('target')
  function evaluate(prices, advertising = paid) {
    const rows = prices.map((s, i) => {
      const [r, f] = tk
        ? s < 5000
          ? [100000, 400]
          : [60000, 600]
        : sh
          ? [
              s < 8000 ? 200000 : 140000,
              (x.seller === 'cnpj' && s < 900
                ? mul(s, 1, 2)
                : s < 8000
                  ? 450
                  : s < 10000
                    ? 1600
                    : s < 20000
                      ? 2000
                      : 2600) + (x.seller === 'cpfHigh' ? 300 : 0),
            ]
          : [category, s < 7900 && chargesLowFee(ml.logistics) ? num(ml.low) : 0]
      const pct = (t) => mul(s, t, P) * q[i]
      return {
        sales: s * q[i],
        commission: pct(r),
        fixed: f * q[i],
        sfp: tk && x.sfp ? Math.min(5000, mul(s, 6, 100)) * q[i] : 0,
        promotion: pct(promo),
        affiliate: pct(advertising ? promoted : affiliate),
        tax: pct(tax),
        reserve: pct(reserve),
      }
    })
    const w = rows.map((r) => r.commission),
      savings = mul(sum(w), relief, P)
    const cuts = split(cap === null ? savings : Math.min(cap, savings), w)
    rows.forEach((r, i) => {
      r.saving = cuts[i]
      r.commission -= cuts[i]
      r.fees = sum([r.commission, r.fixed, r.sfp, r.promotion, r.affiliate])
    })
    const net = sum(rows.map((r) => r.sales - r.fees)) - m('shipping'),
      withdrawal = mul(Math.max(net, 0), withdraw, P)
    const gross = sum(rows.map((r) => r.sales))
    const adFee = advertising ? (fixed ? m('ads') : roi ? mul(gross, 10000, roi) : 0) : 0
    const shares = split(
      common + withdrawal + adFee,
      x.allocation === 'quantity' ? q : rows.map((r) => r.sales),
    )
    rows.forEach((r, i) => {
      r.share = shares[i]
      r.cost = costs[i] === null ? null : costs[i] * q[i]
      r.overhead = sum([r.fees, r.tax, r.reserve, r.share])
      r.profit = r.cost === null ? null : r.sales - r.cost - r.overhead
    })
    const out = { rows, net, withdrawal, inbound, drop }
    for (const k of Object.keys(rows[0]))
      out[k] = rows.some((r) => r[k] === null) ? null : sum(rows.map((r) => r[k]))
    const { sales, profit } = out
    out.total = profit === null ? null : sales - profit
    out.margin = profit === null || !sales ? null : mul(profit, P, sales)
    out.adFee = adFee
    return out
  }
  if (x.lines && lines.some((l, i) => !blank(l.original) && prices[i] > num(l.original)))
    throw Error('折后价不能超过原价')
  const natural = evaluate(prices, false),
    ad = evaluate(prices, true)
  const out = paid ? ad : natural,
    sales = out.sales
  const before = ad.profit === null ? null : ad.profit + ad.adFee
  const available = before === null ? 0n : BigInt(before) * BigInt(P) - BigInt(sales) * BigInt(target)
  Object.assign(out, {
    scene: paid ? 'ad' : 'natural',
    qty: count,
    target,
    naturalProfit: natural.profit,
    naturalMargin: natural.margin,
    adProfit: ad.profit,
    adMargin: ad.margin,
    adBefore: before,
    adBudget: ad.adFee,
    naturalAffiliate: natural.affiliate,
    adAffiliate: ad.affiliate,
    adShare: sales ? mul(out.adFee, P, sales) : null,
    actualROI: ad.adFee ? mul(sales, 10000, ad.adFee) : null,
    roas: before > 0 ? mul(sales, 10000, before) : null,
    targetROI: available > 0n ? mul(sales, 10000 * P, available) : null,
  })
  if (x.lines) return out
  const sale = prices[0],
    original = m('original')
  Object.assign(out, {
    sale,
    original,
    discount:
      saleFor(original, rate('discount')) === sale ? rate('discount') : discountFor(original, sale),
    paid: sale,
    income: sales,
    purchaseTotal: out.cost,
    cost: costs[0],
    target,
    ceiling: Math.floor((mul(sales, P - target, P, 'floor') - out.overhead) / count),
  })
  if (!quick) {
    function search(t) {
      if (costs[0] === null) return null
      // Expenses are nondecreasing inside each fee tier, even when
      // cent rounding causes profit to dip. Never skip a feasible cent.
      let lo = 1
      for (const end of [...edges(x.platform), 10000001]) {
        while (lo < end) {
          const expense = evaluate([lo]).total
          if (expense <= mul(lo * count, P - t, P, 'floor')) return lo
          if (t === P || expense > mul((end - 1) * count, P - t, P, 'floor')) break
          lo = mul(expense, P, (P - t) * count, 'ceil')
        }
        lo = end
      }
      return null
    }
    out.breakEven = search(0)
    const best = (out.targetPrice = search(target))
    out.maxDiscount =
      best === null || best > original || !original
        ? null
        : P - mul(2 * best - 1, P, 2 * original, 'ceil')
  }
  out.conflict = Object.keys(x.locks || {}).filter((k) => out[k] !== x.locks[k])
  return out
}
export const edges = (p) =>
  p === platforms[0] ? [5000] : p === platforms[1] ? [900, 8000, 10000, 20000] : [7900]
export const fields = {
  cost: '商品进价',
  original: '商品原价',
  discount: '卖家折扣',
  sale: '实际售价',
  paid: '买家商品成交价',
  sales: '商品销售额',
  income: '商品净收入',
  fees: '平台费用',
  total: '预计总成本',
  profit: '预计净利润',
  margin: '净利润率',
  breakEven: '保本售价',
  target: '目标利润率',
  targetPrice: '目标利润售价',
}
export const digits = (k) => (['discount', 'margin', 'target'].includes(k) ? 4 : 2)
export function solve(input, key, raw) {
  // Presence of adAffiliate distinguishes modern input from old fixed-ad snapshots.
  const x = { ...calculationInput, ...input }
  if (!('adAffiliate' in input)) delete x.adAffiliate
  const locks = x.locks || {},
    prev = price(x)
  if (
    prev.idle &&
    !['cost', 'original', 'sale', 'discount', 'target', 'paid', 'sales', 'income'].includes(key)
  )
    return x
  if (key in locks) throw Error('字段已锁定')
  if (key === 'cost' && x.kit?.length) throw Error('请先切回单一采购')
  if (key === 'cost' && raw === '') {
    x.cost = ''
    return x
  }
  const signed = ['profit', 'margin'].includes(key) && raw.startsWith('-')
  const goal = signed ? -num(raw.slice(1), digits(key)) : num(raw, digits(key))
  const setSale = (s) => {
    if ('discount' in locks && !('original' in locks)) {
      if (locks.discount === P && s) throw Error('请先解锁折扣')
      if (locks.discount < P) x.original = fmt(mul(s, P, P - locks.discount))
    } else if (s > num(x.original)) {
      if ('original' in locks) throw Error('售价超过原价，请先解锁原价')
      x.original = fmt(s)
    }
    x.sale = fmt(s)
    if (!s && !('discount' in locks)) {
      x.discount = '0'
      return
    }
    if (!('discount' in locks) || saleFor(num(x.original), locks.discount) !== s)
      x.discount = fmt(Math.max(0, discountFor(num(x.original), s)), 4)
  }
  if (['original', 'discount'].includes(key)) {
    x[key] = raw
    const hold = ['sale', 'paid', 'income', 'sales'].some((k) => k in locks)
    if (hold && key === 'original' && !('discount' in locks)) setSale(prev.sale)
    else if (hold && key === 'discount' && !('original' in locks) && goal < P) {
      x.original = fmt(mul(prev.sale, P, P - goal))
      x.sale = fmt(prev.sale)
    } else x.sale = fmt(saleFor(num(x.original), num(x.discount, 4)))
  } else if (['paid', 'sale'].includes(key)) setSale(goal)
  else if (['sales', 'income'].includes(key)) setSale(mul(goal, 1, prev.qty))
  else if (['cost', 'target'].includes(key)) x[key] = raw
  else if (['breakEven', 'targetPrice'].includes(key)) {
    const at = price({ ...x, sale: fmt(goal) }, true)
    if ('cost' in locks || x.kit?.length) {
      if (key === 'targetPrice' && at.margin != null && at.margin >= 0) x.target = fmt(at.margin, 4)
      else throw Error('请解锁进价或切回单一采购')
    } else {
      x.cost = fmt(key === 'breakEven' ? Math.floor((at.sales - at.overhead) / at.qty) : at.ceiling)
      x.currency = 'BRL'
    }
  } else if (key !== 'fees' && !('cost' in locks) && !x.kit?.length) {
    const cost =
      key === 'total'
        ? goal - prev.overhead
        : prev.sales - prev.overhead - (key === 'margin' ? mul(prev.sales, goal, P) : goal)
    if (cost < 0) throw Error('当前售价无法满足，建议提高售价')
    x.cost = fmt(mul(cost, 1, prev.qty))
    x.currency = 'BRL'
  } else {
    let candidates = []
    const at = (s) => price({ ...x, sale: fmt(s) }, true)[key]
    let lower = 1
    for (const end of [...edges(x.platform), 10000001]) {
      let lo = lower,
        hi = end - 1
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2)
        if (at(mid) >= goal) hi = mid
        else lo = mid + 1
      }
      for (let s = Math.max(lower, lo - 8); s <= Math.min(end - 1, lo + 8); s++)
        if (at(s) === goal) candidates.push(s)
      lower = end
    }
    if (!candidates.length) throw Error('分位无精确解，建议解锁进价或更换目标')
    setSale(candidates.sort((a, b) => Math.abs(a - prev.sale) - Math.abs(b - prev.sale))[0])
  }
  const r = price(x)
  if (r.idle) return x
  if (r[key] !== goal && !r.conflict.length)
    throw Error('分位无精确解，相邻结果 ' + fmt(r[key], digits(key)))
  return x
}
