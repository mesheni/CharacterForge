import { Document, Font, pdf } from '@react-pdf/renderer'
import type { Edition } from './catalog'
import type { Draft, Sheet } from './rules'
import { loadPdfDescriptions, type PdfResolvedDescriptions } from './pdf/descriptions'
import { buildPdfModel } from './pdf/model'
import { defaultPdfExportOptions, type PdfExportOptions } from './pdf/reference-sheet'
import { Sheet2014Pages, type Sheet2014Templates } from './pdf/sheet-2014'
import { Sheet2024Pages, type Sheet2024Templates } from './pdf/sheet-2024'

const fontPath = import.meta.env.BASE_URL + 'fonts/'
Font.register({
  family: 'DejaVuSans',
  fonts: [
    { src: fontPath + 'DejaVuSans.ttf' },
    { src: fontPath + 'DejaVuSans-Bold.ttf', fontWeight: 700 },
  ],
})
Font.registerHyphenationCallback((word) =>
  word.length < 30 ? [word] : Array.from(word.matchAll(/.{1,20}/gu), (match) => match[0]),
)

export type SheetTemplates =
  | { edition: '2014'; pages: Sheet2014Templates }
  | { edition: '2024'; pages: Sheet2024Templates }

async function loadImageDataUrl(relativePath: string): Promise<string> {
  const res = await fetch(import.meta.env.BASE_URL + relativePath)
  if (!res.ok) throw new Error(`Не удалось загрузить шаблон листа: ${relativePath}`)
  const bytes = new Uint8Array(await res.arrayBuffer())
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return `data:image/jpeg;base64,${btoa(binary)}`
}

export async function loadSheetTemplates(edition: Edition): Promise<SheetTemplates> {
  if (edition === '2014') {
    const [page1, page2, page3] = await Promise.all([
      loadImageDataUrl('sheets/2014-page-1.jpg'),
      loadImageDataUrl('sheets/2014-page-2.jpg'),
      loadImageDataUrl('sheets/2014-page-3.jpg'),
    ])
    return { edition: '2014', pages: { page1, page2, page3 } }
  }
  const [page1, page2] = await Promise.all([
    loadImageDataUrl('sheets/2024-page-1.jpg'),
    loadImageDataUrl('sheets/2024-page-2.jpg'),
  ])
  return { edition: '2024', pages: { page1, page2 } }
}

export function CharacterDocument({
  draft,
  sheet,
  templates,
  options,
  details,
}: {
  draft: Draft
  sheet: Sheet
  templates: SheetTemplates
  options: PdfExportOptions
  details?: PdfResolvedDescriptions
}) {
  const model = buildPdfModel(draft, sheet)
  return (
    <Document
      title={`${sheet.name} · Лист персонажа D&D`}
      language="ru"
      subject={`D&D ${options.templateEdition} · SRD ${draft.rules}`}
    >
      {templates.edition === '2014' ? (
        <Sheet2014Pages model={model} details={details} templates={templates.pages} options={options} />
      ) : (
        <Sheet2024Pages model={model} details={details} templates={templates.pages} options={options} />
      )}
    </Document>
  )
}

export async function downloadPdf(
  draft: Draft,
  sheet: Sheet,
  options?: Partial<PdfExportOptions>,
  preloadedDetails?: PdfResolvedDescriptions,
) {
  const resolvedOptions: PdfExportOptions = {
    ...defaultPdfExportOptions(draft.edition),
    ...options,
  }
  const [templates, details] = await Promise.all([
    loadSheetTemplates(resolvedOptions.templateEdition),
    resolvedOptions.includeReference
      ? preloadedDetails ?? loadPdfDescriptions(draft.edition, sheet)
      : Promise.resolve(undefined),
  ])

  const blob = await pdf(
    <CharacterDocument
      draft={draft}
      sheet={sheet}
      templates={templates}
      options={resolvedOptions}
      details={details}
    />,
  ).toBlob()

  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  const safeName = sheet.name.replace(/[\\/:*?"<>|]/g, '').trim() || 'Персонаж'
  anchor.download = `${safeName} — D&D ${resolvedOptions.templateEdition}.pdf`
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
