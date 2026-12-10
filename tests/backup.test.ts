import { describe, expect, it } from 'vitest'
import type { Draft } from '../src/rules'
import { BACKUP_FORMAT, BackupError, backupFileName, createBackup, mergeDrafts, parseBackup, serializeBackup } from '../src/backup'

const makeDraft = (overrides:Partial<Draft> = {}):Draft => ({
  id:'draft-1', schema:1, rules:'5.2.1', edition:'2024', target:3, step:'details', updated:1000,
  options:{feats:true,multiclass:true,content:'official'},
  species:'human', background:'soldier', origin:{'ancestry-scores':['str','con']},
  method:'array', base:[15,14,13,12,10,8], rolls:[],
  levels:[
    {classId:'fighter',choices:{}},
    {classId:'fighter',choices:{}},
    {classId:'fighter',choices:{}},
  ],
  name:'Ирена Светлая', portrait:'data:image/png;base64,AAAABBBBCCCC', appearance:'Высокая, светлые волосы', story:'Бывшая наёмница', bonds:'Долг перед отрядом', goals:'Найти пропавшего брата', alignment:'lawful-good',
  bonusGear:[{id:'longsword',name:'Длинный меч',quantity:1}],
  bonusGold:25, otherCoins:{cp:1,sp:2,ep:3,pp:4}, armor:'auto', shield:true, spentGold:5,
  progression:{
    quests:[{id:'quest-1',title:'Найти артефакт'}],
    journal:[{id:'entry-1',at:123,kind:'quest',title:'Найти артефакт',copper:0,items:[]}],
  },
  ...overrides,
})

const exportText = (drafts:Draft[]) => serializeBackup(createBackup(drafts, new Date('2026-06-01T12:00:00.000Z')))
const rawBackup = (patch:Record<string,unknown>) =>
  JSON.stringify({format:BACKUP_FORMAT,version:1,exportedAt:'',drafts:[{...makeDraft(),...patch}]})

describe('имя и содержимое резервной копии', () => {
  it('формирует имя файла из даты', () => {
    expect(backupFileName(new Date('2026-06-01T12:00:00.000Z'))).toBe('characterforge-backup-2026-06-01.json')
  })

  it('заполняет служебные поля файла', () => {
    const backup = createBackup([makeDraft()], new Date('2026-06-01T12:00:00.000Z'))
    expect(backup.format).toBe(BACKUP_FORMAT)
    expect(backup.version).toBe(1)
    expect(backup.exportedAt).toBe('2026-06-01T12:00:00.000Z')
    expect(backup.drafts).toHaveLength(1)
  })
})

describe('обратимый экспорт и импорт', () => {
  it('сохраняет и восстанавливает черновик целиком с портретом и прогрессом', () => {
    const source = makeDraft()
    const parsed = parseBackup(exportText([source]))
    expect(parsed).toHaveLength(1)
    expect(parsed[0]).toEqual(source)
    expect(parsed[0].portrait).toBe(source.portrait)
    expect(parsed[0].progression).toEqual(source.progression)
  })

  it('сохраняет несколько черновиков и порядок', () => {
    const first = makeDraft({id:'a',name:'Первый'})
    const second = makeDraft({id:'b',name:'Второй',edition:'2014',rules:'5.1'})
    const parsed = parseBackup(exportText([first,second]))
    expect(parsed.map(draft => draft.id)).toEqual(['a','b'])
    expect(parsed[1].edition).toBe('2014')
  })
})

describe('отказ при импорте', () => {
  it('отклоняет файл с чужим форматом', () => {
    expect(() => parseBackup(JSON.stringify({format:'other',version:1,exportedAt:'',drafts:[makeDraft()]}))).toThrow(BackupError)
    expect(() => parseBackup(JSON.stringify({format:'other',version:1,exportedAt:'',drafts:[makeDraft()]}))).toThrow('Это не файл резервной копии CharacterForge.')
  })

  it('отклоняет неподдерживаемую версию', () => {
    expect(() => parseBackup(JSON.stringify({format:BACKUP_FORMAT,version:2,exportedAt:'',drafts:[makeDraft()]}))).toThrow(BackupError)
    expect(() => parseBackup(JSON.stringify({format:BACKUP_FORMAT,version:2,exportedAt:'',drafts:[makeDraft()]}))).toThrow('Резервная копия повреждена.')
  })

  it('отклоняет повреждённый JSON', () => {
    expect(() => parseBackup('{ это не json')).toThrow(BackupError)
  })

  it('отклоняет копию без персонажей', () => {
    expect(() => parseBackup(JSON.stringify({format:BACKUP_FORMAT,version:1,exportedAt:'',drafts:[]}))).toThrow('В резервной копии нет персонажей.')
  })

  it('отклоняет всю копию, если хотя бы один черновик невалиден', () => {
    const text = JSON.stringify({format:BACKUP_FORMAT,version:1,exportedAt:'',drafts:[makeDraft(),{...makeDraft({id:'bad'}),schema:2}]})
    expect(() => parseBackup(text)).toThrow(BackupError)
  })
})

