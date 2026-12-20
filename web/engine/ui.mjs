import {
  defaults,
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
  sale: '80',
  currency: 'BRL',
  low: '2',
  sfp: false,
  start: day,
  end: day,
  enabled: false,
  percent: '100',
  locks: {},
  inboundCurrency: 'BRL',
  inbound: '0',
  drop: '0',
  extra: '0',
  ads: '0',
  shipping: '0',
  pack: '0',
  storage: '0',
  label: '0',
  fx: '',
  cap: '',
  used: '',
  category: '12',
  categoryMode: 'default',
  lowMode: 'old',
})
const line = () => ({
  qty: '1',
  sale: '80',
  original: '100',
  discount: '20',
  sku: '',
  cost: '',
  currency: 'BRL',
})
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
import { draft, parameters, applyPlan, neutral } from './workspaces.mjs'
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
  const data = draft(platform, await state(platform), base, line, day)
  ;({ x, lines, plans } = data)
  document.title = names[platforms.indexOf(platform)] + ' · Brazil Smart Pricing'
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
      select('listing', '刊登类型', { classic: 'Clássico · 12%', premium: 'Premium · 17%' }) +
      input('category', x.listing === 'classic' ? '类目 %（常用 10–14）' : '类目 %（常用 15–19）') +
      select('logistics', '非 Full 物流', {
        drop: 'Drop-off (Agência)',
        collect: 'Coleta',
        label: '第三方平台标签',
        manual: '手填净运费',
      }) +
      (x.logistics === 'manual'
        ? ''
        : button(
            '填入参考运费 R$' + { drop: '4', collect: '6', label: '7' }[x.logistics],
            'freight',
            'freight',
          )) +
      select('lowMode', '低于 R$79 固定费', { old: '参考 R$2 · 待校准', manual: '手填实报金额' }) +
      (x.lowMode === 'manual' ? input('low', '实报 R$/件') : '')
  }
  const note = [
    '2026 · 参考预设，待实单校准。低于 50 收 10% + 4，其余 6% + 6。',
    '2026 公开参考档，待实单校准。低于 80 收 20% + 4.50，其余 14%，固定费按 80 / 100 / 200 起分别 16 / 20 / 26。',
    '2026 公开参考档，待类目/实单校准。满 79 固定费为 0。各模式净运费按下方实填。',
  ][platforms.indexOf(x.platform)]
  const options = Object.fromEntries(plans.map((plan, i) => [i, plan.name]))
  return card(
    names[platforms.indexOf(x.platform)] + ' · 计费规则',
    grid(input('date', '巴西业务日', x, '', 'date') + spec) +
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
function variables() {
  const quick = ['已含代发 R$0', '按单 R$3.00', '按单 R$3.30', '按单 R$3.50', '首件 R$3 + 续件 R$1']
  return card(
    '运营变量 <small>常用默认值 · 均可按需修改或清零</small>',
    grid(
      input('fx', '1 CNY = BRL') +
        input('inbound', '头程运费') +
        select('inboundCurrency', '头程币种', currency) +
        select('inboundMode', '头程计费', { piece: '按件', order: '按单' }) +
        select('warehouse', '仓库代发', {
          free: '已含代发 / 免扣',
          order: '按单固定',
          piece: '按件固定',
          first: '首件＋续件',
        }) +
        (x.warehouse === 'free' ? '' : input('drop', x.warehouse === 'first' ? '首件 R$' : '代发 R$')) +
        (x.warehouse === 'first' ? input('extra', '续件 R$') : ''),
    ) +
      '<div class="chips">' +
      quick.map((s, i) => button(s, 'quick:' + i, 'quick' + i)).join('') +
      '</div>' +
      grid(
        Object.entries({
          tax: '巴西综合税 %',
          withdrawal: '正向净结算提现 %',
          returns: '退货预提 %',
          affiliate: '达人佣金 %',
          ads: '广告 / 单',
          pack: '包材 / 件',
          label: '贴标 / 件',
          storage: '仓储 / 件',
          shipping: '卖家实付净运费 / 单',
        })
          .map(([k, t]) => input(k, t))
          .join(''),
      ) +
      '<p>金额默认 BRL。按销售件数计件。前置金额替代同项模板费用。净结算扣平台费用、达人与净运费，非正数免提现费。</p>',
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
function single() {
  return card(
    '商品定价',
    grid(input('sku', 'SKU', x, '', 'text') + purchase(x, '')) +
      '<p>点锁定保留数值。编辑后按回车或离开输入框。百分比显示四位小数。</p><div class="grid">' +
      Object.entries(fields)
        .map(([k, t]) => {
          const locked = k in x.locks
          return (
            '<div><label for="v-' +
            k +
            '">' +
            t +
            (digits(k) === 4 ? ' %' : k === 'cost' && !x.kit ? ' ' + x.currency : ' R$') +
            '</label><div class="pair"><input inputmode="decimal" data-field="' +
            k +
            '" id="v-' +
            k +
            '" ' +
            (locked || (k === 'cost' && x.kit) ? 'readonly' : '') +
            '>' +
            button(locked ? '解锁' : '锁定', 'lock:' + k, 'lock-' + k, locked ? 'active' : '') +
            '</div></div>'
          )
        })
        .join('') +
      '</div><div id="conflict"></div>',
  )
}
function order() {
  return card(
    '整单利润',
    select('allocation', '共同费用分摊', { sales: '按销售额', quantity: '按数量' }) +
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
  const metrics = [
    ['预计净利润', cash(r.profit)],
    ['净利润率', r.margin == null ? '—' : fmt(r.margin, 4) + '%'],
    ['预计总成本', cash(r.total)],
    ['销售收入', cash(r.sales)],
  ]
  $('metrics').innerHTML = metrics
    .map(([k, v]) => '<div>' + k + '<strong>' + v + '</strong></div>')
    .join('')
  const labels = {
    fees: '平台与达人小计',
    cost: '采购成本',
    commission: '基础佣金',
    saving: '已减免（不扣）',
    fixed: '固定费',
    sfp: 'SFP',
    promotion: '活动费',
    affiliate: '达人',
    tax: '综合税',
    reserve: '退货预提',
    withdrawal: '提现',
    inbound: '头程',
    drop: '代发',
    net: '提现前净结算',
    share: '共同费用合计',
  }
  let html = grid(
    Object.entries(labels)
      .map(([k, t]) => '<div>' + t + '<b id="out-' + k + '">' + cash(r[k]) + '</b></div>')
      .join(''),
  )
  if (tab === 'order')
    html += r.rows
      .map(
        (v, i) => '<p>商品 ' + (i + 1) + '　分摊 ' + cash(v.share) + '　利润 ' + cash(v.profit) + '</p>',
      )
      .join('')
  else {
    for (const k in fields) {
      const el = $('v-' + k)
      if (document.activeElement !== el)
        el.value = k === 'cost' && !x.kit ? x.cost : r[k] === null ? '' : fmt(r[k], digits(k))
    }
    html +=
      '<p>最高允许采购成本 ' +
      (r.ceiling < 0 ? '当前目标不可达' : cash(r.ceiling)) +
      ' · 最大折扣 ' +
      (r.maxDiscount == null ? '—' : fmt(r.maxDiscount, 4) + '%') +
      ' · 保本 ROAS ' +
      (r.roas == null ? '—' : fmt(r.roas, 4)) +
      '</p>' +
      button('三平台与阶梯对比', 'compare', 'compare') +
      '<div id="comparison"></div>'
    $('conflict').innerHTML =
      (r.conflict.length ? '锁定值冲突，请选择建议操作 ' : '') +
      r.conflict.map((k) => button('解锁 ' + fields[k], 'unlock:' + k, 'unlock-' + k)).join('')
  }
  $('detail').innerHTML = html
}
function update(changed = true) {
  try {
    const r = price(current())
    summary(r)
    $('save').disabled = !!r.conflict?.length
    notice(
      r.conflict?.length ? '锁定值冲突，请按建议解锁' : r.cost === null ? '进价未齐，利润保持空值。' : '',
    )
    if (!r.conflict?.length && changed) remember()
  } catch (e) {
    notice(e.message)
    $('metrics').replaceChildren()
    $('detail').replaceChildren()
    $('save').disabled = true
  }
}
async function render() {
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
    '<header><div class="brand"><strong>Brazil Smart Pricing</strong> <small>P05.4 · <span id="ready">' +
    ready +
    '</span></small></div>' +
    '<nav aria-label="选择平台">' +
    nav +
    '</nav><div class="tools">' +
    button('三平台比价', 'tab:compare', 'nav-compare', tab === 'compare' ? 'active' : '') +
    button('历史导出', 'tab:history', 'nav-history', tab === 'history' ? 'active' : '') +
    '</div></header>' +
    '<div class="tabs">' +
    button('商品定价', 'tab:single', 'nav-single', tab === 'single' ? 'active' : '') +
    button('整单利润', 'tab:order', 'nav-order', tab === 'order' ? 'active' : '') +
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
    '<div id="metrics"></div><button id="jump" data-action="jump">跳至价格与成本 ↓</button><div class="layout"><div>' +
    scenario() +
    variables() +
    '</div><div id="prices">' +
    (tab === 'single' ? single() : order()) +
    card('费用与测算', '<div id="detail"></div>') +
    button('保存测算快照', 'save', 'save', 'active') +
    '</div></div>'
  update(false)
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
  if (k === 'date' && !v) {
    x.date = day
    el.value = day
  }
  if (k === 'listing') x.category = v === 'classic' ? '12' : '17'
  if (k === 'lowMode' && v === 'old') x.low = '2'
  if (path.length && ['sale', 'discount', 'original'].includes(k)) {
    if (k === 'sale') o.discount = fmt(discountFor(num(o.original), num(v)), 4)
    else o.sale = fmt(saleFor(num(o.original), num(o.discount, 4)))
    for (const f of ['sale', 'discount']) $(path.join('.') + '.' + f).value = o[f]
  }
  if (el.tagName === 'SELECT') {
    await render()
    if (!$('save').disabled) await remember()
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
      const { original, sale, discount, cost, currency, kit, fx } = src
      const r = price({ ...other, original, sale, discount, cost, currency, kit, fx, locks: {} })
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
            store.put([{ input: v, result: r, version: 'P05.4' }, ...(req.result || [])], 'records')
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
      if ($('save').disabled) throw Error('请先修正当前输入')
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
    x = { ...base(), ...v }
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
  if (cmd === 'jump') {
    $('prices').scrollIntoView({ block: 'start' })
    return
  }
  if (cmd === 'freight') x.shipping = { drop: '4', collect: '6', label: '7' }[x.logistics]
  if (cmd === 'quick')
    [x.warehouse, x.drop, x.extra] = [
      ['free', '0', '0'],
      ['order', '3.00', '0'],
      ['order', '3.30', '0'],
      ['order', '3.50', '0'],
      ['first', '3', '1'],
    ][k]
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
  if ($('save') && !$('save').disabled) await remember()
}
$('root').addEventListener('input', (e) => {
  const el = e.target
  if (
    el.tagName === 'INPUT' &&
    el.inputMode === 'decimal' &&
    el.dataset.k &&
    !el.dataset.k.includes('.')
  ) {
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
      .register('./sw.js')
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
