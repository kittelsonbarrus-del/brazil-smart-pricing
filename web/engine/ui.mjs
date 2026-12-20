import {
  defaults,
  chargesLowFee,
  price,
  fields,
  digits,
  fmt,
  num,
  solve,
  platforms,
  saleFor,
  discountFor,
  edges,
} from './pricing.mjs'
import { download } from './export.mjs'
const $ = (id) => document.getElementById(id)
const offline = !!document.querySelector('[data-pwa]')
const names = ['TikTok Shop', 'Shopee', 'Mercado Livre']
const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const escape = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const cash = (n) => (n == null ? '—' : 'R$ ' + fmt(n))
const base = () => ({
  ...defaults,
  date: day,
  sku: '',
  cost: '',
  ...blankLine(),
  target: '0',
  currency: 'BRL',
  start: day,
  end: day,
  enabled: false,
  percent: '100',
  locks: {},
  inboundCurrency: 'BRL',
  qty: '1',
  scene: 'natural',
  adMode: 'roi',
  fx: '',
  cap: '',
  used: '',
  category: '12',
  categoryMode: 'default',
})
const line = blankLine
const api = async (path, data) => {
  const r = await fetch(
    '/api/' + path,
    data === undefined
      ? {}
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) },
  )
  const v = await r.json()
  if (!r.ok) throw Error(v.error)
  return v
}
let db
async function local(key, value) {
  if (!db)
    db = await new Promise((ok, no) => {
      const r = indexedDB.open('bsp-reference', 1)
      r.onupgradeneeded = () => r.result.createObjectStore('data')
      r.onsuccess = () => ok(r.result)
      r.onerror = () => no(r.error)
    })
  return new Promise((ok, no) => {
    const tx = db.transaction('data', value === undefined ? 'readonly' : 'readwrite'),
      store = tx.objectStore('data')
    const r = value === undefined ? store.get(key) : store.put(value, key)
    tx.oncomplete = () => ok(r.result)
    tx.onabort = () => no(tx.error)
  })
}
import { blankLine, resetDraft, draft, parameters, applyPlan, neutral, migrate } from './workspaces.mjs'
let x,
  lines,
  plans,
  pending,
  records = [],
  tab = 'single',
  persist = Promise.resolve()
