import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import {
  Activity, ArrowDownToLine, ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight,
  Compass, Dice5, Feather, Flame, Footprints, Gem, Heart, ImagePlus, Library, Minus,
  Plus, ScrollText, Search, Share2, Shield, Sparkles, Sword, Swords, Trash2, Users, X,
} from 'lucide-react'
import { abilities, abilityName, abilityShort, enabledContent, goldDice14, isLegacyItemAlias, itemLabel, packageLabel, type ClassInfo, type Edition, type Item, type Option } from './catalog'
import { createDraft, derive, giantStrengthBelts, multiclassRequirements, pointCost, rollDie, rollScores, STANDARD, type Choice, type Draft, type Level, type Sheet } from './rules'
import { addDrafts, deleteDraft, loadDrafts, saveDraft } from './storage'
import { saveFile } from './save-file'
import { useUpdater } from './updates/use-updater'
import { UpdatePanel } from './updates/panel'
import { version as APP_VERSION } from '../package.json'
import { DetailButton, DetailProvider, Dialog } from './detail-dialog'
import { itemContext, type DetailSection } from './details'
import { RuleMark, RuleModifier, RuleText } from './rule-display'
import { itemEffectFor } from './item-effects'
import { ReferenceBrowser } from './reference-browser'
import { normalizeName } from './reference'
import { AttackRows, CharacterSheet, InventoryState, MagicStats } from './sheet'
import { Adventures } from './adventures'
import { emptyProgression, recordProgression, type JournalAction } from './progression'
import { PdfExportDialog } from './pdf-export-dialog'
import type { PdfExportOptions } from './pdf/reference-sheet'
import type { PdfResolvedDescriptions } from './pdf/descriptions'
import { App as CapacitorApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { nextBackAction } from './android-back'
import { closeTopBackHandler } from './back-handlers'

const ART = import.meta.env.BASE_URL + 'art/adventurer.webp'
const STAGES = [
  {id:'setup',name:'Кампания',icon:Compass},
  {id:'origin',name:'Происхождение',shortName:'Проис­хождение',icon:Flame},
  {id:'abilities',name:'Характеристики',shortName:'Характе­ристики',icon:Activity},
  {id:'level:1',name:'Развитие',icon:Swords},
  {id:'story',name:'Анкета',icon:ScrollText},
]
const TITLES:Record<string,[string,string]> = {
  setup:['Начало пути','Выберите правила кампании и уровень, с которого начнётся история вашего героя.'],
  origin:['Происхождение','Решите, кто ваш герой, где он вырос и чему научился.'],
  abilities:['Характеристики','Распределите шесть показателей, которые определяют возможности героя.'],
  story:['Последние штрихи','Дайте герою имя, добавьте историю и подготовьте снаряжение к приключению.'],
  sheet:['Лист персонажа','Все выбранные способности и игровые показатели героя.'],
}
const RULES_URL='https://www.dndbeyond.com/srd'
const LICENSE_URL='https://creativecommons.org/licenses/by/4.0/legalcode'
const CLASSES_ICONS:Record<string,typeof Sword>={barbarian:Swords,bard:Feather,cleric:Sparkles,druid:Flame,fighter:Sword,monk:Activity,paladin:Shield,ranger:Compass,rogue:Feather,sorcerer:Flame,warlock:Gem,wizard:BookOpen}
type Change = (action:(draft:Draft)=>Draft)=>void

// Персонаж «начат», если заполнено хоть что-то, что смена редакции уничтожит.
const characterExists = (draft:Draft) =>
  !!(draft.species||draft.background||draft.levels[0]?.classId||draft.base.length||
    draft.name.trim()||draft.portrait||draft.appearance.trim()||draft.story.trim()||draft.bonds.trim()||draft.goals.trim()||draft.alignment||
    draft.bonusGear.length||draft.bonusGold||draft.spentGold||
    draft.otherCoins.cp||draft.otherCoins.sp||draft.otherCoins.ep||draft.otherCoins.pp||
    draft.customRules||(draft.progression?.journal.length??0)>0||(draft.progression?.quests.length??0)>0)

function Brand() {
  return <span className="brand"><span className="brand-mark"><Dice5 size={25} strokeWidth={1.75} /></span><span>Кузница <strong>персонажей</strong><small>РЕДАКТОР D&D</small></span></span>
}

function ChoiceField({choice,change,sheet}:{choice:Choice;change:(value:string[])=>void;sheet:Sheet}) {
  const [search,setSearch]=useState('')
  const [open,setOpen]=useState(false)
  const match=normalizeName(search)
  const visible=choice.options.filter(option=>[option.name,option.id,option.description].some(value=>value&&normalizeName(value).includes(match)))
  const many=choice.options.length>10
  const toggle=(id:string)=>{
    if(choice.value.includes(id))change(choice.value.filter(value=>value!==id))
    else if(choice.count===1){change([id]);setOpen(false)}
    else if(choice.value.length<choice.count)change([...choice.value,id])
  }
  return <fieldset className="choice-field">
    <legend>{choice.name} <span>{choice.optional?'по желанию':choice.value.length+'/'+choice.count}</span></legend>
    {many&&<button type="button" className="select-opener" aria-expanded={open} onClick={()=>setOpen(!open)}>
      {choice.value.length?choice.value.map(value=>choice.options.find(option=>option.id===value)?.name).join(', '):'Выбрать…'}<ChevronDown size={17}/></button>}
    {(!many||open)&&<>
      {many&&<label className="search-field"><Search size={16}/><input aria-label={'Поиск · '+choice.name} value={search} placeholder="Поиск" onChange={e=>setSearch(e.target.value)}/></label>}
      <div className={many?'choice-list scroll-list':'choice-list'}>
        {visible.map(option=><div className="choice-option" key={option.id}>
          <button type="button" aria-pressed={choice.value.includes(option.id)} className="choice-chip" disabled={choice.count>1&&choice.value.length>=choice.count&&!choice.value.includes(option.id)} onClick={()=>toggle(option.id)} title={option.description}>
            {choice.value.includes(option.id)?<Check size={14}/>:<span className="choice-dot"/>}<span><RuleText text={option.name}/>{option.description && <small><RuleText text={option.description}/></small>}</span>
          </button>
          {(option.detailRef||option.url||option.detail||option.description)&&<DetailButton className="spell-info" edition={sheet.edition}
            name={option.name} entry={option.detailRef} source={option.source} url={option.url}
            note={option.detailRef?undefined:option.detail??option.description}/>}
        </div>)}
        {visible.length===0&&<p className="muted empty">Нет совпадений.</p>}
      </div>
    </>}
  </fieldset>
}

function Choices({choices,onChange,sheet}:{choices:Choice[];onChange:(id:string,value:string[])=>void;sheet:Sheet}) {
  return <div className="choices">{choices.map(choice=><ChoiceField key={choice.id} choice={choice} change={value=>onChange(choice.id,value)} sheet={sheet}/>)}</div>
}

function Panel({title,icon:Icon,children,description}:{title:string;icon?:typeof Compass;children:ReactNode;description?:string}) {
  return <section className="panel">
    <div className="panel-heading">{Icon&&<span className="panel-icon"><Icon size={19}/></span>}<div><h2>{title}</h2>{description&&<p>{description}</p>}</div></div>
    {children}
  </section>
}

function Stepper({value,change,label,min=1,max=20}:{value:number;change:(value:number)=>void;label:string;min?:number;max?:number}) {
  return <div className="stepper">
    <button type="button" className="icon-button" onClick={()=>change(value-1)} disabled={value<=min} aria-label={'Уменьшить · '+label}><Minus size={16}/></button>
    <input type="number" aria-label={label} inputMode="numeric" min={min} max={max} value={value} onChange={event=>{const next=Number(event.target.value); if(Number.isInteger(next)&&next>=min&&next<=max)change(next)}}/>
    <button type="button" className="icon-button" onClick={()=>change(value+1)} disabled={value>=max} aria-label={'Увеличить · '+label}><Plus size={16}/></button>
  </div>
}

function Setup({draft,update,edition,locked}:{draft:Draft;update:Change;edition:(value:Edition)=>void;locked:boolean}) {
  return <>
    <Panel title="Правила кампании" icon={BookOpen} description="Выберите редакцию, по которой вы будете играть.">
      <div className="edition-grid">
        {(['2024','2014'] as const).map(year=><button key={year} type="button" aria-pressed={draft.edition===year} disabled={locked&&draft.edition!==year} className="edition-card" onClick={()=>edition(year)}>
          <span className="edition-icon">{year==='2024'?<BookOpen size={22} strokeWidth={1.65}/>:<ScrollText size={22} strokeWidth={1.65}/>}</span>
          <span><strong>D&D {year}</strong><small>{year==='2024'?'Обновлённые правила':'Классические правила 5e'}</small></span>
          <span className="radio-indicator">{draft.edition===year&&<Check size={12}/>}</span>
        </button>)}
      </div>
      <label className="field campaign-sources">Материалы кампании
        <select value={enabledContent(draft.options.content)} onChange={event=>{const content=event.target.value as Draft['options']['content'];update(d=>({...d,options:{...d.options,content}}))}}>
          <option value="official">Официальные книги и дополнения</option><option value="srd">Открытые правила SRD</option><option value="all">Всё из справочника, включая Homebrew</option>
        </select>
      </label>
      {locked&&<p className="field-note">Редакция закреплена за этим героем. Другую редакцию можно выбрать при создании нового персонажа.</p>}
      {draft.edition==='2014'&&<div className="setting-row">
        <label><input type="checkbox" checked={draft.options.feats} onChange={event=>{const checked=event.target.checked;update(d=>({...d,options:{...d.options,feats:checked}}))}}/> Черты разрешены</label>
        <label><input type="checkbox" checked={draft.options.multiclass} onChange={event=>{const checked=event.target.checked;update(d=>({...d,options:{...d.options,multiclass:checked}}))}}/> Мультиклассирование разрешено</label>
      </div>}
    </Panel>
    <Panel title="Уровень персонажа" icon={Activity} description="Можно начать с 1-го уровня или сразу создать опытного героя.">
      <div className="level-setting">
        <div><label id="target-label">Целевой уровень</label><p>{draft.target===1?'Первый шаг к приключениям':draft.target<=4?'Начинающий искатель приключений':draft.target<=10?'Защитник королевства':draft.target<=16?'Герой мира':'Мастер своего дела'}</p></div>
        <Stepper label="Целевой уровень" value={draft.target} change={target=>update(d=>({...d,target}))}/>
      </div>
      <div className="level-scale" aria-label="Быстрый выбор уровня">
        {[1,5,10,15,20].map(level=><button type="button" key={level} aria-pressed={draft.target===level} className={draft.target===level?'active':''} onClick={()=>update(d=>({...d,target:level}))}>{level}</button>)}
      </div>
    </Panel>
  </>
}

function OptionCard({option,active,onClick,icon:Icon}:{option:Option;active:boolean;onClick:()=>void;icon?:typeof Compass}) {
  return <button type="button" className="option-card" aria-pressed={active} onClick={onClick}>
    <span className="option-card-title">{Icon&&<Icon size={19}/>}<strong>{option.name}</strong>{active&&<Check size={16} className="option-check"/>}</span>
    {option.description&&<small><RuleText text={option.description}/></small>}
  </button>
}

function OriginOptions({options,value,change,iconFor,searchLabel,edition,section}:{options:Option[];value?:string;change:(value:string)=>void;iconFor?:(id:string)=>typeof Sword|undefined;searchLabel:string;edition:Edition;section:DetailSection}) {
  const [query,setQuery]=useState('')
  const [limit,setLimit]=useState(24)
  const words=normalizeName(query)
  const results=options.filter(option=>normalizeName([option.name,option.id,option.source].filter(Boolean).join(' ')).includes(words))
  return <>
    {options.length>10&&<label className="search-field origin-search"><Search size={16}/><input aria-label={searchLabel} placeholder={searchLabel} value={query} onChange={event=>{setQuery(event.target.value);setLimit(24)}}/></label>}
    <div className={'option-grid '+(iconFor?'classes-grid':'')}>
      {results.slice(0,limit).map(option=><div className="origin-card" key={option.id}>
        <OptionCard option={{...option,description:option.description??option.source}} active={value===option.id} icon={iconFor?.(option.id)} onClick={()=>change(option.id)}/>
        <DetailButton edition={edition} name={option.name} entry={{section,id:option.id}} url={option.url} source={option.source}/>
      </div>)}
    </div>
    {results.length===0&&<p className="field-note">Нет совпадений.</p>}
    {results.length>limit&&<button type="button" className="secondary more-options" onClick={()=>setLimit(limit+24)}>Показать ещё · {results.length-limit}</button>}
  </>
}
function Origin({draft,sheet,update}:{draft:Draft;sheet:Sheet;update:Change}) {
  return <>
    <Panel title={draft.edition==='2014'?'Народ':'Вид персонажа'} icon={Flame}>
      <OriginOptions edition={draft.edition} section="species" options={sheet.catalog.species} value={draft.species} searchLabel="Поиск происхождения" change={species=>update(d=>({...d,species}))}/>
    </Panel>
    <Panel title="Предыстория" icon={ScrollText}>
      <OriginOptions edition={draft.edition} section="backgrounds" options={sheet.catalog.backgrounds} value={draft.background} searchLabel="Поиск предыстории" change={background=>update(d=>({...d,background}))}/>
    </Panel>
    <Panel title="Начальный класс" icon={Swords}>
      <OriginOptions edition={draft.edition} section="classes" options={sheet.catalog.classes} value={draft.levels[0]?.classId} searchLabel="Поиск класса" iconFor={id=>CLASSES_ICONS[id]??Gem}
        change={classId=>update(d=>withLevel(d,1,{...d.levels[0],classId,choices:d.levels[0]?.choices??{}}))}/>
    </Panel>
    {!!sheet.choices[0]?.length&&<Panel title="Детали происхождения" icon={Gem}><Choices choices={sheet.choices[0]} onChange={(id,value)=>update(d=>({...d,origin:{...d.origin,[id]:value}}))} sheet={sheet}/></Panel>}
  </>
}

function Abilities({draft,sheet,update}:{draft:Draft;sheet:Sheet;update:Change}) {
  const source=draft.method==='roll'?draft.rolls:STANDARD
  const base=draft.base.length===6?draft.base:draft.method==='points'?[8,8,8,8,8,8]:[0,0,0,0,0,0]
  const originChoices=sheet.choices[-1]??[]
  const backgroundBoost=originChoices.find(choice=>choice.id==='boost-method')?.value[0]
  const assigned=base.filter(value=>value>0)
  const pool=[...source]
  for(const value of assigned){
    const index=pool.indexOf(value)
    if(index>=0)pool.splice(index,1)
  }
  const primary=sheet.catalog.classes.find(cls=>cls.id===draft.levels[0]?.classId)?.primary??[]
  const automatic=()=>{
    const indexes=[...primary.map(id=>abilities.indexOf(id)),...abilities.map((id,index)=>primary.includes(id)?-1:index).filter(index=>index>=0)]
    const sorted=[...source].sort((a,b)=>b-a)
    const next=[0,0,0,0,0,0]
    indexes.forEach((index,i)=>next[index]=sorted[i])
    update(d=>({...d,base:next}))
  }
  return <>
    <Panel title="Метод распределения" icon={Dice5}>
      <div className="segmented">{([['array','Стандартный набор'],['points','27 очков'],['roll','Броски кубиков']] as const).map(([id,name])=>
        <button type="button" aria-pressed={draft.method===id} key={id} onClick={()=>update(d=>id===d.method?d:{...d,method:id,base:id==='points'?[8,8,8,8,8,8]:[]})}>{name}</button>)}</div>
      <div className="score-help">
        <div><strong>{draft.method==='points'?'Очки: '+(27-pointCost(base))+' / 27':draft.method==='roll'?(draft.rolls.join(' · ')||'Броски ещё не сделаны'):STANDARD.join(' · ')}</strong>
        <p>{draft.method==='points'?'Базовые значения от 8 до 15.':draft.method==='roll'?'Для каждой характеристики бросьте 4к6 и сложите три лучших.':'Используйте каждое из шести значений один раз.'}</p></div>
        {draft.method==='roll'&&!draft.rolls.length&&<button type="button" className="secondary" onClick={()=>update(d=>({...d,rolls:rollScores(),base:[]}))}><Dice5 size={16}/> Бросить 4к6</button>}
        {draft.method!=='points'&&source.length===6&&<button type="button" className="secondary" onClick={automatic}><Sparkles size={16}/> Распределить</button>}
      </div>
      <div className="ability-grid">{abilities.map((id,index)=>{
        const changes:[string,number][]=[['Происхождение',sheet.originValues[id]-sheet.baseValues[id]],
          ['Развитие',sheet.progressionValues[id]-sheet.originValues[id]],['Снаряжение',sheet.values[id]-sheet.progressionValues[id]]]
        return <div className="ability-card" key={id}>
        <span>{abilityName[id]}</span><small>{primary.includes(id)?'Основная характеристика':' '}</small>
        {draft.method==='points'
          ?<Stepper label={abilityName[id]} min={8} max={15} value={base[index]} change={value=>{const next=[...base];next[index]=value;if(pointCost(next)<=27)update(d=>({...d,base:next}))}}/>
          :<select aria-label={abilityName[id]} value={base[index]} onChange={e=>{const next=[...base];next[index]=Number(e.target.value);update(d=>({...d,base:next}))}}><option value={0}>—</option>{[...new Set([...pool,base[index]].filter(value=>value>0))].sort((a,b)=>b-a).map(value=><option key={value}>{value}</option>)}</select>}
        <strong>{base[index]?<><RuleMark kind="stat" value={sheet.values[id]}/>{' · '}<RuleModifier value={sheet.mods[id]}/></>:'—'}</strong>
        {!!base[index]&&<ul className="ability-breakdown"><li>База {sheet.baseValues[id]}</li>{changes.filter(([,value])=>value!==0).map(([label,value])=><li key={label}>{label} <RuleModifier value={value}/></li>)}</ul>}
      </div>})}</div>
    </Panel>
    {originChoices.length>0&&<Panel title="Прибавки происхождения" icon={Sparkles}>
      <Choices choices={originChoices} onChange={(id,value)=>update(d=>({...d,origin:{...d.origin,[id]:value}}))} sheet={sheet}/>
      {backgroundBoost==='1-1-1'&&sheet.background&&<p className="field-note">Автоматические прибавки предыстории: <RuleText text={sheet.background.scores.map(id=>abilityName[id]+' +1').join(' · ')}/></p>}
    </Panel>}
  </>
}

function withLevel(draft:Draft,level:number,value:Level) {
  const levels=[...draft.levels]
  levels[level-1]=value
  return {...draft,levels}
}

function Advancement({draft,sheet,preview,update,level,navigate}:{draft:Draft;sheet:Sheet;preview:Sheet;update:Change;level:number;navigate?:(step:string)=>void}) {
  const row=draft.levels[level-1]
  const cls=sheet.catalog.classes.find(entry=>entry.id===row?.classId)
  const earlier=useMemo(()=>level>1?derive({...draft,target:level-1}):null,[draft,level])
  const activeClasses=earlier?sheet.catalog.classes.filter(entry=>earlier.classLevels[entry.id]):[]
  const unavailable=(candidate:ClassInfo)=>{
    if(!earlier||activeClasses.some(entry=>entry.id===candidate.id))return ''
    if(!draft.options.multiclass&&activeClasses.length)return 'Нужно разрешение на мультиклассирование'
    const unmet=[...new Set(activeClasses.flatMap(entry=>multiclassRequirements(entry,candidate,earlier.progressionValues)))]
    return unmet.length?'Требуется: '+unmet.join(', '):''
  }
  const setLevel=(action:(previous:Level)=>Level)=>update(d=>withLevel(d,level,action(d.levels[level-1]??{classId:cls?.id??'',choices:{}})))
  const choose=(id:string,value:string[])=>setLevel(previous=>({...previous,choices:{...previous.choices,[id]:value}}))
  const entries=preview.choices[level]??[]
  const levelIssues=preview.issues.filter(issue=>issue.step===level)
  return <>
    {navigate&&<div className="development-nav" aria-label="Уровни развития">
      {Array.from({length:draft.target},(_,i)=>i+1).map(index=>{
        const selected=draft.levels[index-1]?.classId
        const complete=selected&&!sheet.issues.some(issue=>issue.step===index)
        return <button type="button" key={index} aria-label={'Уровень '+index} aria-current={index===level?'step':undefined} className={complete?'complete':''} onClick={()=>navigate?.('level:'+index)}>{index}{complete&&<Check size={11}/>}</button>
      })}
    </div>}
    <Panel title={level===1?'Начальный класс':'Класс на этом уровне'} icon={Swords}>
      {level===1&&cls?<div className="selected-class"><div className="detail-row"><strong>{cls.name}</strong>
        <DetailButton edition={draft.edition} name={cls.name} entry={{section:'classes',id:cls.id}}/></div>
        <p>{cls.description&&<RuleText text={cls.description}/>}</p><button type="button" className="text-button" onClick={()=>navigate?.('origin')}>Изменить класс</button></div>
        :<div className="option-grid classes-grid">{sheet.catalog.classes.map(candidate=>{
          const reason=unavailable(candidate)
          return <div className="origin-card" key={candidate.id}><button type="button" className="option-card" aria-pressed={cls?.id===candidate.id} disabled={!!reason}
            onClick={()=>setLevel(previous=>!navigate&&previous.classId!==candidate.id?{classId:candidate.id,choices:{}}:{...previous,classId:candidate.id,hpRoll:previous.classId===candidate.id?previous.hpRoll:undefined})}>
            <span className="option-card-title"><strong>{candidate.name}</strong>{cls?.id===candidate.id&&<Check size={15}/>}</span><small><RuleText text={reason||'Уровень класса '+((earlier?.classLevels[candidate.id]??0)+1)} kind={reason?'condition':'stat'}/></small>
          </button><DetailButton edition={draft.edition} name={candidate.name} entry={{section:'classes',id:candidate.id}}/></div>
        })}</div>}
    </Panel>
    {level>1&&cls&&!unavailable(cls)&&<Panel title="Прирост хитов" icon={Heart}>
      <div className="segmented">
        <button type="button" aria-pressed={row?.hpMode!=='roll'} onClick={()=>setLevel(previous=>({...previous,hpMode:'fixed'}))}>Фиксированный · {cls.hp/2+1}</button>
        <button type="button" aria-pressed={row?.hpMode==='roll'} onClick={()=>setLevel(previous=>({...previous,hpMode:'roll'}))}>Бросок 1к{cls.hp}</button>
      </div>
      {row?.hpMode==='roll'&&<div className="inline-actions">{row.hpRoll?<strong>Выпало {row.hpRoll}</strong>:<button type="button" className="secondary" onClick={()=>setLevel(previous=>({...previous,hpRoll:rollDie(cls.hp)}))}><Dice5 size={16}/> Бросить кость хитов</button>}</div>}
    </Panel>}
    {!!preview.gained[level]?.length&&<Panel title="Полученные способности" icon={Sparkles}><div className="gain-list">
      {preview.gained[level].map((feature,index)=><div className="detail-row" key={feature.name+index}><span>{feature.name}</span>
        <DetailButton edition={sheet.edition} name={feature.name} entry={feature.detailRef} source={feature.source} url={feature.url} note={feature.detail}/></div>)}
    </div></Panel>}
    {entries.length>0&&<Panel title="Выборы уровня" icon={Gem}><Choices key={level+':'+cls?.id} choices={entries} onChange={choose} sheet={preview}/>
      {cls&&row?.choices['starting-gear']?.[0]==='cash'&&draft.edition==='2014'&&<div className="inline-actions">{row.choices['wealth-roll']?.[0]?<strong>Результат: {row.choices['wealth-roll'][0]}</strong>:<button type="button" className="secondary" onClick={()=>choose('wealth-roll',[String(Array.from({length:goldDice14(cls.id)},()=>rollDie(4)).reduce((a,b)=>a+b,0))])}><Dice5 size={16}/> Бросить начальное золото</button>}</div>}
    </Panel>}
    {levelIssues.length>0&&<ul className="live-issues field-note">{levelIssues.map((issue,index)=><li key={index}>{issue.message}</li>)}</ul>}
    {(cls||earlier)&&<LevelResult sheet={preview} earlier={earlier}/>}
  </>
}

function LevelUp({draft,sheet,close,save}:{draft:Draft;sheet:Sheet;close:()=>void;save:(candidate:Draft,title:string)=>Promise<boolean>}) {
  const level=draft.target+1
  const [candidate,setCandidate]=useState<Draft>(()=>({...draft,target:level,levels:draft.levels.slice(0,draft.target)}))
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  const next=useMemo(()=>derive(candidate),[candidate])
  const extras=Object.entries(next.choices).flatMap(([key,choices])=>{
    const step=Number(key)
    if(step>=level)return []
    const prior=sheet.choices[step]??[]
    const changed=choices.filter(choice=>{
      const before=prior.find(entry=>entry.id===choice.id)
      return !before||before.count!==choice.count||before.value.some(value=>!choice.options.some(option=>option.id===value))
    })
    return changed.length?[{step,choices:changed}]:[]
  })
  const otherIssues=next.issues.filter(issue=>issue.step!==level)
  const className=next.catalog.classes.find(cls=>cls.id===candidate.levels[level-1]?.classId)?.name
  const confirm=async()=>{
    if(saving||!className||!next.ready||next.completedLevel!==level)return
    setSaving(true);setError('')
    try{
      const saved=await save(candidate,`${className}: уровень ${level}`)
      if(!saved)setError('Черновик изменён в другой вкладке. Закройте окно и перезагрузите страницу, чтобы не потерять чужие правки.')
    }
    catch{setError('Не удалось сохранить новый уровень. Попробуйте ещё раз.')}
    finally{setSaving(false)}
  }
  return <Dialog title={'Повышение до уровня '+level} wide busy={saving} close={close}>
    <DetailProvider sheet={next}><div className="level-up">
      <p className="muted">Выберите класс и новые способности. Лист изменится только после сохранения.</p>
      <Panel title="Характеристики" icon={Activity}><div className="level-up-abilities">
        {abilities.map(id=>{
          const before=sheet.values[id],after=next.values[id],changed=after!==before
          return <div key={id} className={'level-up-ability'+(changed?' changed':'')}>
            <span>{abilityName[id]}</span>
            <RuleMark kind="stat" value={before}/><RuleModifier value={Math.floor((before-10)/2)}/>
            {changed&&<><span aria-hidden="true">→</span><RuleMark kind="stat" value={after}/><RuleModifier value={Math.floor((after-10)/2)}/></>}
          </div>
        })}
      </div></Panel>
      <fieldset className="level-up-fields" disabled={saving}>
        <Advancement draft={candidate} sheet={next} preview={next} update={setCandidate} level={level}/>
        {extras.map(({step,choices})=><Panel key={step} title={step<=0?'Новые выборы происхождения':`Дополнительные выборы уровня ${step}`} icon={Gem}>
          <Choices choices={choices} sheet={next} onChange={(id,value)=>setCandidate(current=>step<=0?{...current,origin:{...current.origin,[id]:value}}:
            withLevel(current,step,{...current.levels[step-1],choices:{...current.levels[step-1].choices,[id]:value}}))}/>
        </Panel>)}
      </fieldset>
      {otherIssues.length>0&&<ul className="live-issues field-note">{otherIssues.map((issue,index)=><li key={index}>{issue.message}</li>)}</ul>}
      {error&&<p className="warning" role="alert">{error}</p>}
      <div className="adventure-actions"><button type="button" className="secondary" disabled={saving} onClick={close}>Отмена</button>
        <button type="button" className="primary" disabled={saving||!next.ready||next.completedLevel!==level} onClick={()=>void confirm()}>{saving?'Сохраняем…':'Сохранить уровень '+level}</button></div>
    </div></DetailProvider>
  </Dialog>
}

function LevelResult({sheet,earlier}:{sheet:Sheet;earlier:Sheet|null}) {
  const previous=new Set(earlier?[...earlier.profs,...earlier.tools,...earlier.skills.filter(skill=>skill.proficient).map(skill=>skill.name)]:[])
  const gains=[...new Set([...sheet.profs,...sheet.tools,...sheet.skills.filter(skill=>skill.proficient).map(skill=>skill.name)])].filter(name=>!previous.has(name))
  const expertise=sheet.skills.filter(skill=>skill.expert&&!earlier?.skills.some(prior=>prior.id===skill.id&&prior.expert))
  const classes=Object.entries(sheet.classLevels).map(([id,level])=>`${sheet.catalog.classes.find(cls=>cls.id===id)?.name??id} ${level}`)
  return <section className="panel live-result" aria-label="Итог на этом уровне">
    <h2>Итог на этом уровне</h2>
    <p>{classes.join(' · ')||'Класс ещё не выбран'}</p>
    <p aria-live="polite">Максимум хитов <RuleMark kind="stat" value={sheet.hp}/> · Бонус мастерства <RuleModifier value={sheet.proficiency}/></p>
    {gains.length>0&&<p>Новые владения · {gains.join(', ')}</p>}
    {expertise.length>0&&<p>Новая компетентность · {expertise.map(skill=>skill.name).join(', ')}</p>}
    <MagicResult sheet={sheet}/>
    {sheet.resources.length>0&&<ul>{sheet.resources.map(({name,source},index)=><li key={index}>{source} · <RuleText text={name}/></li>)}</ul>}
  </section>
}

function MagicResult({sheet}:{sheet:Sheet}) {
  return <>
    {sheet.magic.map((source,index)=><p key={index}>{source.name} · <MagicStats source={source}/></p>)}
    {sheet.slots.length>0&&<p>Ячейки · {sheet.slots.map((count,index)=><RuleMark key={index} kind="magic" value={`${index+1} ур. × ${count}`}/>)}</p>}
    {sheet.pact&&<p>Магия договора · <RuleMark kind="magic" value={`${sheet.pact.level} ур. × ${sheet.pact.count}`}/></p>}
  </>
}

function GearEditor({draft,sheet,update}:{draft:Draft;sheet:Sheet;update:Change}) {
  const [search,setSearch]=useState('')
  const [custom,setCustom]=useState('')
  const [quantity,setQuantity]=useState(1)
  const mundaneArmor=sheet.armorItems.filter(item=>!sheet.itemEffects[item.id]?.effect.armor)
  // При авто-выборе показываем, какой доспех надет на самом деле.
  const autoArmor=draft.armor==='auto'?sheet.armorItems.find(item=>item.id===sheet.armorId):undefined
  const [buy,setBuy]=useState(false)
  const options=search.trim()?sheet.catalog.items.filter(item=>item.id!=='unarmed'&&!isLegacyItemAlias(draft.edition,item.id)&&[item.name,itemLabel(item)].some(name=>name.toLowerCase().includes(search.trim().toLowerCase()))).slice(0,25):[]
  const add=(item:Pick<Item,'id'|'name'|'cost'>)=>{
    const cost=buy?priceInGold(item.cost):0
    if(cost*quantity>sheet.gold)return
    update(d=>({...d,bonusGear:[...d.bonusGear,{id:item.id,name:item.name,quantity,price:cost*quantity}],spentGold:d.spentGold+cost*quantity}))
    setSearch('');setCustom('');setQuantity(1)
  }
  const remove=(index:number)=>update(d=>{
    const removed=d.bonusGear[index]
    const last=removed&&((sheet.items.find(item=>item.id===removed.id)?.quantity??0)<=removed.quantity)
    const magicWeaponTargets=last&&d.magicWeaponTargets?Object.fromEntries(Object.entries(d.magicWeaponTargets).filter(([id,target])=>id!==removed.id&&target!==removed.id)):d.magicWeaponTargets
    const magicWeaponBonuses=last&&d.magicWeaponBonuses?Object.fromEntries(Object.entries(d.magicWeaponBonuses).filter(([id])=>id!==removed.id)):d.magicWeaponBonuses
    const magicArmorTargets=last&&d.magicArmorTargets?Object.fromEntries(Object.entries(d.magicArmorTargets).filter(([id,target])=>id!==removed.id&&target!==removed.id)):d.magicArmorTargets
    const magicArmorBonuses=last&&d.magicArmorBonuses?Object.fromEntries(Object.entries(d.magicArmorBonuses).filter(([id])=>id!==removed.id)):d.magicArmorBonuses
    const magicArmorChoices=last&&d.magicArmorChoices?Object.fromEntries(Object.entries(d.magicArmorChoices).filter(([id,choice])=>id!==removed.id&&choice!==removed.id)):d.magicArmorChoices
    const magicItemBases=last&&d.magicItemBases?Object.fromEntries(Object.entries(d.magicItemBases).filter(([id])=>id!==removed.id)):d.magicItemBases
    const magicItemBonuses=last&&d.magicItemBonuses?Object.fromEntries(Object.entries(d.magicItemBonuses).filter(([id])=>id!==removed.id)):d.magicItemBonuses
    return {...d,bonusGear:d.bonusGear.filter((_,i)=>index!==i),spentGold:Math.max(0,d.spentGold-(removed?.price??0)),armor:last&&d.armor===removed.id?'auto':d.armor,activeMagic:last?d.activeMagic?.filter(id=>id!==removed.id):d.activeMagic,heldMagic:last?d.heldMagic?.filter(id=>id!==removed.id):d.heldMagic,magicWeaponTargets,magicWeaponBonuses,magicArmorTargets,magicArmorBonuses,magicArmorChoices,magicItemBases,magicItemBonuses,magicShield:last&&(removed.id===d.magicShield||removed.id==='shield')?'':d.magicShield,magicShieldChoice:last&&removed.id==='shield-1-2-or-3'?undefined:d.magicShieldChoice,giantBeltVariant:last&&removed.id==='belt-of-giant-strength'?undefined:d.giantBeltVariant}
  })
  const setActiveItem=(id:string,active:boolean)=>update(d=>{
    const family=itemEffectFor(id)?.spell?.family
    const activeMagic=(d.activeMagic??[]).filter(entry=>entry!==id&&!(active&&family&&itemEffectFor(entry)?.spell?.family===family))
    if(active)activeMagic.push(id)
    return {...d,activeMagic,heldMagic:d.heldMagic?.filter(entry=>activeMagic.includes(entry))}
  })
  return <>
    <div className="coin-grid">
      {([['cp','Медные'],['sp','Серебряные'],['ep','Электрум'],['pp','Платиновые']] as const).map(([code,title])=><label key={code}>{title}<input type="number" min="0" max="9999999" value={draft.otherCoins[code]} onChange={e=>{const n=Math.max(0,Math.min(9999999,Math.floor(Number(e.target.value)||0)));update(d=>({...d,otherCoins:{...d.otherCoins,[code]:n}}))}}/></label>)}
      <label>Добавить золотые<input type="number" min="0" max="9999999" value={draft.bonusGold} onChange={e=>{const bonusGold=Math.max(0,Math.min(9999999,Math.floor(Number(e.target.value)||0)));update(d=>({...d,bonusGold}))}}/></label>
    </div>
    <p className="mint">Всего золота: <strong><RuleMark kind="condition" value={sheet.gold.toLocaleString('ru')+' зм'}/></strong></p>
    {sheet.items.length>0&&<div className="inventory-list">{sheet.items.map(item=><div key={item.id}><span><RuleText text={item.name}/></span><small><InventoryState sheet={sheet} item={item}/></small>
      <DetailButton edition={sheet.edition} name={item.name} entry={{section:'items',id:item.id}} characterItem/></div>)}</div>}
    <div className="gear-add">
      <label className="search-field"><Search size={16}/><input aria-label="Поиск снаряжения" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Найти предмет в каталоге"/></label>
      <Stepper label="Количество предметов" value={quantity} change={setQuantity} max={999}/>
      <label className="toggle"><input type="checkbox" checked={buy} onChange={e=>setBuy(e.target.checked)}/> Покупка</label>
    </div>
    {search.length>0&&<div className="gear-results">{options.length?options.map(item=><div className="detail-row" key={item.id}>
      <button type="button" className="secondary" disabled={buy&&(!priceInGold(item.cost)||priceInGold(item.cost)*quantity>sheet.gold)} onClick={()=>add({...item,name:itemLabel(item)})}><Plus size={15}/>{itemLabel(item)}{item.cost&&<small><RuleMark kind="condition" value={typeof item.cost==='number'?item.cost+' зм':item.cost}/></small>}</button>
      <DetailButton edition={sheet.edition} name={itemLabel(item)} entry={{section:'items',id:item.id}}/>
    </div>):<p className="muted">Предмет не найден.</p>}</div>}
    <div className="custom-gear"><input aria-label="Название своего предмета" value={custom} onChange={e=>setCustom(e.target.value)} maxLength={120} placeholder="Предмет от мастера"/><button type="button" className="secondary" disabled={!custom.trim()} onClick={()=>add({id:'custom-'+custom.trim().toLowerCase(),name:custom.trim()})}><Plus size={16}/> Добавить</button></div>
    {draft.bonusGear.map((item,index)=><div className="removable" key={item.id+index}><span>{item.name} × {item.quantity}</span><button type="button" className="icon-button" aria-label={'Убрать '+item.name} onClick={()=>remove(index)}><Trash2 size={15}/></button></div>)}
    {!!draft.spentGold&&<label className="field">Потрачено золота<input type="number" min="0" step=".01" value={draft.spentGold} onChange={e=>{const spentGold=Math.max(0,Number(e.target.value)||0);update(d=>({...d,spentGold}))}}/></label>}
    <div className="settings-stack">
      <label className="field">Надетый доспех<select value={draft.armor} onChange={e=>{const armor=e.target.value;update(d=>({...d,armor}))}}><option value="auto">Автоматически{autoArmor?' · '+itemLabel(autoArmor):''}</option><option value="none">Без доспеха</option>{draft.armor!=='auto'&&draft.armor!=='none'&&!sheet.armorItems.some(item=>item.id===draft.armor)&&<option value={draft.armor}>Выбранный доспех недоступен</option>}{sheet.armorItems.map(item=><option key={item.id} value={item.id}>{itemLabel(item)}</option>)}</select></label>
      {!!sheet.classLevels.pugilist&&<><label className="toggle"><input type="checkbox" checked={!!draft.pugilistFisticuffs} onChange={e=>{const pugilistFisticuffs=e.target.checked;update(d=>({...d,pugilistFisticuffs}))}}/> В руках нет оружия или только простое рукопашное / импровизированное оружие</label>{draft.pugilistFisticuffs&&!sheet.pugilistFisticuffsActive&&<p className="field-note">Кулачный бой не применяется со щитом, средним или тяжёлым доспехом.</p>}</>}
      {draft.edition==='2024'&&[1,2,3].filter(bonus=>sheet.items.some(item=>item.id==='armor-'+bonus)).map(bonus=>{
        const id='armor-'+bonus,selected=draft.magicArmorTargets?.[id]??''
        return <label className="field" key={id}>Тип для доспеха +{bonus}<select value={mundaneArmor.some(item=>item.id===selected)?selected:''} onChange={e=>{const target=e.target.value;update(d=>({...d,magicArmorTargets:{...d.magicArmorTargets,[id]:target}}))}}><option value="">Не выбран</option>{mundaneArmor.map(item=><option key={item.id} value={item.id}>{itemLabel(item)}</option>)}</select></label>
      })}
      {sheet.items.some(item=>item.id==='armor-1-2-or-3')&&<>
        <label className="field">Бонус общего магического доспеха<select value={draft.magicArmorBonuses?.['armor-1-2-or-3']||''} onChange={e=>{const bonus=Number(e.target.value);update(d=>({...d,magicArmorBonuses:{...d.magicArmorBonuses,'armor-1-2-or-3':bonus}}))}}><option value="">Не выбран</option>{[1,2,3].map(bonus=><option key={bonus} value={bonus}>+{bonus}</option>)}</select></label>
        <label className="field">Тип общего магического доспеха<select value={mundaneArmor.some(item=>item.id===draft.magicArmorTargets?.['armor-1-2-or-3'])?draft.magicArmorTargets?.['armor-1-2-or-3']??'':''} onChange={e=>{const target=e.target.value;update(d=>({...d,magicArmorTargets:{...d.magicArmorTargets,'armor-1-2-or-3':target}}))}}><option value="">Не выбран</option>{mundaneArmor.map(item=><option key={item.id} value={item.id}>{itemLabel(item)}</option>)}</select></label>
      </>}
      {draft.edition==='2024'&&Object.entries(sheet.magicArmors).map(([id,variants])=>{
        const item=sheet.armorItems.find(entry=>entry.id===id)!
        const ordinary=(sheet.items.find(entry=>entry.id===id)?.quantity??0)>variants.reduce((total,variant)=>total+variant.quantity,0)
        const chosen=draft.magicArmorChoices?.[id]??'auto'
        const value=chosen==='auto'||chosen==='none'&&ordinary||variants.some(variant=>variant.id===chosen)?chosen:'auto'
        return <label className="field" key={id}>Экземпляр: {itemLabel(item)}<select value={value} onChange={e=>{const choice=e.target.value;update(d=>({...d,magicArmorChoices:{...d.magicArmorChoices,[id]:choice}}))}}><option value="auto">Автоматически: лучший</option>{ordinary&&<option value="none">Обычный</option>}{variants.map(variant=><option key={variant.id} value={variant.id}>+{variant.bonus}{variant.id==='armor-1-2-or-3'?' (общая запись)':''}</option>)}</select></label>
      })}
      {draft.edition==='2024'&&[1,2,3].filter(bonus=>sheet.items.some(item=>item.id==='weapon-'+bonus)).map(bonus=>{
        const id='weapon-'+bonus
        const weapons=sheet.catalog.items.filter(item=>item.kind==='weapon'&&item.id!=='unarmed'&&sheet.items.some(owned=>owned.id===item.id))
        const selected=draft.magicWeaponTargets?.[id]??''
        return <label className="field" key={id}>Тип для оружия +{bonus}<select value={weapons.some(item=>item.id===selected)?selected:''} onChange={e=>{const target=e.target.value;update(d=>({...d,magicWeaponTargets:{...d.magicWeaponTargets,[id]:target}}))}}><option value="">Не выбран</option>{weapons.map(item=><option key={item.id} value={item.id}>{itemLabel(item)}</option>)}</select></label>
      })}
      {sheet.items.some(item=>item.id==='weapon-1-2-or-3')&&<>
        <label className="field">Бонус общего магического оружия<select value={draft.magicWeaponBonuses?.['weapon-1-2-or-3']||''} onChange={e=>{const bonus=Number(e.target.value);update(d=>({...d,magicWeaponBonuses:{...d.magicWeaponBonuses,'weapon-1-2-or-3':bonus}}))}}><option value="">Не выбран</option>{[1,2,3].map(bonus=><option key={bonus} value={bonus}>+{bonus}</option>)}</select></label>
        <label className="field">Тип общего магического оружия<select value={sheet.items.some(item=>item.id===draft.magicWeaponTargets?.['weapon-1-2-or-3'])?draft.magicWeaponTargets?.['weapon-1-2-or-3']??'':''} onChange={e=>{const target=e.target.value;update(d=>({...d,magicWeaponTargets:{...d.magicWeaponTargets,'weapon-1-2-or-3':target}}))}}><option value="">Не выбран</option>{sheet.catalog.items.filter(item=>item.kind==='weapon'&&item.id!=='unarmed'&&sheet.items.some(owned=>owned.id===item.id)).map(item=><option key={item.id} value={item.id}>{itemLabel(item)}</option>)}</select></label>
      </>}
      {sheet.items.some(item=>item.id==='shield')&&<label className="toggle"><input type="checkbox" checked={draft.shield} onChange={e=>{const shield=e.target.checked;update(d=>({...d,shield}))}}/> Использовать щит</label>}
      {sheet.items.some(item=>item.id==='shield')&&['shield-1','shield-2','shield-3','shield-1-2-or-3'].some(id=>sheet.items.some(item=>item.id===id))&&<label className="field">Магический щит<select value={sheet.items.some(item=>item.id===draft.magicShield)?draft.magicShield??'':''} onChange={e=>{const magicShield=e.target.value;update(d=>({...d,magicShield}))}}><option value="">Обычный щит</option>{[1,2,3].filter(bonus=>sheet.items.some(item=>item.id==='shield-'+bonus)).map(bonus=><option key={bonus} value={'shield-'+bonus}>Щит +{bonus}</option>)}{sheet.items.some(item=>item.id==='shield-1-2-or-3')&&<option value="shield-1-2-or-3">Щит +1, +2, +3</option>}</select></label>}
      {sheet.magicShieldId==='shield-1-2-or-3'&&<label className="field">Бонус общего магического щита<select value={draft.magicShieldChoice||''} onChange={e=>{const magicShieldChoice=Number(e.target.value);update(d=>({...d,magicShieldChoice}))}}><option value="">Не выбран</option>{[1,2,3].map(bonus=><option key={bonus} value={bonus}>+{bonus}</option>)}</select></label>}
      {sheet.items.some(item=>item.id==='ring-of-protection')&&<label className="toggle"><input type="checkbox" checked={!!draft.activeMagic?.includes('ring-of-protection')} onChange={e=>{const active=e.target.checked;update(d=>({...d,activeMagic:active?[...new Set([...(d.activeMagic??[]),'ring-of-protection'])]:(d.activeMagic??[]).filter(id=>id!=='ring-of-protection')}))}}/> Кольцо защиты надето и настроено</label>}
      {sheet.items.some(item=>item.id==='cloak-of-protection')&&<label className="toggle"><input type="checkbox" checked={!!draft.activeMagic?.includes('cloak-of-protection')} onChange={e=>{const active=e.target.checked;update(d=>({...d,activeMagic:active?[...new Set([...(d.activeMagic??[]),'cloak-of-protection'])]:(d.activeMagic??[]).filter(id=>id!=='cloak-of-protection')}))}}/> Плащ защиты надет и настроен</label>}
      {['stone-of-good-luck-luckstone','stone-of-good-luck'].filter(id=>sheet.items.some(item=>item.id===id)).map(id=><label className="toggle" key={id}><input type="checkbox" checked={!!draft.activeMagic?.includes(id)} onChange={e=>{const active=e.target.checked;update(d=>({...d,activeMagic:active?[...new Set([...(d.activeMagic??[]),id])]:(d.activeMagic??[]).filter(entry=>entry!==id)}))}}/> Камень удачи при себе и настроен</label>)}
      {sheet.items.some(item=>item.id==='amulet-of-health')&&<label className="toggle"><input type="checkbox" checked={!!draft.activeMagic?.includes('amulet-of-health')} onChange={e=>{const active=e.target.checked;update(d=>({...d,activeMagic:active?[...new Set([...(d.activeMagic??[]),'amulet-of-health'])]:(d.activeMagic??[]).filter(id=>id!=='amulet-of-health')}))}}/> Амулет здоровья надет и настроен</label>}
      {sheet.items.some(item=>item.id==='bracers-of-defense')&&<label className="toggle"><input type="checkbox" checked={!!draft.activeMagic?.includes('bracers-of-defense')} onChange={e=>{const active=e.target.checked;update(d=>({...d,activeMagic:active?[...new Set([...(d.activeMagic??[]),'bracers-of-defense'])]:(d.activeMagic??[]).filter(id=>id!=='bracers-of-defense')}))}}/> Наручи защиты надеты и настроены</label>}
      {sheet.items.some(item=>item.id==='headband-of-intellect')&&<label className="toggle"><input type="checkbox" checked={!!draft.activeMagic?.includes('headband-of-intellect')} onChange={e=>{const active=e.target.checked;update(d=>({...d,activeMagic:active?[...new Set([...(d.activeMagic??[]),'headband-of-intellect'])]:(d.activeMagic??[]).filter(id=>id!=='headband-of-intellect')}))}}/> Повязка интеллекта надета и настроена</label>}
      {sheet.items.some(item=>item.id==='gauntlets-of-ogre-power')&&<label className="toggle"><input type="checkbox" checked={!!draft.activeMagic?.includes('gauntlets-of-ogre-power')} onChange={e=>{const active=e.target.checked;update(d=>({...d,activeMagic:active?[...new Set([...(d.activeMagic??[]),'gauntlets-of-ogre-power'])]:(d.activeMagic??[]).filter(id=>id!=='gauntlets-of-ogre-power')}))}}/> Рукавицы силы огра надеты и настроены</label>}
      {draft.edition==='2024'&&sheet.items.some(item=>item.id==='eyes-of-deceit')&&<label className="toggle"><input type="checkbox" checked={!!draft.activeMagic?.includes('eyes-of-deceit')} onChange={e=>{const active=e.target.checked;update(d=>({...d,activeMagic:active?[...new Set([...(d.activeMagic??[]),'eyes-of-deceit'])]:(d.activeMagic??[]).filter(id=>id!=='eyes-of-deceit')}))}}/> Очи обмана надеты</label>}
      {sheet.items.some(item=>item.id==='ring-of-swimming')&&<label className="toggle"><input type="checkbox" checked={!!draft.activeMagic?.includes('ring-of-swimming')} onChange={e=>{const active=e.target.checked;update(d=>({...d,activeMagic:active?[...new Set([...(d.activeMagic??[]),'ring-of-swimming'])]:(d.activeMagic??[]).filter(id=>id!=='ring-of-swimming')}))}}/> Кольцо плавания надето</label>}
      {sheet.items.some(item=>item.id==='boots-of-elvenkind')&&<label className="toggle"><input type="checkbox" checked={!!draft.activeMagic?.includes('boots-of-elvenkind')} onChange={e=>{const active=e.target.checked;update(d=>({...d,activeMagic:active?[...new Set([...(d.activeMagic??[]),'boots-of-elvenkind'])]:(d.activeMagic??[]).filter(id=>id!=='boots-of-elvenkind')}))}}/> Эльфийские сапоги надеты</label>}
      {sheet.items.some(item=>item.id==='belt-of-giant-strength')&&<label className="field">Вид пояса силы великана<select value={Object.hasOwn(giantStrengthBelts,draft.giantBeltVariant??'')?draft.giantBeltVariant??'':''} onChange={e=>{const giantBeltVariant=e.target.value;update(d=>({...d,giantBeltVariant}))}}><option value="">Не выбран</option>{Object.entries(giantStrengthBelts).map(([id,score])=><option key={id} value={id}>{sheet.catalog.items.find(item=>item.id===id)?.ru??id} · Сила {score}</option>)}</select></label>}
      {Object.values(sheet.itemEffects).map(({item,effect,bases,base,spellBonus,canAttune})=>{
        const name=itemLabel(item)
        const attuned=!!draft.activeMagic?.includes(item.id)
        const status=itemContext(sheet,item.id).find(([label])=>label==='Магические эффекты')?.[1]
        return <div className="equipment-effect" key={item.id}>
          {bases.length>1&&<label className="field">Базовый тип · {name}<select value={base?.id??''} onChange={event=>{
            const id=event.target.value
            update(d=>({...d,magicItemBases:{...d.magicItemBases,[item.id]:id}}))
          }}><option value="">Не выбран</option>{bases.map(option=><option key={option.id} value={option.id}>{itemLabel(option)}</option>)}</select></label>}
          {effect.spell?.bonus==='choice'&&<label className="field">Бонус · {name}<select value={spellBonus||''} onChange={event=>{
            const bonus=Number(event.target.value)
            update(d=>({...d,magicItemBonuses:{...d.magicItemBonuses,[item.id]:bonus}}))
          }}><option value="">Не выбран</option>{[1,2,3].map(bonus=><option key={bonus} value={bonus}>+{bonus}</option>)}</select></label>}
          {item.attunement?<label className="toggle"><input type="checkbox" checked={attuned} onChange={event=>setActiveItem(item.id,event.target.checked)}/> {name} — {effect.armor||effect.spell?'настроен':'используется и настроен'}</label>:<strong>{name}</strong>}
          {effect.spell&&<label className="toggle"><input type="checkbox" disabled={!attuned||!canAttune} checked={!!draft.heldMagic?.includes(item.id)} onChange={event=>{
            const held=event.target.checked
            update(d=>({...d,heldMagic:held?[...new Set([...(d.heldMagic??[]),item.id])]:(d.heldMagic??[]).filter(id=>id!==item.id)}))
          }}/> Держать · {name}</label>}
          {status&&<p className="field-note"><RuleText text={status}/></p>}
        </div>
      })}
      {sheet.items.filter(item=>!sheet.itemEffects[item.id]&&!['ring-of-protection','cloak-of-protection','stone-of-good-luck-luckstone','stone-of-good-luck','amulet-of-health','bracers-of-defense','headband-of-intellect','gauntlets-of-ogre-power'].includes(item.id)&&sheet.catalog.items.some(entry=>entry.id===item.id&&entry.attunement)).map(item=><label className="toggle" key={item.id}><input type="checkbox" checked={!!draft.activeMagic?.includes(item.id)} onChange={e=>setActiveItem(item.id,e.target.checked)}/> {item.name} — {item.id==='boots-of-striding-and-springing'?'надеты и настроены':giantStrengthBelts[item.id]||['belt-of-giant-strength','cloak-of-elvenkind'].includes(item.id)?'надет и настроен':'настроен'}</label>)}
      {sheet.attunementCount>0&&<p className={sheet.attunementCount>sheet.attunementLimit?'warning':'muted'}>Отмечено настроенных предметов: {sheet.attunementCount} из {sheet.attunementLimit}.</p>}
    </div>
    <section className="live-result" aria-label="Текущие показатели снаряжения">
      <h3>Текущие показатели снаряжения</h3>
      <p aria-live="polite">КД <RuleMark kind="stat" value={sheet.armor}/> · Скорость <RuleMark kind="stat" value={sheet.speed+' фт.'}/></p>
      {sheet.climbSpeed>0&&<p>Лазание <RuleMark kind="stat" value={sheet.climbSpeed+' фт.'}/></p>}
      {sheet.swimSpeed>0&&<p>Плавание <RuleMark kind="stat" value={sheet.swimSpeed+' фт.'}/></p>}
      {sheet.armorTrainingPenalty&&<p className="field-note">Доспех без тренированности · помеха проверкам, спасброскам и атакам Силой или Ловкостью. Сотворение заклинаний недоступно.</p>}
      <MagicResult sheet={sheet}/>
      <AttackRows attacks={sheet.attacks}/>
    </section>
  </>
}

function priceInGold(cost:Item['cost']) {
  if(typeof cost==='number')return cost
  const match=cost?.match(/^([\d,.]+)\s*(CP|SP|EP|GP|PP)/i)
  if(!match)return 0
  return Number(match[1].replace(/,/g,''))*({CP:.01,SP:.1,EP:.5,GP:1,PP:10}[match[2].toUpperCase()]??1)
}

function Story({draft,sheet,update}:{draft:Draft;sheet:Sheet;update:Change}) {
  const [portraitError,setPortraitError]=useState('')
  const setText=(key:'name'|'alignment'|'appearance'|'story'|'bonds'|'goals',value:string)=>update(d=>({...d,[key]:value}))
  async function portrait(file?:File) {
    if(!file)return
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8_000_000){setPortraitError('Выберите PNG, JPEG или WebP размером до 8 МБ.');return}
    try{
      const image=await createImageBitmap(file)
      const canvas=document.createElement('canvas')
      const scale=Math.min(1,960/Math.max(image.width,image.height))
      canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale))
      canvas.getContext('2d')!.drawImage(image,0,0,canvas.width,canvas.height)
      image.close()
      const url=canvas.toDataURL('image/jpeg',.88)
      update(d=>({...d,portrait:url}));setPortraitError('')
    }catch{setPortraitError('Не удалось открыть изображение. Выберите другой файл.')}
  }
  const manual={features:'',proficiencies:'',hp:0,ac:0,speed:0,initiative:0,...draft.customRules}
  const setManual=(key:keyof NonNullable<Draft['customRules']>,value:string|number)=>update(d=>({...d,customRules:{...manual,[key]:value}}))
  return <>
    <Panel title="Имя и облик" icon={Feather}>
      <div className="identity-grid"><label className="field">Имя персонажа <input required maxLength={100} value={draft.name} onChange={e=>setText('name',e.target.value)} placeholder="Имя героя"/></label>
        <label className="field">Мировоззрение<select value={draft.alignment} onChange={e=>setText('alignment',e.target.value)}><option value="">На ваш выбор</option>{['Законно-доброе','Нейтрально-доброе','Хаотично-доброе','Законно-нейтральное','Истинно нейтральное','Хаотично-нейтральное','Законно-злое','Нейтрально-злое','Хаотично-злое'].map(value=><option key={value}>{value}</option>)}</select></label></div>
      <div className="inline-actions"><label className="secondary file-button"><ImagePlus size={17}/> Загрузить портрет <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>void portrait(e.target.files?.[0])}/></label>
        {draft.portrait&&<button type="button" className="text-button" onClick={()=>update(d=>({...d,portrait:''}))}>Удалить портрет</button>}</div>
      {portraitError&&<p className="warning" role="alert">{portraitError}</p>}
      <label className="field">Внешность<textarea maxLength={4000} rows={3} value={draft.appearance} onChange={e=>setText('appearance',e.target.value)} placeholder="Что заметят при первой встрече?"/></label>
    </Panel>
    <Panel title="История героя" icon={BookOpen}>
      <label className="field">Биография<textarea maxLength={12000} rows={4} value={draft.story} onChange={e=>setText('story',e.target.value)} placeholder="Как герой оказался на пороге приключения?"/></label>
      <label className="field">Связи<textarea maxLength={4000} rows={2} value={draft.bonds} onChange={e=>setText('bonds',e.target.value)} placeholder="Люди, места и обещания"/></label>
      <label className="field">Цели<textarea maxLength={4000} rows={2} value={draft.goals} onChange={e=>setText('goals',e.target.value)} placeholder="Чего герой хочет добиться?"/></label>
    </Panel>
    <details className="panel collapsible manual-rules">
      <summary><span className="panel-icon"><BookOpen size={19}/></span>
        <span className="collapsible-title"><strong>Дополнительные правила кампании</strong>
          <small>Эффекты из книги или домашние правила, которые рассчитываются вручную.</small></span></summary>
      <div className="collapsible-body">
        <label className="field">Черты, способности и заметки<textarea rows={3} maxLength={12000} value={manual.features} onChange={event=>setManual('features',event.target.value)}/></label>
        <label className="field">Дополнительные владения<input value={manual.proficiencies} onChange={event=>setManual('proficiencies',event.target.value)} placeholder="Через запятую"/></label>
        <div className="manual-grid">{([['hp','Хиты'],['ac','Класс доспеха'],['speed','Скорость, фт.'],['initiative','Инициатива']] as const).map(([id,caption])=>
          <label key={id} className="field">{caption}<input type="number" min={-999} max={999} value={manual[id]} onChange={event=>setManual(id,Math.min(999,Math.max(-999,Math.trunc(Number(event.target.value)||0))))}/></label>)}</div>
      </div>
    </details>
    <Panel title="Инвентарь и монеты"  icon={Gem} description="Добавьте покупки или снаряжение, выданное мастером."><GearEditor draft={draft} sheet={sheet} update={update}/></Panel>
  </>
}

