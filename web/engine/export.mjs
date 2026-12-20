import { fmt } from './pricing.mjs'
const bytes = (s) => new TextEncoder().encode(s)
function zip(files) {
  const chunks = [],
    directory = []
  let offset = 0,
    size = 0
  const u16 = (v) => [v & 255, (v >>> 8) & 255],
    u32 = (v) => [...u16(v), ...u16(v >>> 16)]
  for (const [name, text] of Object.entries(files)) {
    const path = bytes(name),
      data = bytes(text)
    let crc = -1
    for (const b of data) {
      crc ^= b
      for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
    const meta = [
      ...u16(20),
      0,
      0,
      0,
      0,
      0,
      0,
      33,
      0,
      ...u32(~crc),
      ...u32(data.length),
      ...u32(data.length),
      ...u16(path.length),
      0,
      0,
    ]
    const head = Uint8Array.from([80, 75, 3, 4, ...meta, ...path])
    const central = Uint8Array.from([
      80,
      75,
      1,
      2,
      20,
      0,
      ...meta,
      ...Array(10).fill(0),
      ...u32(offset),
      ...path,
    ])
    chunks.push(head, data)
    directory.push(central)
    offset += head.length + data.length
    size += central.length
  }
  const count = u16(directory.length)
  return [
    ...chunks,
    ...directory,
    Uint8Array.from([80, 75, 5, 6, 0, 0, 0, 0, ...count, ...count, ...u32(size), ...u32(offset), 0, 0]),
  ]
}
function workbook(rows) {
  const xml = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const base = 'http://schemas.openxmlformats.org/',
    ns = base + 'spreadsheetml/2006/main',
    rel = base + 'officeDocument/2006/relationships'
  const link = (type, path) =>
    '<Relationships xmlns="' +
    base +
    'package/2006/relationships"><Relationship Id="rId1" Type="' +
    rel +
    '/' +
    type +
    '" Target="' +
    path +
    '"/></Relationships>'
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.'
  const body = rows
    .map(
      (row) =>
        '<row>' +
        row
          .map((v) =>
            typeof v === 'number'
              ? '<c><v>' + fmt(v) + '</v></c>'
              : '<c t="inlineStr"><is><t>' + xml(v ?? '') + '</t></is></c>',
          )
          .join('') +
        '</row>',
    )
    .join('')
  return zip({
    '[Content_Types].xml':
      '<Types xmlns="' +
      base +
      'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="' +
      mime +
      'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' +
      mime +
      'worksheet+xml"/></Types>',
    '_rels/.rels': link('officeDocument', 'xl/workbook.xml'),
    'xl/workbook.xml':
      '<workbook xmlns="' +
      ns +
      '" xmlns:r="' +
      rel +
      '"><sheets><sheet name="定价" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': link('worksheet', 'worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml':
      '<worksheet xmlns="' + ns + '"><sheetData>' + body + '</sheetData></worksheet>',
  })
}
export function download(records, ext) {
  const rows = [
    [
      '业务日期',
      '平台',
      'SKU',
      '类型',
      '销售额 BRL',
      '采购合计 BRL',
      '平台费用',
      '头程',
      '代发',
      '税金',
      '提现',
      '退货预提',
      '总成本',
      '预计净利润',
      '件数',
      '出单场景',
      '普通达人佣金 %',
      '广告达人佣金 %',
      '广告投放计算方式',
      '广告 ROI',
      '等效实际 ROI',
      '广告费 BRL',
      '广告占比 %',
      '保本 ROI',
      '目标 ROI',
      '首件代发费 BRL',
      '续件代发费 BRL',
      '自然出单净利',
      '投流出单净利',
      '参数快照',
    ],
  ]
  for (const { input: x, result: r } of records)
    rows.push([
      x.date,
      x.platform,
      x.sku,
      x.lines ? '整单' : '商品',
      r.sales,
      r.purchaseTotal ?? r.cost,
      r.fees,
      r.inbound,
      r.drop,
      r.tax,
      r.withdrawal,
      r.reserve,
      r.total,
      r.profit,
      String(r.qty ?? (x.lines ? x.lines.reduce((a, l) => a + Number(l.qty), 0) : 1)),
      (r.scene ?? (Number(x.ads) ? 'ad' : 'natural')) === 'ad' ? '广告投流出单' : '自然出单',
      String(x.affiliate || '0'),
      String(x.adAffiliate ?? x.affiliate ?? '0'),
      x.adMode === 'roi' ? '广告 ROI' : '单单广告费',
      x.adMode === 'roi' ? String(x.roi || '0') : '',
      fmt(r.actualROI, 4),
      r.adFee ?? (x.ads || '0'),
      fmt(r.adShare, 4),
      fmt(r.roas, 4),
      fmt(r.targetROI, 4),
      x.warehouse === 'free' ? '0' : String(x.drop || '0'),
      x.warehouse === 'first'
        ? String(x.extra || '0')
        : x.warehouse === 'piece'
          ? String(x.drop || '0')
          : '0',
      r.naturalProfit ?? '',
      r.adProfit ?? '',
      JSON.stringify(x),
    ])
  const csv = (v) =>
    typeof v === 'number'
      ? fmt(v)
      : '"' +
        String(v ?? '')
          .replace(/^(?=\s*[=+@-])/, "'")
          .replaceAll('"', '""') +
        '"'
  const blob =
    ext === 'csv'
      ? new Blob(['\ufeff' + rows.map((row) => row.map(csv).join(',')).join('\r\n')], {
          type: 'text/csv;charset=utf-8',
        })
      : new Blob(workbook(rows), {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'pricing.' + ext
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