const state = async (platform, value) => {
  if (!offline) return api('reference-settings?platform=' + platform, value)
  const saved = await local('v54:' + platform, value)
  return value === undefined && !saved ? await local('settings') : saved
}
function remember() {
  const copy = structuredClone({ x, lines, plans })
  persist = persist.catch(() => {}).then(() => state(copy.x.platform, copy))
  persist.catch((e) => notice('未能保存参数 ' + e.message))
  return persist
}
async function init(platform) {
  await persist
  const saved = await state(platform)
  const data = draft(platform, saved, base, line, day)
  ;({ x, lines, plans } = data)
  if (saved?.x?.platform === platform && !saved.x.draft059) await remember()
  document.title = names[platforms.indexOf(platform)] + ' · 巴西平台计算器'
  document.body.dataset.platform = platform
  tab = 'single'
  pending = null
}
const query = new URL(location.href).searchParams.get('platform')
await init(platforms.includes(query) ? query : platforms[0])
const current = () => (tab === 'order' ? { ...x, lines, locks: {} } : x)
let ready = offline ? '正在缓存' : '桌面版'
function notice(s) {
  $('note').textContent = s
}
function button(text, action, id = '', cls = '') {
  return (
    '<button type="button" data-action="' +
    action +
    '" id="' +
    id +
    '" class="' +
    cls +
    '">' +
    text +
    '</button>'
  )
}
const percentKeys = [
  'affiliate',
  'adAffiliate',
  'tax',
  'returns',
  'withdrawal',
  'percent',
  'promo',
  'category',
  'discount',
  'target',
]
function trimPercent(el, raw) {
  if (raw == null || raw === '') return
  const value = num(raw, 4)
  el.title = fmt(value, 4) + '%'
  el.value = brief(value)
}
function input(k, title, obj = x, prefix = '', type = 'decimal') {
  return (
    '<label>' +
    title +
    '<input id="' +
    prefix +
    k +
    '" data-k="' +
    prefix +
    k +
    '" ' +
    (type === 'decimal' ? 'inputmode="decimal"' : 'type="' + type + '"') +
    ' value="' +
    escape(obj[k]) +
    '"></label>'
  )
}
function select(k, title, choices, obj = x, prefix = '') {
  return (
    '<label>' +
    title +
    '<select id="' +
    prefix +
    k +
    '" data-k="' +
    prefix +
    k +
    '">' +
    Object.entries(choices)
      .map(
        ([v, l]) =>
          '<option value="' +
          v +
          '" ' +
          (String(obj[k]) === v ? 'selected' : '') +
          '>' +
          escape(l) +
          '</option>',
      )
      .join('') +
    '</select></label>'
  )
}
const grid = (s) => '<div class="grid">' + s + '</div>'
const card = (name, body) => '<section><h2>' + name + '</h2>' + body + '</section>'
const currency = { BRL: 'BRL', CNY: 'CNY' }
function scenario() {
  let spec = ''
  if (x.platform === platforms[0]) {
    spec =
      select('sfp', 'SFP 免运服务费', { false: '未参加 · 0%', true: '已参加 · 6% / 件上限 R$50' }) +
      select('relief', '基础佣金', {
        normal: '正常计费',
        new: '新店 60 天免佣 · 0%',
        auto: '自定义免佣比例、日期与额度',
      })
    if (x.relief === 'new') spec += input('start', '开店日（含当日）', x, '', 'date')
    if (x.relief === 'auto')
      spec +=
        select('enabled', '启用自定义减免', { true: '开启', false: '关闭' }) +
        input('start', '开始日', x, '', 'date') +
        input('end', '最后免佣日（含）', x, '', 'date') +
        input('percent', '减免 %') +
        input('cap', '总额度（空为不限）') +
        input('used', '已用（缺失则不减免）')
  } else if (x.platform === platforms[1]) {
    spec =
      select('seller', '卖家主体', {
        cnpj: 'CNPJ',
        cpfLow: 'CPF · 90 天 ≤450 单',
        cpfHigh: 'CPF · 90 天 >450 单 +R$3/件',
      }) + input('promo', '活动加收 %（已含基础免运）')
  } else {
    spec =
      select('listing', '刊登类型', { classic: 'Clássico · 参考 12%', premium: 'Premium · 参考 17%' }) +
      input('category', '实际类目佣金 %') +
      select('logistics', '物流模式', {
        drop: 'Drop-off (Agência) · <R$79 免固定费',
        collect: 'Coleta (Cross-docking) · <R$79 免固定费',
        places: 'Places (Agência Places) · <R$79 免固定费',
        full: 'Full (Fulfillment) · <R$79 免固定费',
        flex: 'Flex (Self-service) · <R$79 收固定费',
        me1: 'ME1 / 自定义运费 · <R$79 收固定费',
      }) +
      (chargesLowFee(x.logistics) ? input('low', '&lt;R$79 固定费 R$/件') : '')
  }
  const note = [
    '2026 · 参考预设，待实单校准。低于 50 收 10% + 4，其余 6% + 6。',
    '已按 2026-10 官方政策校准（含交易费与基础免运、无封顶；CNPJ &lt; R$9 固定费为售价一半；CPF &lt; R$12 为递减规则请以实际后台为准）。低于 80 收 20% + 4.50（CNPJ 低价除外），其余 14%，固定费按 80 / 100 / 200 起分别 16 / 20 / 26。',
    '2026-03-02 官方新规：仅 Flex 与 ME1/自定义运费在 &lt;R$79 收固定费，≥R$79 全免；固定费、类目佣金及卖家包邮运费请以实际后台为准。',
  ][platforms.indexOf(x.platform)]
  const options = Object.fromEntries(plans.map((plan, i) => [i, plan.name]))
  return card(
    names[platforms.indexOf(x.platform)] + ' · 计费规则',
    grid(input('date', '巴西业务日', x, '', 'date') + spec) +
      (x.platform === platforms[0] ? '' : '<div id="ruleResult" aria-live="polite"></div>') +
      '<p>' +
      note +
      '</p>' +
      '<details id="plans"><summary>常用参数方案</summary>' +
      grid(
        '<label>方案名称<input id="planName" maxlength="48" placeholder="轻小件方案"></label>' +
          select('planIndex', '已存方案', options, { planIndex: '0' }),
      ) +
      '<div class="chips">' +
      button('保存当前方案', 'store', 'storePlan') +
      button('载入方案', 'restore', 'restorePlan') +
      button('删除方案', 'delete', 'deletePlan') +
      '</div><small>仅保存当前平台的规则与运营参数，保留现有商品价格和进价。</small></details>',
  )
}
function toggle(key, title, values) {
  return (
    '<fieldset><legend>' +
    title +
    '</legend><div class="switch">' +
    Object.entries(values)
      .map(
        ([v, t]) =>
          '<label><input type="radio" name="' +
          key +
          '" id="' +
          key +
          '-' +
          v +
          '" data-k="' +
          key +
          '" value="' +
          v +
          '" ' +
          (x[key] === v ? 'checked' : '') +
          '><span>' +
          t +
          '</span></label>',
      )
      .join('') +
    '</div></fieldset>'
  )
}
function variables() {
  return card(
    '运营变量 <small>默认税 1.4% / 提现 0.4% / 退货 2%，其余为 0 · 均可按需修改</small>',
    toggle('scene', '当前核算场景', { natural: '自然出单', ad: '广告投流出单' }) +
      grid(
        input('affiliate', '普通达人佣金 %<small>自然流量出单给达人的比例</small>') +
          input('adAffiliate', '广告达人佣金 %<small>投流广告出单给达人的比例</small>'),
      ) +
      toggle('adMode', '广告投放计算方式', { roi: '按广告 ROI 算', fixed: '按单单广告费 R$ 算' }) +
      grid(
        (x.adMode === 'roi'
          ? input('roi', '广告 ROI · 空或 0 不投流')
          : input('ads', '每单固定广告费 R$')) + '<div class="hint" id="equivalent"></div>',
      ) +
      '<h3>成本与费率</h3>' +
      grid(
        input('fx', '1 CNY = BRL') +
          input('inbound', '头程运费') +
          select('inboundCurrency', '头程币种', currency) +
          select('inboundMode', '头程计费', { piece: '按件', order: '按单' }) +
          Object.entries({
            tax: '巴西综合税 %',
            withdrawal: '正向净结算提现 %',
            returns: '退货预提 %',
            pack: '包材 / 件',
            label: '贴标 / 件',
            storage: '仓储 / 件',
            shipping: '卖家实付净运费 / 单',
          })
            .map(([k, t]) => input(k, t))
            .join(''),
      ) +
      '<p>按销售件数计件。净结算扣平台费用、达人与卖家净运费，非正数免提现费。</p>',
  )
}
function purchase(obj, prefix) {
  const kit = obj.kit || []
  return (
    (kit.length
      ? kit
          .map((p, i) =>
            grid(
              input('cost', '组成单价', p, prefix + 'kit.' + i + '.') +
                input('units', '每套数量', p, prefix + 'kit.' + i + '.') +
                select('currency', '币种', currency, p, prefix + 'kit.' + i + '.') +
                button('移除组成', 'removePart:' + prefix + ':' + i),
            ),
          )
          .join('')
      : (prefix ? input('cost', '进价', obj, prefix) : '') +
        select('currency', '进价币种', currency, obj, prefix)) +
    button(kit.length ? '添加组成' : '混合组合采购', 'kit:' + prefix, prefix + 'kit') +
    (kit.length ? button('改回单项', 'resetKit:' + prefix) : '')
  )
}
const core = ['cost', 'original', 'discount', 'sale', 'target']
const hints = {
  cost: '单件采购成本',
  original: '划线价 / 吊牌价',
  discount: '原价到实售价的折扣',
  sale: '买家实付单价 / 决定平台费率台阶',
  target: '期望净利率，用于算目标售价和目标 ROI',
}
const brief = (n) =>
  n == null ? '—' : fmt(Math.sign(n) * Math.floor((Math.abs(n) + 50) / 100)).replace(/\.?0+$/, '')