function Overview({draft,sheet,expanded,close}:{draft:Draft;sheet:Sheet;expanded:boolean;close:()=>void}) {
  const classNames=Object.entries(sheet.classLevels).map(([id,n])=>sheet.catalog.classes.find(cls=>cls.id===id)?.name+' '+n).join(' / ')
  return <aside className={'overview '+(expanded?'overview-open':'')} aria-label="Сводка персонажа">
    <div className="portrait"><img src={draft.portrait||ART} alt={draft.portrait?'Портрет персонажа':''}/>
      <div className="portrait-shade"/>
      <span className="portrait-tag"><span/> {sheet.completedLevel?'УРОВЕНЬ '+sheet.completedLevel:'ЦЕЛЬ · '+draft.target+' УР.'}</span>
      <button type="button" className="icon-button close-overview" onClick={close} aria-label="Закрыть сводку"><X size={20}/></button>
      <div className="portrait-title"><p>ВАШ ПЕРСОНАЖ</p><h2>{draft.name.trim()||'Безымянный герой'}</h2><span>{[sheet.species?.name,classNames].filter(Boolean).join(' · ')||'История ещё впереди'}</span></div>
    </div>
    <div className="overview-body">
      <div className="summary-grid">
        <div><Shield size={17}/><strong><RuleMark kind="stat" value={draft.levels[0]?.classId?sheet.armor:'—'}/></strong><span>КД</span></div>
        <div><Heart size={17}/><strong><RuleMark kind="stat" value={draft.levels[0]?.classId?sheet.hp:'—'}/></strong><span>Хиты</span></div>
        <div><Footprints size={17}/><strong>{draft.base.length===6?<RuleModifier value={sheet.initiative}/>:'—'}</strong><span>Инициатива</span></div>
      </div>
      <div className="summary-abilities">{abilities.map((id,index)=><div key={id}><span>{abilityShort[index]}</span><strong><RuleMark kind="stat" value={draft.base[index]?sheet.values[id]:'—'}/></strong></div>)}</div>
      <div className="overview-origin"><span><Flame size={15}/> Происхождение</span><strong>{sheet.species?.name??'—'}</strong></div>
      <div className="overview-origin"><span><Swords size={15}/> Класс</span><strong>{classNames||'—'}</strong></div>
    </div>
  </aside>
}