describe('валидация полей черновика', () => {
  it('проверяет target, schema и edition', () => {
    expect(() => parseBackup(rawBackup({target:0}))).toThrow(BackupError)
    expect(() => parseBackup(rawBackup({target:21}))).toThrow(BackupError)
    expect(() => parseBackup(rawBackup({target:2.5}))).toThrow(BackupError)
    expect(() => parseBackup(rawBackup({schema:0}))).toThrow(BackupError)
    expect(() => parseBackup(rawBackup({edition:'2025'}))).toThrow(BackupError)
    expect(parseBackup(rawBackup({target:20}))).toHaveLength(1)
  })

  it('отклоняет черновик с испорченными настройками кампании и уровнями', () => {
    expect(() => parseBackup(rawBackup({options:null}))).toThrow(BackupError)
    expect(() => parseBackup(rawBackup({options:{feats:true}}))).toThrow(BackupError)
    expect(() => parseBackup(rawBackup({levels:[{classId:'fighter'}]}))).toThrow(BackupError)
    expect(() => parseBackup(rawBackup({origin:{x:'y'}}))).toThrow(BackupError)
    expect(() => parseBackup(rawBackup({base:[15,14]}))).toThrow(BackupError)
    expect(() => parseBackup(rawBackup({bonusGear:[{name:'меч'}]}))).toThrow(BackupError)
  })

  it('отклоняет черновик без строкового шага', () => {
    const withoutStep:Record<string,unknown> = {...makeDraft()}
    delete withoutStep.step
    expect(() => parseBackup(JSON.stringify({format:BACKUP_FORMAT,version:1,exportedAt:'',drafts:[withoutStep]}))).toThrow(BackupError)
    expect(() => parseBackup(rawBackup({step:3}))).toThrow(BackupError)
    expect(() => parseBackup(rawBackup({step:null}))).toThrow(BackupError)
  })
})

describe('слияние черновиков', () => {
  it('добавляет новый черновик', () => {
    const existing = makeDraft({id:'a'})
    const incoming = makeDraft({id:'b'})
    const result = mergeDrafts([existing],[incoming],()=>'new',()=>0)
    expect(result.drafts).toEqual([existing,incoming])
    expect(result.added).toBe(1)
    expect(result.skipped).toBe(0)
  })

  it('пропускает идентичный черновик', () => {
    const existing = makeDraft({id:'a'})
    const result = mergeDrafts([existing],[makeDraft({id:'a'})],()=>'new',()=>0)
    expect(result.drafts).toHaveLength(1)
    expect(result.drafts[0]).toBe(existing)
    expect(result.added).toBe(0)
    expect(result.skipped).toBe(1)
  })

  it('при совпадении id с другим содержимым создаёт копию с новым id', () => {
    const existing = makeDraft({id:'a',name:'Старый',updated:100})
    const incoming = makeDraft({id:'a',name:'Новый',updated:50})
    const result = mergeDrafts([existing],[incoming],()=>'copy-1',()=>500)
    expect(result.drafts.map(draft => draft.id)).toEqual(['a','copy-1'])
    expect(result.drafts[0]).toBe(existing)
    expect(result.drafts[0].name).toBe('Старый')
    expect(result.drafts[1].name).toBe('Новый')
    expect(result.added).toBe(1)
    expect(result.skipped).toBe(0)
  })

  it('не создаёт вторую копию при повторном импорте того же конфликта', () => {
    const existing = makeDraft({id:'a',name:'Старый',updated:100})
    const incoming = makeDraft({id:'a',name:'Новый',updated:50})
    let next = 0
    const newId = () => 'copy-'+(++next)
    const first = mergeDrafts([existing],[incoming],newId,()=>500)
    const second = mergeDrafts(first.drafts,[incoming],newId,()=>600)
    expect(first.added).toBe(1)
    expect(second.drafts.map(draft => draft.id)).toEqual(['a','copy-1'])
    expect(second.added).toBe(0)
    expect(second.skipped).toBe(1)
  })

  it('копирует новую версию конфликтующего персонажа, но не повторяет её', () => {
    const existing = makeDraft({id:'a',name:'Старый'})
    const secondVersion = makeDraft({id:'a',name:'Новый'})
    const thirdVersion = makeDraft({id:'a',name:'Новейший'})
    let next = 0
    const newId = () => 'copy-'+(++next)
    const first = mergeDrafts([existing],[secondVersion],newId,()=>500)
    const second = mergeDrafts(first.drafts,[thirdVersion],newId,()=>600)
    const third = mergeDrafts(second.drafts,[thirdVersion],newId,()=>700)
    expect(second.drafts.map(draft => draft.id)).toEqual(['a','copy-1','copy-2'])
    expect(third.drafts.map(draft => draft.id)).toEqual(['a','copy-1','copy-2'])
    expect(third.added).toBe(0)
    expect(third.skipped).toBe(1)
  })

  it('поднимает updated копии до now, но не опускает ниже исходного', () => {
    const lower = mergeDrafts([makeDraft({id:'a'})],[makeDraft({id:'a',name:'Другой',updated:50})],()=>'copy',()=>500)
    expect(lower.drafts[1].updated).toBe(500)
    const higher = mergeDrafts([makeDraft({id:'a'})],[makeDraft({id:'a',name:'Другой',updated:900})],()=>'copy',()=>500)
    expect(higher.drafts[1].updated).toBe(900)
  })

  it('не мутирует входные массивы', () => {
    const existing = [makeDraft({id:'a'})]
    const incoming = [makeDraft({id:'b'}),makeDraft({id:'a',name:'Конфликт'})]
    mergeDrafts(existing,incoming,()=>'copy',()=>0)
    expect(existing).toHaveLength(1)
    expect(incoming).toHaveLength(2)
  })
})