const percent = (n) => (n == null ? '—' : '<span title="' + fmt(n, 4) + '%">' + brief(n) + '%</span>')
function field(k) {
  const locked = k in x.locks
  return (
    '<div class="field ' +
    k +
    '"><label for="v-' +
    k +
    '">' +
    fields[k] +
    (digits(k) === 4 ? ' %' : k === 'cost' && !x.kit ? ' ' + x.currency : ' R$') +
    '</label>' +
    '<div class="pair"><input inputmode="decimal" data-field="' +
    k +
    '" id="v-' +
    k +
    '" ' +
    (locked || (k === 'cost' && x.kit) ? 'readonly' : '') +
    '>' +
    button(locked ? '解锁' : '锁定', 'lock:' + k, 'lock-' + k, locked ? 'active' : '') +
    '</div>' +
    (hints[k] ? '<small>' + hints[k] + '</small>' : '') +
    '</div>'
  )
}
function delivery() {
  return (
    '<div class="delivery"><b>仓库代发费</b> · 续件填 0 只收首件费' +
    grid(input('drop', '一件代发 · 首件 R$/单') + input('extra', '每加一件 · 续件 R$/件')) +
    '</div>'
  )
}
function single() {
  const qty = '<div class="field">' + input('qty', '单单件数') + '<small>同款商品一单买几件</small></div>'
  return card(
    '单品定价 <small>金额 BRL · 售价按件，利润按单</small>',
    '<div class="inputs">' +
      field('cost') +
      qty +
      field('original') +
      field('discount') +
      field('sale') +
      field('target') +
      '</div>' +
      delivery() +
      '<div class="extras">' +
      purchase(x, '') +
      input('sku', 'SKU', x, '', 'text') +
      '</div><div id="conflict"></div>' +
      '<details id="advanced"><summary>展开高级 14 字段全锁模式</summary><p>上方 5 个可锁定字段和下方 9 项联动。成交价按件，销售额和净收入按单。</p><div class="inputs">' +
      Object.keys(fields)
        .filter((k) => !core.includes(k))
        .map(field)
        .join('') +
      '</div><p id="precision"></p></details>',
  )
}
function order() {
  return card(
    '多品合单 <small>买家一单买多个不同 SKU 时分摊费用用</small>',
    grid(
      input('target', '目标利润率 %') +
        select('allocation', '共同费用分摊', { sales: '按销售额', quantity: '按数量' }),
    ) +
      delivery() +
      lines
        .map((l, i) => {
          const p = 'lines.' + i + '.'
          return (
            '<article><h3>商品 ' +
            (i + 1) +
            '</h3>' +
            grid(
              input('sku', 'SKU', l, p, 'text') +
                input('qty', '数量', l, p) +
                input('original', '原价', l, p) +
                input('discount', '折扣 %', l, p) +
                input('sale', '折后价', l, p) +
                purchase(l, p),
            ) +
            (lines.length > 1 ? button('移除商品', 'remove:' + i) : '') +
            '</article>'
          )
        })
        .join('') +
      button('添加商品', 'add', 'add'),
  )
}
function summary(r) {
  const indicators = [
    ['tax', '税率'],
    ['withdrawal', '提现费率'],
    ['returns', '退货预提'],
  ]
  $('variableSummary').textContent = indicators
    .map(([key, label]) => label + ' ' + (x[key] || '0') + '%')
    .join(' · ')

  if ($('ruleResult')) {
    const ml = x.platform === platforms[2]
    const lowPrice = tab === 'single' ? r.sale < 7900 : lines.some((l) => num(l.sale) < 7900)
    let hint = ''
    if (ml) {
      if (!r.idle && !lowPrice) hint = '售价 ≥ R$79，全部物流固定费 R$0'
      else if (!chargesLowFee(x.logistics)) hint = '当前物流模式 <R$79 免收固定费 R$0'
      else
        hint = num(x.low) ? '低价固定费按手填金额逐件收取' : '请按后台填写低价固定费，默认 0 不代表免收'
    } else if (
      x.seller !== 'cnpj' &&
      !r.idle &&
      (tab === 'single' ? r.sale < 1200 : lines.some((l) => num(l.sale) < 1200))
    ) {
      hint = 'CPF 低价递减金额待核，以下按常规费档估算'
    }
    const amounts = r.idle
      ? ''
      : (tab === 'single' ? '售价 ' + cash(r.sale) + ' · ' : '合单合计 · ') +
        '佣金 ' +
        cash(r.commission) +
        ' · 固定费 ' +
        cash(r.fixed)
    $('ruleResult').textContent = [hint, amounts].filter(Boolean).join('\n')
  }
  const expanded = $('feeRows')?.open
  const metrics = [
    ['预计净利润', cash(r.profit)],
    ['实际净利率', percent(r.margin)],
    ['预计总成本', cash(r.total)],
    ['平台总扣费', cash(r.fees)],
  ]
  $('metrics').innerHTML = metrics
    .map(([k, v]) => '<div>' + k + '<strong>' + v + '</strong></div>')
    .join('')
  if (r.idle) {
    $('detail').replaceChildren()
    $('equivalent').textContent = '待输入售价'
    if (tab === 'single') {
      for (const k in fields) {
        const el = $('v-' + k)
        if (el !== document.activeElement)
          el.value = core.includes(k) ? (digits(k) === 4 ? brief(r[k]) : (x[k] ?? '')) : ''
        el.title = digits(k) === 4 && r[k] != null ? fmt(r[k], 4) + '%' : ''
      }
      $('conflict').replaceChildren()
      $('precision').textContent = '输入售价后可反算'
    }
    return
  }
  const labels = {
    commission: '基础佣金',
    fixed: '固定费',
    sfp: 'SFP',
    promotion: '活动费',
    affiliate: '达人佣金',
    withdrawal: '提现费',
    tax: '税',
    reserve: '退货预提',
    inbound: '头程',
    drop: '代发',
    adFee: '广告费',
    net: '提现前净结算',
  }
  const detail = {
    ...r,
    procurement: r.purchaseTotal ?? r.cost,
    shipping: num(x.shipping),
    misc: (num(x.pack) + num(x.storage) + num(x.label)) * r.qty,
  }
  const fees = Object.entries({
    ...labels,
    procurement: '采购合计',
    shipping: '实付净运费',
    misc: '包装、贴标与仓储',
  })
    .map(([k, t]) => '<div>' + t + '<b id="out-' + k + '">' + cash(detail[k]) + '</b></div>')
    .join('')
  let html = ''
  if (tab === 'single') {
    for (const k in fields) {
      const el = $('v-' + k)
      const v = r[k]
      if (document.activeElement !== el)
        el.value = k === 'cost' && !x.kit ? x.cost : v === null ? '' : digits(k) === 4 ? brief(v) : fmt(v)
      if (digits(k) === 4) el.title = v === null ? '' : fmt(v, 4) + '%'
    }
    $('precision').innerHTML =
      ['discount', 'margin', 'target']
        .map((k) => fields[k] + ' ' + (r[k] == null ? '—' : fmt(r[k], 4) + '%'))
        .join(' · ') +
      ' · 最大折扣 ' +
      percent(r.maxDiscount)
    $('conflict').innerHTML =
      (r.conflict.length ? '锁定值冲突，请选择建议操作 ' : '') +
      r.conflict.map((k) => button('解锁 ' + fields[k], 'unlock:' + k, 'unlock-' + k)).join('')
    const bottom = [
      ['保本售价', cash(r.breakEven), '不亏本最低卖价'],
      ['目标利润售价', cash(r.targetPrice), '达目标利润率应卖价'],
      ['最高采购上限', r.ceiling < 0 ? '当前目标不可达' : cash(r.ceiling), '按当前售价最多能拿多贵的货'],
    ]
    html = card(
      '定价底线 <small>每件</small>',
      '<div class="floor">' +
        bottom
          .map(([t, v, h]) => '<div>' + t + '<b>' + v + '</b><small>' + h + '</small></div>')
          .join('') +
        '</div>',
    )
  } else
    html = card(
      '共同费用分摊',
      r.rows
        .map(
          (v, i) =>
            '<p>商品 ' + (i + 1) + ' · 分摊 ' + cash(v.share) + ' · 利润 ' + cash(v.profit) + '</p>',
        )
        .join(''),
    )
  const roi = (v, fallback) =>
    v == null
      ? r.adBefore === null
        ? '待补进价'
        : fallback
      : '<span title="' + fmt(v, 4) + '">' + brief(v) + '</span>'
  $('equivalent').innerHTML =
    x.adMode === 'fixed'
      ? '等效实际 ROI<b>' + roi(r.actualROI, '—') + '</b>'
      : '投流时每单广告费<b>' + cash(r.adBudget) + '</b>'
  const pair = (name, value, sub = '', cls = '') =>
    '<div class="' + cls + '">' + name + '<b>' + value + '</b><small>' + sub + '</small></div>'
  html += card(
    '投流与场景对比 <small>本单 ' +
      r.qty +
      ' 件 · ' +
      (r.scene === 'ad' ? '广告投流出单' : '自然出单') +
      '</small>',
    '<div class="comparison">' +
      pair(
        '自然出单净利',
        cash(r.naturalProfit),
        percent(r.naturalMargin),
        r.scene === 'natural' ? 'chosen' : '',
      ) +
      pair('广告投流出单净利', cash(r.adProfit), percent(r.adMargin), r.scene === 'ad' ? 'chosen' : '') +
      pair('当前广告费', cash(r.adFee), '占比 ' + percent(r.adShare)) +
      pair('保本 ROI', roi(r.roas, '不可投流')) +
      pair('达目标利润最低 ROI', roi(r.targetROI, '当前价无法达标')) +
      pair('投流前净利润', cash(r.adBefore)) +
      '</div>',
  )
  html +=
    '<details id="feeRows" ' +
    (expanded ? 'open' : '') +
    '><summary>逐项费用明细 · 销售额 ' +
    cash(r.sales) +
    '</summary><p>平台总扣费含基础佣金、固定费、SFP、活动及达人。其他经营支出另列。已减免 ' +
    cash(r.saving) +
    '。</p>' +
    grid(fees) +
    '</details>'
  if (tab === 'single')
    html += button('三平台与阶梯对比', 'compare', 'compare') + '<div id="comparison"></div>'
  $('detail').innerHTML = html
}
function update(changed = true) {
  try {
    const r = price(current())
    summary(r)
    $('save').disabled = !!r.idle || !!r.conflict?.length
    notice(
      r.idle
        ? ''
        : r.conflict?.length
          ? '锁定值冲突，请按建议解锁'
          : r.cost === null
            ? '进价未齐，利润保持空值。'
            : '',
    )
    if (!r.conflict?.length && changed) remember()
  } catch (e) {
    notice(e.message)
    $('equivalent').textContent = '请检查输入'
    $('metrics').replaceChildren()
    $('detail').replaceChildren()
    $('save').disabled = true
  }
}
async function render() {
  const expanded = $('advanced')?.open,
    showFees = $('feeRows')?.open
  const nav = names
    .map((n, i) =>
      button(
        n,
        'platform:' + platforms[i],
        'open-' + platforms[i],
        x.platform === platforms[i] ? 'active' : '',
      ),
    )
    .join('')
  $('root').innerHTML =
    '<header><div class="brand"><img alt="" width="36" height="36" src="' +
    new URL('./brand.png', import.meta.url).href +
    '"><strong>巴西平台计算器</strong> <small>P05.9 · <span id="ready">' +
    ready +
    '</span></small></div>' +
    '<nav aria-label="选择平台">' +
    nav +
    '</nav><div class="tools">' +
    button('三平台比价', 'tab:compare', 'nav-compare', tab === 'compare' ? 'active' : '') +
    button('历史导出', 'tab:history', 'nav-history', tab === 'history' ? 'active' : '') +
    '</div></header>' +
    '<div class="tabs">' +
    button('单品定价', 'tab:single', 'nav-single', tab === 'single' ? 'active' : '') +
    button('多品合单', 'tab:order', 'nav-order', tab === 'order' ? 'active' : '') +
    (['single', 'order'].includes(tab) ? button('重置默认', 'zero', 'zero') : '') +
    (offline ? '' : button('独立新窗口打开 ↗', 'window', 'newWindow')) +
    '</div><div id="note" role="status"></div><div id="body"></div>'
  if (tab === 'compare') {
    $('body').innerHTML = card(
      '三平台比价',
      '<p>按当前单品的售价、采购成本与汇率，分别套用各窗口的运营参数和平台规则。</p><div id="comparison"></div>',
    )
    await compareAll()
    return
  }
  if (tab === 'history') {
    records = neutral(offline ? (await local('records')) || [] : await api('reference'))
    $('body').innerHTML = card(
      '历史记录 · ' + records.length,
      button('导出 CSV', 'csv', 'csv') +
        button('导出 XLSX', 'xlsx', 'xlsx') +
        records
          .map(
            ({ input: v, result: r }, i) =>
              '<article>' +
              escape(v.date) +
              ' · ' +
              names[platforms.indexOf(v.platform)] +
              ' · ' +
              escape(v.sku) +
              ' ' +
              (v.lines ? '整单' : '单品') +
              '<h3>预计利润 ' +
              cash(r.profit) +
              '</h3>' +
              button('载入副本', 'load:' + i) +
              '<details><summary>当时的变量与结果</summary><pre>' +
              escape(JSON.stringify({ v, r }, null, 2)) +
              '</pre></details></article>',
          )
          .join(''),
    )
    return
  }
  $('body').innerHTML =
    '<div class="layout"><div id="prices"><div id="variableSummary"></div><div id="metrics"></div>' +
    (tab === 'single' ? single() : order()) +
    '<div id="detail"></div>' +
    button('保存测算快照', 'save', 'save', 'active') +
    '</div><aside>' +
    scenario() +
    variables() +
    '</aside></div>'
  update(false)
  for (const el of document.querySelectorAll('input[data-k]')) {
    const parts = el.dataset.k.split('.'),
      key = parts.pop()
    if (percentKeys.includes(key)) trimPercent(el, object(parts.join('.'))[key])
  }
  if (expanded && $('advanced')) $('advanced').open = true
  if (showFees && $('feeRows')) $('feeRows').open = true
}
function object(path) {
  const parts = path.split('.').filter(Boolean)
  return parts.reduce((o, k) => o[k], parts[0] === 'lines' ? { lines } : x)
}
async function change(el) {
  const key = el.dataset.k,
    field = el.dataset.field,
    v = el.value.trim()
  if (field) {
    const prev = structuredClone(x)
    const candidate = solve(x, field, v)
    if (candidate.currency !== x.currency && $('currency')) $('currency').value = candidate.currency
    pending = { prev, field, v }
    x = candidate
    el.blur()
    update()
    if (!price(x).conflict.length) pending = null
    return
  }
  if (!key || key === 'planIndex') return
  const path = key.split('.'),
    k = path.pop(),
    o = object(path.join('.'))
  o[k] = ['enabled', 'sfp'].includes(k) ? v === 'true' : v
  if (['extra', 'drop'].includes(k)) x.warehouse = 'first'
  if (k === 'date' && !v) {
    x.date = day
    el.value = day
  }
  if (k === 'listing') x.category = v === 'classic' ? '12' : '17'
  if (path.length && ['sale', 'discount', 'original'].includes(k)) {
    if (k === 'sale') {
      if (num(v) > num(o.original)) o.original = v
      o.discount = num(v) ? fmt(discountFor(num(o.original), num(v)), 4) : '0'
    } else o.sale = fmt(saleFor(num(o.original), num(o.discount, 4)))
    for (const f of ['original', 'sale', 'discount']) $(path.join('.') + '.' + f).value = o[f]
  }
  if (percentKeys.includes(k)) trimPercent(el, o[k])
  if (k === 'sale' && path.length) trimPercent($(path.join('.') + '.discount'), o.discount)
  if (el.tagName === 'SELECT' || el.type === 'radio') {
    await render()
    if (!$('save').disabled || price(current()).idle) await remember()
    return
  }
  update()
}
async function compareAll() {
  await persist
  const src = x
  const output = $('comparison')
  const rows = await Promise.all(
    platforms.map(async (p, i) => {
      const other = draft(p, await state(p), base, line, day).x
      const { original, sale, discount, cost, currency, kit, fx, qty } = src
      const r = price({ ...other, original, sale, discount, cost, currency, kit, fx, qty, locks: {} })
      return (
        '<article><h3>' +
        names[i] +
        '</h3>售价 ' +
        cash(r.sale) +
        ' · 平台费用 ' +
        cash(r.fees) +
        ' · 利润 ' +
        cash(r.profit) +
        ' · 目标价 ' +
        cash(r.targetPrice) +
        '</article>'
      )
    }),
  )
  output.innerHTML = rows.join('')
}
async function action(command) {
  const [cmd, k, j] = command.split(':')
  if (cmd === 'zero') {
    ;({ x, lines, plans } = resetDraft(x.platform, base, day, plans))
    pending = null
    await remember()
    await render()
    scrollTo(0, 0)
    return
  }
  if (cmd === 'window') {
    const url = new URL(location.href)
    url.search = '?platform=' + x.platform
    const win = window.open(
      'about:blank',
      '_blank',
      'popup,width=1100,height=860,resizable=yes,scrollbars=yes',
    )
    if (!win) throw Error('请允许浏览器打开新窗口')
    win.opener = null
    await persist
    win.location.replace(url.href)
    return
  }
  if (cmd === 'platform') {
    await init(k)
    history.pushState({}, '', '?platform=' + k)
    await render()
    scrollTo(0, 0)
    return
  }
  if (cmd === 'tab') {
    if (pending) x = pending.prev
    pending = null
    tab = k
    await render()
    scrollTo(0, 0)
    return
  }
  if (cmd === 'save') {
    if ($('save').disabled) return
    $('save').disabled = true
    try {
      const v = structuredClone(current()),
        r = price(v)
      if (r.conflict?.length) throw Error('请先解决锁冲突')
      if (offline)
        await new Promise((ok, no) => {
          const tx = db.transaction('data', 'readwrite'),
            store = tx.objectStore('data'),
            req = store.get('records')
          req.onsuccess = () =>
            store.put([{ input: v, result: r, version: 'P05.9' }, ...(req.result || [])], 'records')
          tx.oncomplete = () => ok()
          tx.onabort = () => no(tx.error)
        })
      else {
        const check = await api('preview', v)
        const equal = (a, b) =>
          a === b ||
          (a !== null &&
            b !== null &&
            typeof a === 'object' &&
            typeof b === 'object' &&
            Object.keys(a).length === Object.keys(b).length &&
            Object.keys(a).every((key) => equal(a[key], b[key])))
        if (!equal(r, check)) throw Error('本机双端复核存在差异，未写入历史。请检查输入。')
        await api('reference', v)
      }
      await remember()
      notice('已保存测算快照')
      return
    } finally {
      if ($('save')) $('save').disabled = false
    }
  }
  if (['store', 'restore', 'delete'].includes(cmd)) {
    const index = Number($('planIndex').value)
    if (cmd === 'store') {
      if ($('save').disabled && !price(current()).idle) throw Error('请先修正当前输入')
      const name = $('planName').value.trim()
      if (!name) throw Error('请输入方案名称')
      if (plans.some((p) => p.name === name)) throw Error('该名称已存在，请另取名称')
      plans.push({ name, params: parameters(x) })
    } else {
      if (!plans[index]) throw Error('暂无可用方案')
      if (cmd === 'restore') {
        x = applyPlan(x, plans[index])
        pending = null
      } else if (confirm('确认删除方案「' + plans[index].name + '」？')) plans.splice(index, 1)
      else return
    }
    await remember()
    await render()
    $('plans').open = true
    notice({ store: '已保存当前方案', delete: '已删除方案', restore: '已载入方案' }[cmd])
    return
  }
  if (cmd === 'load') {
    const v = structuredClone(records[+k].input)
    await init(v.platform)
    history.pushState({}, '', '?platform=' + v.platform)
    tab = v.lines ? 'order' : 'single'
    if (v.lines) lines = v.lines
    delete v.lines
    x = { ...base(), ...migrate(v), draft057: true, draft058: true, draft059: true }
  }
  if (cmd === 'csv' || cmd === 'xlsx') {
    download(records, cmd)
    return
  }
  if (cmd === 'lock' || cmd === 'unlock') {
    if (k in x.locks) {
      delete x.locks[k]
      if (pending) {
        const old = { ...pending.prev, locks: { ...x.locks } }
        x = solve(old, pending.field, pending.v)
        if (!price(x).conflict.length) pending = null
      }
    } else {
      const value = price(x)[k]
      if (value == null) throw Error('该字段为空，暂不可锁定')
      x.locks[k] = value
    }
  }
  if (cmd === 'add') lines.push(line())
  if (cmd === 'remove') lines.splice(+k, 1)
  if (cmd === 'kit') {
    const o = object(k)
    if (!o.kit) o.kit = [{ cost: o.cost, units: '1', currency: o.currency }]
    o.kit.push({ cost: '', units: '1', currency: 'BRL' })
  }
  if (cmd === 'removePart') {
    const o = object(k)
    o.kit.splice(+j, 1)
    if (!o.kit.length) delete o.kit
  }
  if (cmd === 'resetKit') delete object(k).kit
  if (cmd === 'compare') {
    await compareAll()
    $('comparison').innerHTML +=
      '<small>以下为当前平台售价阶梯与预计利润</small>' +
      edges(x.platform)
        .map(
          (e) =>
            '<p>' +
            [-1, 0, 1]
              .map((d) => fmt(e + d) + ' → ' + cash(price({ ...x, sale: fmt(e + d) }, true).profit))
              .join(' / ') +
            '</p>',
        )
        .join('')
    return
  }
  await render()
  if ($('save') && (!$('save').disabled || price(current()).idle)) await remember()
}
$('root').addEventListener('input', (e) => {
  const el = e.target
  if (el.dataset.field && core.includes(el.dataset.field) && !el.readOnly) {
    try {
      const preview = price(solve(x, el.dataset.field, el.value.trim()))
      summary(preview)
      notice('')
    } catch {
      /* Validate completed input on change. */
    }
    return
  }
  if (
    el.tagName === 'INPUT' &&
    el.inputMode === 'decimal' &&
    el.dataset.k &&
    !el.dataset.k.includes('.')
  ) {
    if (['extra', 'drop'].includes(el.dataset.k)) x.warehouse = 'first'
    x[el.dataset.k] = el.value.trim()
    try {
      summary(price(current()))
      notice('')
    } catch (err) {
      notice(err.message)
    }
  }
})
$('root').addEventListener('change', async (e) => {
  try {
    await change(e.target)
  } catch (err) {
    update()
    notice(err.message)
  }
})
$('root').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-action]')
  if (b) action(b.dataset.action).catch((err) => notice(err.message))
})
$('root').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur()
})
await render()
if (offline) {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then(() => navigator.serviceWorker.ready)
      .then(() => {
        ready = '离线就绪'
        $('ready').textContent = ready
      })
      .catch((e) => notice('离线缓存未完成 ' + e.message))
  } else notice('当前环境无法离线缓存，请通过 HTTPS 打开')
}

window.addEventListener('popstate', async () => {
  const p = new URL(location.href).searchParams.get('platform')
  await init(platforms.includes(p) ? p : platforms[0])
  await render()
})