function RulesDialog({close}:{close:()=>void}) {
  return <Dialog title="Источники правил" close={close}><div className="rules-dialog">
    <p>D&D 2014 использует SRD 5.1. D&D 2024 использует SRD 5.2.1. Для расширенного каталога добавлены названия, игровые параметры и ссылки на отдельные карточки <a href="https://dnd.su/" target="_blank" rel="noreferrer">dnd.su</a> и <a href="https://next.dnd.su/" target="_blank" rel="noreferrer">next.dnd.su</a>.</p>
    <p lang="en">This work includes material taken from the System Reference Document 5.1 (“SRD 5.1”) by Wizards of the Coast LLC and available at <a href="https://dnd.wizards.com/resources/systems-reference-document">dnd.wizards.com/resources/systems-reference-document</a>. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License, available at <a href={LICENSE_URL}>creativecommons.org/licenses/by/4.0/legalcode</a>.</p>
    <p lang="en">This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at <a href={RULES_URL}>www.dndbeyond.com/srd</a>. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at <a href={LICENSE_URL}>creativecommons.org/licenses/by/4.0/legalcode</a>.</p>
  </div></Dialog>
}

const levelStep=(step:string)=>step.startsWith('level:')?Number(step.slice(6)):0
const stageOf=(step:string)=>step.startsWith('level:')?'level:1':step==='sheet'?'story':step
const issueStep=(step:number,target:number)=>step===-1?'abilities':step===0?'origin':step>target?'story':'level:'+step

