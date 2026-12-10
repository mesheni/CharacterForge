import type { Draft } from './rules'
import { normalizeDraftItemIds } from './storage'

export const BACKUP_FORMAT = 'character-forge-backup'
export type BackupFile = { format:'character-forge-backup'; version:1; exportedAt:string; drafts:Draft[] }
export class BackupError extends Error {}

const NOT_BACKUP = 'Это не файл резервной копии CharacterForge.'
const CORRUPT = 'Резервная копия повреждена.'

export const backupFileName = (now:Date) => 'characterforge-backup-'+now.toISOString().slice(0,10)+'.json'
export const createBackup = (drafts:Draft[], now:Date):BackupFile => ({format:BACKUP_FORMAT,version:1,exportedAt:now.toISOString(),drafts})
export const serializeBackup = (backup:BackupFile) => JSON.stringify(backup, null, 2)

const isRecord = (value:unknown):value is Record<string,unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isIntegerBetween = (value:unknown, min:number, max:number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max

function checkDraft(value:unknown, index:number):Draft {
  function fail(reason:string):never {
    throw new BackupError(CORRUPT+' Черновик №'+(index+1)+' — '+reason+'.')
  }
  if (!isRecord(value)) fail('не объект')
  if (typeof value.id !== 'string' || !value.id.trim()) fail('нет идентификатора')
  if (typeof value.step !== 'string' || !value.step.trim()) fail('нет шага')
  if (value.schema !== 1) fail('неподдерживаемая схема')
  if (value.edition !== '2014' && value.edition !== '2024') fail('неизвестное издание')
  if (!isIntegerBetween(value.target, 1, 20)) fail('неверная цель')
  if (typeof value.updated !== 'number' || !Number.isFinite(value.updated)) fail('неверная дата обновления')
  if (!Array.isArray(value.levels) || !value.levels.every(level =>
    isRecord(level) && typeof level.classId === 'string' && isRecord(level.choices))) fail('неверные уровни')
  if (!isRecord(value.options)
    || typeof value.options.feats !== 'boolean'
    || typeof value.options.multiclass !== 'boolean'
    || (value.options.content !== undefined && typeof value.options.content !== 'string')) fail('неверные настройки кампании')
  if (!isRecord(value.origin) || !Object.values(value.origin).every(list =>
    Array.isArray(list) && list.every(item => typeof item === 'string'))) fail('неверное происхождение')
  if (!Array.isArray(value.base) || (value.base.length !== 0 && value.base.length !== 6)
    || !value.base.every(score => typeof score === 'number' && Number.isFinite(score))) fail('неверные характеристики')
  if (!Array.isArray(value.rolls)) fail('нет бросков')
  if (!Array.isArray(value.bonusGear) || !value.bonusGear.every(item => isRecord(item) && typeof item.id === 'string')) fail('нет снаряжения')
  if (value.progression !== undefined && !isRecord(value.progression)) fail('неверный журнал')
  return value as unknown as Draft
}

export function parseBackup(text:string):Draft[] {
  let data:unknown
  try { data = JSON.parse(text) } catch { throw new BackupError(CORRUPT) }
  if (!isRecord(data) || data.format !== BACKUP_FORMAT) throw new BackupError(NOT_BACKUP)
  if (data.version !== 1 || !Array.isArray(data.drafts)) throw new BackupError(CORRUPT)
  if (!data.drafts.length) throw new BackupError('В резервной копии нет персонажей.')
  return data.drafts.map((draft, index) => normalizeDraftItemIds(checkDraft(draft, index)))
}

const stable = (value:unknown):string => {
  if (Array.isArray(value)) return '['+value.map(stable).join(',')+']'
  if (isRecord(value)) return '{'+Object.keys(value).sort()
    .filter(key => value[key] !== undefined)
    .map(key => JSON.stringify(key)+':'+stable(value[key])).join(',')+'}'
  return JSON.stringify(value) ?? 'undefined'
}

type StoredDraft = Draft & { importedFrom?:string }

const contentRevision = (draft:Draft):string => {
  const content = {...draft} as Record<string, unknown>
  delete content.id
  delete content.updated
  delete content.importedFrom
  return stable(content)
}

export function mergeDrafts(existing:Draft[], incoming:Draft[], newId:()=>string = () => crypto.randomUUID(), now:()=>number = Date.now):{drafts:Draft[];added:number;skipped:number} {
  const drafts = [...existing]
  const byId = new Map(drafts.map(draft => [draft.id, draft]))
  let added = 0, skipped = 0
  for (const draft of incoming) {
    const current = byId.get(draft.id)
    if (!current) {
      drafts.push(draft); byId.set(draft.id, draft); added++
    } else if (stable(current) === stable(draft)) {
      skipped++
    } else if (drafts.some(candidate =>
      (candidate as StoredDraft).importedFrom === draft.id && contentRevision(candidate) === contentRevision(draft))) {
      skipped++
    } else {
      const copy:StoredDraft = {...draft, id:newId(), updated:Math.max(draft.updated, now()), importedFrom:draft.id}
      drafts.push(copy); byId.set(copy.id, copy); added++
    }
  }
  return {drafts, added, skipped}
}
