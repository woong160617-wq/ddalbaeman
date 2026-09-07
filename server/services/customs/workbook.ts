import * as XLSX from 'xlsx';
import type { CustomsSnapshot, CustomsParty } from '@/domain/customs/types';
import { majorAmount } from '@/domain/money';
import { sheet, writeWorkbook } from '../packing/workbook';
export function customsWorkbook(d: CustomsSnapshot) {
  const wb = XLSX.utils.book_new(),
    a = d.input,
    party = (label: string, p: CustomsParty) => [
      [label + ' / Name', p.name],
      ['Address', p.address],
      ['Phone', p.phone],
      ['Country', p.country],
      ['Postal code', p.postalCode],
      ['Tax / Importer ID', p.taxId],
    ];
  sheet(
    wb,
    'Invoice',
    [
      [a.kind === 'commercial' ? 'COMMERCIAL INVOICE' : 'PROFORMA INVOICE', ''],
      ['Invoice number', a.invoiceNo],
      ['Invoice date', a.invoiceDate],
      ['Currency', a.currency],
      ['House reference', d.reference],
      ['Flight', d.flight?.code || ''],
      ['Master AWB', d.flight?.masterNumber || ''],
      ['Export reason', a.exportReason],
      ['Incoterms 2020', a.incoterm + ' ' + a.incotermPlace],
      ['Payment terms', a.paymentTerms],
      ...party('Shipper / Exporter', a.shipper),
      ...party('Consignee', a.consignee),
      ...party('Importer', a.importerSame ? a.consignee : a.importer),
      ['Goods total', majorAmount(d.goodsTotal, a.currency)],
      ['Freight', majorAmount(d.freight, a.currency)],
      ['Insurance', majorAmount(d.insurance, a.currency)],
      ['Other costs', majorAmount(d.other, a.currency)],
      ['Invoice total', majorAmount(d.total, a.currency)],
      ['Cartons', d.totals.boxCount],
      ['Gross kg', d.totals.grossGrams / 1000],
      ['Net kg', d.totals.netGrams / 1000],
      ['CBM', d.totals.volumeMm3 / 1e9],
      ['Prepared by (typed name)', a.declaredBy],
      ['Notes', a.note],
      ['Document ID', d.documentId],
      ['Source packing revision', d.packingId],
      ['Created UTC', d.createdAt],
      ['Recorded by', d.createdName],
      ['Status', 'Prepared document; not submitted to customs or carrier.'],
      [
        'Validation',
        'HS/country format checked only; classification, origin, value and local requirements must be reviewed.',
      ],
    ],
    [32, 100],
  );
  const rows = d.items.map((i) => [
    i.line,
    i.parcel,
    i.sku,
    i.description,
    i.quantityMilli / 1000,
    i.unit,
    i.unitValue,
    i.amount / 10 ** (['CNY', 'USD'].includes(a.currency) ? 2 : 0),
    a.currency,
    i.origin,
    i.hsCode,
    i.material,
    i.brand,
    i.remark,
  ]);
  sheet(
    wb,
    'Invoice lines',
    [
      [
        'Line',
        'QR carton',
        'SKU',
        'Description',
        'Quantity',
        'Unit',
        'Unit value',
        'Line value',
        'Currency',
        'Origin',
        'HS code',
        'Material',
        'Brand',
        'Remark',
      ],
      ...rows,
    ],
    [9, 12, 20, 50, 14, 10, 18, 18, 12, 10, 16, 25, 25, 45],
    true,
  );
  sheet(
    wb,
    'Packing cartons',
    [
      [
        'QR carton',
        'Gross kg',
        'Net kg',
        'Length cm',
        'Width cm',
        'Height cm',
        'CBM',
      ],
      ...d.packing.boxes.map((b) => [
        b.parcel,
        b.grossGrams / 1000,
        b.netGrams / 1000,
        b.lengthMm / 10,
        b.widthMm / 10,
        b.heightMm / 10,
        (b.lengthMm * b.widthMm * b.heightMm) / 1e9,
      ]),
    ],
    [14, 16, 16, 16, 16, 16, 18],
    true,
  );
  sheet(
    wb,
    'Quantity totals',
    [
      ['Unit', 'Quantity'],
      ...Object.entries(d.totals.units).map(([unit, q]) => [unit, q / 1000]),
    ],
    [20, 20],
  );
  return writeWorkbook(wb);
}
