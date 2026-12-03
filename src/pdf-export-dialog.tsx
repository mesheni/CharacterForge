import { useEffect, useMemo, useState } from 'react'
import { ArrowDownToLine } from 'lucide-react'
import { Dialog } from './detail-dialog'
import type { Edition } from './catalog'
import type { Draft, Sheet } from './rules'
import { loadPdfDescriptions, type PdfResolvedDescriptions } from './pdf/descriptions'
import type { PdfExportOptions } from './pdf/reference-sheet'

type PdfExportDialogProps = {
  draft: Draft
  sheet: Sheet
  exporting: boolean
  error: string
  onClose: () => void
  onExport: (options: PdfExportOptions, details?: PdfResolvedDescriptions) => Promise<void>
}

export function PdfExportDialog({
  draft,
  sheet,
  exporting,
  error,
  onClose,
  onExport,
}: PdfExportDialogProps) {
  const [templateEdition, setTemplateEdition] = useState<Edition>(draft.edition)
  const [includeReference, setIncludeReference] = useState(true)
  const [includeCombatNotes, setIncludeCombatNotes] = useState(true)
  const [includeOverflowBio, setIncludeOverflowBio] = useState(true)
  const [details, setDetails] = useState<PdfResolvedDescriptions | null>(null)
  const [loadingDetails, setLoadingDetails] = useState(true)
  const [excludedKeys, setExcludedKeys] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    let active = true
    setLoadingDetails(true)
    loadPdfDescriptions(draft.edition, sheet)
      .then((loaded) => {
        if (!active) return
        setDetails(loaded)
        setLoadingDetails(false)
      })
      .catch(() => {
        if (!active) return
        setDetails({ features: [], spells: [], items: [] })
        setLoadingDetails(false)
      })
    return () => {
      active = false
    }
  }, [draft.edition, sheet])

  const allKeys = useMemo(() => {
    if (!details) return []
    return [
      ...details.features.map((f) => f.key),
      ...details.spells.map((sp) => sp.key),
      ...details.items.map((it) => it.key),
    ]
  }, [details])

  const toggleKey = (key: string) => {
    setExcludedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const disableAllReference = () => {
    setIncludeReference(false)
    setIncludeCombatNotes(false)
    setIncludeOverflowBio(false)
    setExcludedKeys(new Set(allKeys))
  }

  const enableAllReference = () => {
    setIncludeReference(true)
    setIncludeCombatNotes(true)
    setIncludeOverflowBio(true)
    setExcludedKeys(new Set())
  }

  const toggleMasterReference = (checked: boolean) => {
    setIncludeReference(checked)
    if (checked && excludedKeys.size === allKeys.length && !includeCombatNotes && !includeOverflowBio) {
      setIncludeCombatNotes(true)
      setIncludeOverflowBio(true)
      setExcludedKeys(new Set())
    }
  }

  const handleConfirm = () => {
    const includedKeys = new Set(allKeys.filter((k) => !excludedKeys.has(k)))
    void onExport(
      {
        templateEdition,
        includeReference,
        includeCombatNotes,
        includeOverflowBio,
        includedKeys,
      },
      details ?? undefined,
    )
  }

  const selectedCount =
    allKeys.filter((k) => !excludedKeys.has(k)).length +
    (includeCombatNotes ? 1 : 0) +
    (includeOverflowBio ? 1 : 0)
  const totalCount = allKeys.length + 2

  return (
    <Dialog title="Экспорт в PDF" close={onClose} wide>
      <div className="pdf-export-dialog">
        <div className="pdf-export-section">
          <div className="pdf-export-label">Официальный бланк редакции</div>
          <div className="pdf-edition-grid" role="radiogroup" aria-label="Редакция бланка">
            <label className={`pdf-edition-option${templateEdition === '2014' ? ' active' : ''}`}>
              <input
                type="radio"
                name="pdf-template-edition"
                value="2014"
                checked={templateEdition === '2014'}
                onChange={() => setTemplateEdition('2014')}
              />
              <div>
                <strong>D&amp;D 2014 (5e)</strong>
                <span>Классический лист (3 стр.){draft.edition === '2014' ? ' · редакция персонажа' : ''}</span>
              </div>
            </label>
            <label className={`pdf-edition-option${templateEdition === '2024' ? ' active' : ''}`}>
              <input
                type="radio"
                name="pdf-template-edition"
                value="2024"
                checked={templateEdition === '2024'}
                onChange={() => setTemplateEdition('2024')}
              />
              <div>
                <strong>D&amp;D 2024 (5.5e)</strong>
                <span>Обновлённый лист (2 стр.){draft.edition === '2024' ? ' · редакция персонажа' : ''}</span>
              </div>
            </label>
          </div>
        </div>

        <div className="pdf-export-section">
          <div className="pdf-ref-header">
            <label className="pdf-master-toggle">
              <input
                type="checkbox"
                checked={includeReference}
                onChange={(e) => toggleMasterReference(e.target.checked)}
              />
              <span>Добавлять справочные материалы</span>
            </label>
            <div className="pdf-ref-actions">
              <button
                type="button"
                className="secondary small"
                onClick={disableAllReference}
                disabled={!includeReference && selectedCount === 0}
              >
                Отключить все справочные материалы
              </button>
              <button
                type="button"
                className="secondary small"
                onClick={enableAllReference}
                disabled={includeReference && selectedCount === totalCount}
              >
                Включить все
              </button>
            </div>
          </div>

          {includeReference && (
            <div className="pdf-ref-body">
              {loadingDetails ? (
                <p className="pdf-ref-loading">Загружаем описания способностей, заклинаний и предметов…</p>
              ) : (
                <>
                  {details && details.features.length > 0 && (
                    <div className="pdf-ref-group">
                      <div className="pdf-ref-group-title">
                        Способности, умения и черты ({details.features.filter((f) => !excludedKeys.has(f.key)).length}/{details.features.length})
                      </div>
                      <div className="pdf-ref-checklist">
                        {details.features.map((f) => (
                          <label key={f.key} className="pdf-ref-item">
                            <input
                              type="checkbox"
                              checked={!excludedKeys.has(f.key)}
                              onChange={() => toggleKey(f.key)}
                            />
                            <span className="pdf-ref-item-name" title={f.name}>{f.name}</span>
                            <span className="pdf-ref-item-meta">{f.source}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {details && details.spells.length > 0 && (
                    <div className="pdf-ref-group">
                      <div className="pdf-ref-group-title">
                        Заклинания ({details.spells.filter((sp) => !excludedKeys.has(sp.key)).length}/{details.spells.length})
                      </div>
                      <div className="pdf-ref-checklist">
                        {details.spells.map((sp) => (
                          <label key={sp.key} className="pdf-ref-item">
                            <input
                              type="checkbox"
                              checked={!excludedKeys.has(sp.key)}
                              onChange={() => toggleKey(sp.key)}
                            />
                            <span className="pdf-ref-item-name" title={sp.name}>{sp.name}</span>
                            <span className="pdf-ref-item-meta">{sp.level === 0 ? 'Заговор' : `${sp.level} ур.`}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {details && details.items.length > 0 && (
                    <div className="pdf-ref-group">
                      <div className="pdf-ref-group-title">
                        Снаряжение и предметы ({details.items.filter((it) => !excludedKeys.has(it.key)).length}/{details.items.length})
                      </div>
                      <div className="pdf-ref-checklist">
                        {details.items.map((it) => (
                          <label key={it.key} className="pdf-ref-item">
                            <input
                              type="checkbox"
                              checked={!excludedKeys.has(it.key)}
                              onChange={() => toggleKey(it.key)}
                            />
                            <span className="pdf-ref-item-name" title={it.name}>{it.name}</span>
                            <span className="pdf-ref-item-meta">{it.isMagic ? 'Маг.' : it.state}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pdf-ref-group">
                    <div className="pdf-ref-group-title">Дополнительные разделы</div>
                    <div className="pdf-ref-checklist">
                      <label className="pdf-ref-item">
                        <input
                          type="checkbox"
                          checked={includeCombatNotes}
                          onChange={(e) => setIncludeCombatNotes(e.target.checked)}
                        />
                        <span className="pdf-ref-item-name" title="Боевые особенности и эффекты">Боевые особенности и эффекты</span>
                      </label>
                      <label className="pdf-ref-item">
                        <input
                          type="checkbox"
                          checked={includeOverflowBio}
                          onChange={(e) => setIncludeOverflowBio(e.target.checked)}
                        />
                        <span className="pdf-ref-item-name" title="Биография, внешность и владения">Биография, внешность и владения</span>
                      </label>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {error && <p className="pdf-export-error" role="alert">{error}</p>}

        <div className="pdf-export-footer">
          <button type="button" className="secondary" onClick={onClose} disabled={exporting}>
            Отмена
          </button>
          <button
            type="button"
            className="primary"
            onClick={handleConfirm}
            disabled={exporting || (includeReference && loadingDetails)}
          >
            <ArrowDownToLine size={17} />
            {exporting ? 'Создаём PDF…' : 'Экспортировать в PDF'}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
