import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronRight, CircleHelp, X } from 'lucide-react'
import { registerBackHandler } from './back-handlers'
import type { Edition } from './catalog'
import { descriptionFor, detailFor, itemContext, subclassFeatureDescription, classFeatureDescription, speciesTraitDescription, type DetailRef, type DetailField, type RuleDescriptions } from './details'
import type { Sheet } from './rules'
import { fieldKind, RuleText } from './rule-display'
import { DescriptionText, parseDescription } from './description-text'
import pugilist24 from './data/pugilist2024.json'

export function Dialog({title, close, children, wide=false, busy=false}:{title:string;close:()=>void;children:ReactNode;wide?:boolean;busy?:boolean}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const dismiss = () => {
    if(busy)return
    ref.current?.close()
    close()
  }
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} aria-labelledby={titleId} className={wide?'wide-dialog':undefined}
    onCancel={event=>{event.preventDefault();dismiss()}} onClick={event=>{if(event.target===event.currentTarget)dismiss()}}>
    <div className="section-header"><h2 id={titleId}>{title}</h2>
      <button className="icon-button" type="button" onClick={dismiss} disabled={busy} aria-label="Закрыть"><X size={19}/></button>
    </div>
    <div className="dialog-content">{children}</div>
  </dialog>
}

type DetailRequest = {
  edition: Edition
  entry?: DetailRef
  name: string
  source?: string
  url?: string
  note?: string
  context?: DetailField[]
  characterItem?: boolean
}

const DetailContext = createContext<(request: DetailRequest) => void>(() => {})
const pending = new Map<string, Promise<RuleDescriptions>>()

function loadDescriptions(edition: Edition, section: DetailRef['section']) {
  const key = edition + '/' + section
  const cached = pending.get(key)
  if (cached) return cached
  const load = (path: string) => fetch(import.meta.env.BASE_URL + 'reference-details/' + path + '.json').then(response => {
    if (!response.ok) throw new Error('Не удалось загрузить правила')
    return response.json() as Promise<RuleDescriptions>
  })
  // Черты видов лежат отдельно от описания вида: ключи species/<вид>/<черта>.
  const extras = section === 'species'
    ? load(key + '-traits').catch(() => ({} as RuleDescriptions))
    : Promise.resolve({} as RuleDescriptions)
  const request = Promise.all([load(key), extras]).then(([data, traitData]) => ({...data, ...traitData})).catch(error => {
    pending.delete(key)
    throw error
  })
  pending.set(key, request)
  return request
}

export function DetailButton({className, ...request}:DetailRequest & {className?:string}) {
  const open = useContext(DetailContext)
  return <button type="button" className={'icon-button detail-button '+(className??'')} title="Подробнее"
    aria-label={'Подробнее: '+request.name} onClick={()=>open(request)}><CircleHelp size={17}/></button>
}

export function DetailProvider({children,sheet}:{children:ReactNode;sheet:Sheet}) {
  const [request, setRequest] = useState<DetailRequest>()
  useEffect(() => {
    if (!request) return
    return registerBackHandler(() => setRequest(undefined))
  }, [request])
  const activeRequest = request?.characterItem&&request.entry ? {...request,context:itemContext(sheet,request.entry.id)} : request
  return <DetailContext.Provider value={setRequest}>
    {children}
    {activeRequest&&<DetailDialog request={activeRequest} close={()=>setRequest(undefined)}/>}
  </DetailContext.Provider>
}