export function App() {
  const [draft,setDraft]=useState<Draft>(()=>createDraft('2024'))
  const [drafts,setDrafts]=useState<Draft[]>([])
  const [loading,setLoading]=useState(true)
  const [storageStatus,setStorageStatus]=useState('Сохраняется в браузере')
  const [conflict,setConflict]=useState(false)
  const [modal,setModal]=useState('')
  const [confirm,setConfirm]=useState('')
  const [showOverview,setShowOverview]=useState(false)
  const persistedAt=useRef(0)
  const saveQueue=useRef<Promise<unknown>>(Promise.resolve())
  const draftRef=useRef(draft)
  draftRef.current=draft
  const gateRef=useRef(false)
  const [backupStatus,setBackupStatus]=useState('')
  const [savedAt,setSavedAt]=useState(0)
  const flushDraft=useCallback(async():Promise<boolean>=>{
    if(loading||gateRef.current)return false
    gateRef.current=true
    try{
      const current=draftRef.current
      if(persistedAt.current>=current.updated&&!conflict)return true
      const saving=saveQueue.current=saveQueue.current.catch(()=>{}).then(()=>saveDraft(current,persistedAt.current))
      const saved=await Promise.race([saving,new Promise<boolean>(resolve=>setTimeout(()=>resolve(false),10000))])
      if(!saved){setStorageStatus('Не удалось сохранить последние изменения');return false}
      persistedAt.current=Math.max(persistedAt.current,current.updated)
      setSavedAt(persistedAt.current)
      setConflict(false)
      setStorageStatus('Сохранено в браузере')
      return true
    }catch{
      setStorageStatus('Не удалось сохранить черновик')
      return false
    }finally{gateRef.current=false}
  },[loading,conflict])
  const updater=useUpdater({flush:flushDraft})
  useEffect(()=>{
    if(!showOverview)return
    const cancel=(event:KeyboardEvent)=>{if(event.key==='Escape')setShowOverview(false)}
    document.addEventListener('keydown',cancel)
    requestAnimationFrame(()=>document.querySelector<HTMLElement>('.close-overview')?.focus())
    return ()=>{ document.removeEventListener('keydown',cancel);document.querySelector<HTMLElement>('.mobile-summary')?.focus() }
  },[showOverview])
  useEffect(()=>{
    if(!Capacitor.isNativePlatform())return
    let disposed=false
    let listener:{remove:()=>Promise<void>}|undefined
    void CapacitorApp.addListener('backButton',()=>{
      if(closeTopBackHandler())return
      switch(nextBackAction({confirm:Boolean(confirm),modal:Boolean(modal),overview:showOverview})){
        case 'close-confirm':setConfirm('');break
        case 'close-modal':setModal('');break
        case 'close-overview':setShowOverview(false);break
        default:void CapacitorApp.exitApp()
      }
    }).then(handle=>{if(disposed)void handle.remove();else listener=handle})
    return ()=>{disposed=true;if(listener)void listener.remove()}
  },[modal,confirm,showOverview])
  const [tried,setTried]=useState(false)
  const [exporting,setExporting]=useState(false)
  const [pdfError,setPdfError]=useState('')
  const level=levelStep(draft.step)
  const sheet=useMemo(()=>derive(draft),[draft])
  const preview=useMemo(()=>level>0&&level<draft.target?derive({...draft,target:level}):sheet,[draft,level,sheet])
  useEffect(()=>{
    let active=true
    loadDrafts().then(saved=>{
      if(!active)return
      setDrafts(saved)
      if(saved[0]){setDraft(saved[0]);persistedAt.current=saved[0].updated}
      updater.noticeHealthy()
    }).catch(()=>{if(active)setStorageStatus('Не удалось открыть черновики')}).finally(()=>{if(active)setLoading(false)})
    return ()=>{active=false}
  },[])
  useEffect(()=>{
    if(loading)return
    let active=true
    saveQueue.current=saveQueue.current
      .then(()=>saveDraft(draft,persistedAt.current))
      .then(saved=>{
        if(saved){persistedAt.current=Math.max(persistedAt.current,draft.updated);setSavedAt(persistedAt.current)}
        if(!active)return
        setConflict(!saved)
        if(saved)setStorageStatus('Сохранено в браузере')
      })
      .catch(()=>{if(active)setStorageStatus('Не удалось сохранить черновик')})
    return ()=>{active=false}
  },[draft,loading])
  const update:Change=action=>{if(loading||gateRef.current)return;setDraft(previous=>({...action(previous),updated:Date.now()}))}
  const navigate=(step:string)=>{
    if(loading)return
    update(d=>({...d,step}))
    setTried(false)
    setPdfError('')
    window.scrollTo({top:0,behavior:'instant'})
    requestAnimationFrame(()=>document.getElementById('page-title')?.focus({preventScroll:true}))
  }
  const stepIndex=STAGES.findIndex(stage=>stage.id===stageOf(draft.step))
  const max=draft.target
  const blocked=draft.step==='origin'?sheet.issues.filter(issue=>issue.step===0):draft.step==='abilities'?sheet.issues.filter(issue=>issue.step===-1):level?preview.issues.filter(issue=>issue.step===level):[]
  const next = draft.step==='setup'?'origin':draft.step==='origin'?'abilities':draft.step==='abilities'?'level:1':level?level<max?'level:'+(level+1):'story':'sheet'
  const previous=draft.step==='origin'?'setup':draft.step==='abilities'?'origin':level?level===1?'abilities':'level:'+(level-1):draft.step==='story'?'level:'+max:'story'
  const nextLabel=draft.step==='setup'?'К происхождению':draft.step==='origin'?'К характеристикам':draft.step==='abilities'?'К первому уровню':level?level<max?'К уровню '+(level+1):'К последним штрихам':'Открыть анкету'
  const heading=level?['Уровень '+level,level===1?'Выберите владения, снаряжение и классовые особенности.':'Распределите новые возможности героя и проверьте полученные способности.']:TITLES[draft.step]??TITLES.setup
  const exportBackup=async()=>{
    setBackupStatus('')
    try{
      const flushed=await flushDraft()
      const {createBackup,serializeBackup,backupFileName}=await import('./backup')
      const now=new Date()
      const all=await loadDrafts()
      await saveFile(new Blob([serializeBackup(createBackup(all,now))],{type:'application/json'}),backupFileName(now))
      setBackupStatus(flushed?'Копия сохранена: персонажей — '+all.length+'.':'Копия сохранена, но последние изменения не удалось записать — повторите экспорт.')
    }catch{setBackupStatus('Не удалось сохранить копию.')}
  }
  const importBackup=async(event:ChangeEvent<HTMLInputElement>)=>{
    const file=event.target.files?.[0]
    event.target.value=''
    if(!file)return
    setBackupStatus('')
    try{
      const {parseBackup,mergeDrafts}=await import('./backup')
      const incoming=parseBackup(await file.text())
      const existing=await loadDrafts()
      const merged=mergeDrafts(existing,incoming)
      const additions=merged.drafts.slice(existing.length)
      if(additions.length)await addDrafts(additions)
      setDrafts(await loadDrafts())
      setBackupStatus('Импортировано: '+merged.added+(merged.skipped?', уже было: '+merged.skipped:'')+'.')
    }catch(error){setBackupStatus(error instanceof Error?error.message:'Не удалось импортировать копию.')}
  }
  useEffect(()=>{
    const automatic=updater.phase==='ready'&&updater.autoInstall&&(updater.mode==='portable'||updater.mode==='appimage')
    const saved=!loading&&!conflict&&persistedAt.current>=draft.updated
    updater.setAutoClose(Boolean(automatic&&saved))
  },[updater.phase,updater.autoInstall,updater.mode,updater.setAutoClose,loading,conflict,draft,savedAt])
  const newCharacter=()=>{
    setDrafts(existing=>[draft,...existing.filter(entry=>entry.id!==draft.id)])
    setDraft(createDraft('2024'));persistedAt.current=0;setModal('');setTried(false);setPdfError('');window.scrollTo(0,0)
  }
  const openDrafts=()=>{
    setModal('drafts')
    void loadDrafts().then(saved=>setDrafts([draft,...saved.filter(entry=>entry.id!==draft.id)])).catch(()=>setDrafts([draft]))
  }
  const removeDraft=async(id:string)=>{
    try{await saveQueue.current.catch(()=>{});await deleteDraft(id);const others=drafts.filter(entry=>entry.id!==id);setDrafts(others);if(draft.id===id){setDraft(others[0]??createDraft('2024'));persistedAt.current=others[0]?.updated??0;setTried(false);setPdfError('')}}catch{setStorageStatus('Не удалось удалить черновик')}
    setConfirm('')
  }
  const download=async(options:PdfExportOptions,details?:PdfResolvedDescriptions)=>{
    if(!sheet.ready||exporting)return
    setExporting(true);setPdfError('')
    try{
      const {downloadPdf}=await import('./pdf')
      await downloadPdf(draft,sheet,options,details)
      setModal('')
    }catch{setPdfError('Не удалось создать PDF. Попробуйте скачать его ещё раз.')}
    finally{setExporting(false)}
  }
  const exportLss=async()=>{
    if(!sheet.ready)return
    setPdfError('')
    try{
      const {downloadLss}=await import('./lss')
      await downloadLss(draft,sheet)
    }catch{setPdfError('Не удалось выгрузить персонажа для Long Story Short. Попробуйте ещё раз.')}
  }
  const record=(action:JournalAction)=>setDraft(current=>{
    if(current.id!==draft.id||current.step!=='sheet')return current
    const currentSheet=current===draft?sheet:derive(current)
    if(!currentSheet.ready)return current
    const progression=recordProgression(current.progression,action,Math.round(currentSheet.gold*100))
    if(progression===(current.progression??emptyProgression))return current
    return {...current,progression,updated:Date.now()}
  })
  const saveLevel=async(candidate:Draft,title:string):Promise<boolean>=>{
    const at=Date.now()
    const progression=recordProgression(candidate.progression,{kind:'level',id:crypto.randomUUID(),at,level:candidate.target,title},0)
    const next={...candidate,progression,updated:at}
    const saved=await (saveQueue.current=saveQueue.current.catch(()=>{}).then(()=>saveDraft(next,persistedAt.current)))
    if(!saved){
      setConflict(true)
      return false
    }
    setConflict(false)
    persistedAt.current=Math.max(persistedAt.current,next.updated)
    setDraft(next)
    setModal('')
    return true
  }
  const jumpToIssue=(step:number)=>navigate(issueStep(step,max))
  return <DetailProvider sheet={preview}><div className="site-shell">
    <header className="site-header"><div className="header-inner">
      <button className="brand-button" type="button" onClick={()=>navigate('setup')} aria-label="Кузница персонажей · кампания"><Brand/></button>
      <div className="header-actions"><button type="button" className="header-link" aria-label="Справочник" onClick={()=>setModal('reference')}><BookOpen size={17}/><span>Справочник</span></button>
        {(updater.phase==='available'||updater.phase==='ready'||updater.phase==='downloading')&&<button type="button" className="header-link update-badge" onClick={openDrafts}><ArrowDownToLine size={17}/><span>{updater.phase==='downloading'?'Загрузка обновления':'Обновление '+updater.version}</span></button>}
        <button type="button" className="secondary header-library" onClick={openDrafts}><Users size={17}/><span>Мои персонажи</span></button></div>
    </div></header>
    <nav className="progress-nav" aria-label="Этапы создания"><div className="progress-inner">
      {STAGES.map(({id,name,shortName,icon:Icon},i)=>{
        const active=stepIndex===i
        const completed=i<stepIndex&&(i===0||i===1&&!sheet.issues.some(issue=>issue.step===0)||i===2&&!sheet.issues.some(issue=>issue.step===-1)||i===3&&!sheet.issues.some(issue=>issue.step>0&&issue.step<=max))
        return <div className="progress-cell" key={id}><button type="button" aria-label={name} aria-current={active?'step':undefined} className={'progress-step '+(completed?'completed':'')} onClick={()=>navigate(id)}>
          <span>{completed?<Check size={15}/>:<Icon size={17}/>}</span>
          <strong className={shortName?'progress-label-full':undefined}>{name}</strong>
          {shortName&&<strong className="progress-label-short" aria-hidden="true">{shortName}</strong>}
        </button>{i<STAGES.length-1&&<i/>}</div>
      })}
    </div></nav>
    <main className="main-layout">
      <div className="workspace-main">
        <div className="page-heading">
          <div className="eyebrow"><span/> СОЗДАНИЕ ПЕРСОНАЖА</div>
          <h1 id="page-title" tabIndex={-1}>{heading[0]}</h1><p>{heading[1]}</p>
          <button type="button" className="secondary mobile-summary" onClick={()=>setShowOverview(true)}><Shield size={16}/> Сводка героя</button>
        </div>
        {conflict&&<p className="warning" role="alert">Черновик изменён в другой вкладке — перезагрузите страницу, чтобы не потерять чужие правки.</p>}
        {draft.step!=='setup'&&storageStatus.startsWith('Не удалось')&&<p className="warning" role="alert">{storageStatus}</p>}
        <div className="workspace-content" aria-busy={loading}>
          {loading&&<p className="field-note" role="status">Загружаем черновики…</p>}
          {draft.step==='setup'&&<Setup draft={draft} update={update} locked={characterExists(draft)} edition={edition=>update(d=>d.edition===edition||characterExists(d)?d:{...createDraft(edition),id:d.id,target:d.target,options:{feats:edition==='2024',multiclass:edition==='2024',content:d.options.content}})}/>}
          {draft.step==='origin'&&<Origin draft={draft} sheet={sheet} update={update}/>}
          {draft.step==='abilities'&&<Abilities draft={draft} sheet={sheet} update={update}/>}
          {!!level&&<Advancement draft={draft} sheet={sheet} preview={preview} update={update} level={level} navigate={navigate}/>}
          {draft.step==='story'&&<Story draft={draft} sheet={sheet} update={update}/>}
          {draft.step==='sheet'&&<>
            <div className="bottom-actions">
              <button type="button" className="secondary back" onClick={()=>navigate('story')}><ArrowLeft size={17}/> Редактировать</button>
              <button type="button" className="secondary" disabled={!sheet.ready} onClick={()=>void exportLss()} title="Файл для загрузки на longstoryshort.app"><Share2 size={17}/> Экспорт в Long Story Short</button>
              <button type="button" className="primary" disabled={!sheet.ready||exporting} onClick={()=>{setPdfError('');setModal('pdf-export')}}><ArrowDownToLine size={17}/>{exporting?'Создаём PDF…':'Экспорт в PDF'}</button>
            </div>
            {!loading&&sheet.ready&&sheet.completedLevel===draft.target&&<Adventures key={draft.id} draft={draft} sheet={sheet} record={record} levelUp={()=>setModal('level-up')}/>}
            <CharacterSheet draft={draft} sheet={sheet} jump={jumpToIssue}/>
          </>}
          {tried&&blocked.length>0&&<div className="warning" role="alert"><strong>Завершите выборы этого этапа</strong><ul>{blocked.map((issue,i)=><li key={i}>{issue.message}</li>)}</ul></div>}
          {pdfError&&<p role="alert" className="warning">{pdfError}</p>}
          {draft.step!=='sheet'&&<div className="bottom-actions">
            {draft.step!=='setup'?<button type="button" className="secondary back" onClick={()=>navigate(previous)}><ArrowLeft size={17}/> Назад</button>:<span className="storage-status"><span/>{storageStatus}</span>}
            <button type="button" className="primary" onClick={()=>{if(blocked.length)setTried(true);else navigate(next)}}>{nextLabel}<ArrowRight size={18}/></button>
          </div>}
        </div>
      </div>
      <Overview draft={draft} sheet={preview} expanded={showOverview} close={()=>setShowOverview(false)}/>
    </main>
    <footer className="site-footer"><div className="footer-inner"><span>Кузница персонажей · v{APP_VERSION}</span><span className="footer-center">D&D {draft.edition} · SRD {draft.rules}</span><button type="button" onClick={()=>setModal('rules')}>Источники и лицензия <ChevronRight size={14}/></button></div></footer>
    {modal==='level-up'&&<LevelUp draft={draft} sheet={sheet} close={()=>setModal('')} save={saveLevel}/>}
    {modal==='reference'&&<Dialog title="Справочник D&D" wide close={()=>setModal('')}><ReferenceBrowser initialEdition={draft.edition}/></Dialog>}
    {modal==='rules'&&<RulesDialog close={()=>setModal('')}/>}
    {modal==='pdf-export'&&<PdfExportDialog draft={draft} sheet={sheet} exporting={exporting} error={pdfError} onClose={()=>setModal('')} onExport={download}/>}
    {modal==='drafts'&&<Dialog title="Мои персонажи" close={()=>{setModal('');setConfirm('')}}>
      <div className="library-tools">
        <button type="button" className="secondary" onClick={()=>void exportBackup()}>Экспорт копии</button>
        <label className="secondary backup-import">Импорт копии<input type="file" accept="application/json,.json" onChange={event=>void importBackup(event)}/></label>
      </div>
      {backupStatus&&<p className="backup-status" role="status">{backupStatus}</p>}
      <UpdatePanel updater={updater}/>
      <div className="draft-list">{drafts.map(entry=><div key={entry.id} className="draft-row"><button type="button" className="draft-open" onClick={()=>{persistedAt.current=entry.updated;setDraft(entry);setModal('');setTried(false);setPdfError('');window.scrollTo(0,0)}}><strong>{entry.name||'Безымянный герой'}</strong><small>D&D {entry.edition} · уровень {entry.target}</small></button>
        {confirm===entry.id?<button type="button" className="secondary danger" onClick={()=>void removeDraft(entry.id)}>Удалить</button>:<button type="button" className="icon-button" aria-label={'Удалить '+(entry.name||'черновик')} onClick={()=>setConfirm(entry.id)}><Trash2 size={16}/></button>}</div>)}</div>
      <button type="button" className="primary" onClick={newCharacter}><Plus size={17}/> Новый персонаж</button>
    </Dialog>}
  </div></DetailProvider>
}