function DetailDialog({request,close}:{request:DetailRequest;close:()=>void}) {
  const {entry, edition, name, note, context} = request
  const card = entry && detailFor(edition, entry.section, entry.id)
  const fields = card?.fields ?? []
  const source = card?.source ?? request.source
  const url = card?.url || request.url
  const [data, setData] = useState<RuleDescriptions>()
  const [classes, setClasses] = useState<RuleDescriptions>()
  const [subclasses, setSubclasses] = useState<RuleDescriptions>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const section = entry?.section
  useEffect(() => {
    if (!section) return
    let active = true
    loadDescriptions(edition, section).then(result => {
      if (active) setData(result)
    }, () => {
      if (active) setFailed(true)
    })
    return () => { active = false }
  }, [edition, section, attempt])
  const classFeature = card?.classFeature
  useEffect(() => {
    setClasses(undefined)
    if (!classFeature) return
    let active = true
    loadDescriptions(edition, 'classes').then(result => { if (active) setClasses(result) }).catch(() => {})
    return () => { active = false }
  }, [edition, classFeature])
  const subclassFeature = card?.subclassFeature
  useEffect(() => {
    setSubclasses(undefined)
    if (!subclassFeature) return
    let active = true
    loadDescriptions(edition, 'subclasses').then(result => {
      if (active) setSubclasses(result)
    }).catch(() => {})
    return () => { active = false }
  }, [edition, subclassFeature])
  const subclassId = subclassFeature && (detailFor(edition, 'subclasses', subclassFeature.subclassId)?.descriptionId ?? subclassFeature.subclassId)
  const fullDescription = (data && entry && descriptionFor(data, entry.section, card?.descriptionId ?? entry.id)) ||
    (classes && classFeature && classFeatureDescription(classes, classFeature)) ||
    (subclasses && subclassFeature && subclassId && subclassFeatureDescription(subclasses, {...subclassFeature, subclassId}))
  // Черта вида: показываем только её описание, без таблицы вида.
  const isSpeciesTrait = entry?.section === 'species' && Boolean(card) && name !== card?.name
  const speciesTraits = (fields.find(([label]) => label === 'Особенности')?.[1] ?? '').split(', ')
  // Точный текст черты из species-traits.json; старый разбор по заголовкам — запасной вариант.
  const traitDescription = isSpeciesTrait && data ? descriptionFor(data, 'species', entry!.id + '/' + name) : undefined
  const description = isSpeciesTrait
    ? traitDescription || (fullDescription && speciesTraitDescription(fullDescription, name, speciesTraits)) || undefined
    : fullDescription
  // Полное описание уже содержит параметры карточки: не дублируем их сводной таблицей.
  const descriptionBlocks = useMemo(() => description ? parseDescription(description) : [], [description])
  const hideSummary = Boolean(description) && (entry?.section === 'spells' || entry?.section === 'items') &&
    descriptionBlocks.some(block => block.type === 'meta' || block.type === 'section')
  const labelAliases: Record<string, string> = {
    'требование': 'требования', 'характеристики на выбор': 'характеристики', 'навыки на выбор': 'навыки',
    'владение навыками': 'навыки', 'инструмент': 'инструменты', 'инструменты на выбор': 'инструменты',
    'владение инструментами': 'инструменты', 'стартовое снаряжение': 'снаряжение',
    'языки на выбор': 'языки', 'владение языками': 'языки',
  }
  const normLabel = (label: string) => {
    const normalized = label.trim().toLocaleLowerCase('ru')
    return labelAliases[normalized] ?? normalized
  }
  const metaLabels = new Set(descriptionBlocks.flatMap(block =>
    block.type === 'meta'
      ? block.fields.map(([label]) => normLabel(label))
      : block.type === 'fact'
        ? [normLabel(block.label)]
        : []))
  const shownFields = hideSummary || isSpeciesTrait ? [] : fields.filter(([label]) => !metaLabels.has(normLabel(label)))
  return <Dialog title={name} close={close}>
    <p className="muted">D&D {edition}{source&&' · '+source}</p>
    {shownFields.length>0&&<FieldList fields={shownFields}/>}
    {edition==='2024'&&entry?.section==='classes'&&entry.id==='pugilist'&&<section><h3>Описания умений</h3>{Object.entries(pugilist24.features).map(([level,features])=><div key={level}>{features.filter(feature=>!['Подкласс кулачника','Умение подкласса'].includes(feature)).map(feature=><div className="detail-row" key={feature}><span>{level} ур. · {feature}</span><DetailButton edition={edition} name={feature} entry={{section:'features',id:'pugilist/'+level+'/'+feature}}/></div>)}</div>)}</section>}
    {context&&context.length>0&&<section><h3>У вашего персонажа</h3><FieldList fields={context}/></section>}
    {description&&<ReferenceText text={description} species={entry?.section==='species'}/>}
    {!description&&!isSpeciesTrait&&card?.summary&&<ReferenceText text={card.summary} species={entry?.section==='species'}/>}
    {!description&&note&&note!==card?.original&&<ReferenceText text={note}/>}
    {section&&!data&&!failed&&<p role="status">Загружаем правила…</p>}
    {failed&&<div><p role="status">Не удалось загрузить правила.</p>
      <button className="secondary" type="button" onClick={()=>{setFailed(false);setAttempt(attempt+1)}}>Повторить</button></div>}
    {!description&&(!section||data)&&(!note||entry)&&<p className="field-note">{card?.original?'Подробное описание на русском пока недоступно.':'Подробное описание для этой записи пока недоступно.'}</p>}
    {!description&&card?.original&&<details className="disclosure"><summary>Текст из каталога SRD</summary>
      <div className="disclosure-body"><DescriptionText text={card.original}/></div></details>}
    {url&&<a className="reference-link" href={url} target="_blank" rel="noreferrer">Открыть источник <ChevronRight size={14}/></a>}
  </Dialog>
}

function FieldList({fields}:{fields:DetailField[]}) {
  return <dl className="detail-fields">{fields.map(([label,value],index)=><div key={label+index}>
    <dt>{label}</dt><dd><RuleText text={value} kind={fieldKind(label)}/></dd>
  </div>)}</dl>
}

function ReferenceText({text, species=false}:{text:string; species?:boolean}) {
  return <DescriptionText text={text} className="detail-description" variant={species ? 'species' : undefined}/>
}
