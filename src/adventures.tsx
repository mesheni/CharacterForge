import { useId, useMemo, useState } from 'react'
import { BookOpen, Coins, Feather, Plus, ScrollText, Search, ShoppingBag, Trash2, TrendingUp } from 'lucide-react'
import { isLegacyItemAlias, isUnpricedAmmoAlias, itemLabel, type Item } from './catalog'
import type { Draft, Gear, Sheet } from './rules'
import { catalogPrice, emptyProgression, goldToCopper, rewardQuantity, rewardQuantityValid, type JournalAction, type Reward } from './progression'

const money = (copper:number) => (copper/100).toLocaleString('ru')+' зм'
const validCount = (count:string) => Number.isInteger(Number(count))&&Number(count)>=1&&Number(count)<=999
const id = () => crypto.randomUUID()
const entryNames = {quest:'Квест завершён',event:'Событие',purchase:'Покупка',level:'Новый уровень'}
const logDate = new Intl.DateTimeFormat('ru', {dateStyle:'medium'})
type RecordAction = (action:JournalAction)=>void

type Stock = { item:Item; name:string; copper:number|null; lot:number }
function ItemPicker({stock, selected, choose, label, shop=false}:{stock:Stock[];selected:Stock|null;choose:(value:Stock)=>void;label:string;shop?:boolean}) {
  const [query,setQuery]=useState('')
  const [limit,setLimit]=useState(8)
  const search=query.trim().toLowerCase().replaceAll('ё','е')
  const results=search?stock.filter(({item,name})=>[item.name,name].some(value=>value.toLowerCase().replaceAll('ё','е').includes(search))):[]
  return <div className="adventure-picker">
    <label className="search-field"><Search size={16}/><input aria-label={label} placeholder="Введите название предмета" value={query} onKeyDown={event=>{if(event.key==='Enter')event.preventDefault()}} onChange={event=>{setQuery(event.target.value);setLimit(8)}}/></label>
    {search&&<div className="adventure-stock">{results.slice(0,limit).map(row=><button key={row.item.id} type="button" aria-pressed={selected?.item.id===row.item.id} onClick={()=>{choose(row);setQuery('')}}>
      <span>{row.name}</span>{shop&&<small>{row.copper===null?'Нет цены':money(row.copper)}{row.lot>1?` / ${row.lot} шт.`:''}</small>}
    </button>)}
      {results.length===0&&<p className="field-note">Ничего не найдено. Попробуйте другое название.</p>}
      {results.length>limit&&<button type="button" onClick={()=>setLimit(limit+12)}>Показать ещё</button>}
    </div>}
  </div>
}

function Shop({stock,balance,record}:{stock:Stock[];balance:number;record:RecordAction}) {
  const [selected,setSelected]=useState<Stock|null>(null)
  const [price,setPrice]=useState('')
  const [count,setCount]=useState('1')
  const unitCopper=price.trim()?goldToCopper(Number(price)):null
  const amount=unitCopper===null?null:unitCopper*Number(count)
  const quantity=(selected?.lot??1)*Number(count)
  const valid=selected&&amount!==null&&Number.isSafeInteger(amount)&&validCount(count)&&quantity<=999
  return <form className="adventure-form" onSubmit={event=>{
    event.preventDefault()
    if(!valid||amount>balance||unitCopper===null)return
    record({kind:'purchase',id:id(),at:Date.now(),unitCopper,lots:Number(count),item:{id:selected.item.id,name:selected.name,quantity}})
    setSelected(null);setPrice('');setCount('1')
  }}>
    <ItemPicker stock={stock} selected={selected} label="Поиск в магазине" shop choose={row=>{
      setSelected(row);setCount('1');setPrice(row.copper===null?'':String(row.copper/100))
    }}/>
    {!selected&&<p className="field-note">Найдите предмет из каталога вашей редакции. Цену можно изменить перед покупкой.</p>}
    {selected&&<>
      <div className="adventure-selection"><strong>{selected.name}{selected.lot>1?` × ${selected.lot} в наборе`:''}</strong>
        <small>{selected.copper===null?'В каталоге нет фиксированной цены.':`Цена в каталоге: ${money(selected.copper)}.`} Новая цена действует только на эту покупку.</small>
      </div>
      <div className="adventure-fields">
        <label className="field">{selected.lot===1?'Цена за предмет, зм':'Цена за набор, зм'}<input type="number" min="0" step="0.01" required value={price} onChange={event=>setPrice(event.target.value)}/></label>
        <label className="field">{selected.lot===1?'Количество':'Количество наборов'}<input type="number" min="1" max={Math.floor(999/selected.lot)} step="1" required value={count} onChange={event=>setCount(event.target.value)}/></label>
      </div>
      {valid&&amount>balance&&<p className="warning">Не хватает {money(amount-balance)}.</p>}
      {quantity>999&&<p className="field-note">За одну покупку можно добавить не больше 999 предметов.</p>}
      <div className="adventure-actions"><button className="primary" disabled={!valid||amount!>balance}>Купить{valid?` за ${money(amount)}`:''}</button></div>
    </>}
  </form>
}

function RewardForm({stock,quest,save,cancel}:{stock:Stock[];quest?:string;save:(title:string,reward:Reward)=>void;cancel?:()=>void}) {
  const [title,setTitle]=useState('')
  const [gold,setGold]=useState('')
  const [selected,setSelected]=useState<Stock|null>(null)
  const [custom,setCustom]=useState('')
  const [count,setCount]=useState('1')
  const [items,setItems]=useState<Gear[]>([])
  const copper=goldToCopper(Number(gold))
  const name=custom.trim()||selected?.name||''
  const canAdd=!!name&&rewardQuantityValid(selected?.lot,Number(count))
  const pendingItem:Gear|undefined=canAdd?{id:selected?.item.id??'custom-'+name.toLowerCase(),name,quantity:rewardQuantity(selected?.lot,Number(count))}:undefined
  const valid=!!(quest||title.trim())&&copper!==null&&(!name||!!pendingItem)
  return <form className="adventure-form" onSubmit={event=>{
    event.preventDefault()
    if(!valid)return
    save(quest??title.trim(),{copper,items:pendingItem?[...items,pendingItem]:items})
    setTitle('');setGold('');setSelected(null);setCustom('');setCount('1');setItems([])
  }}>
    {quest?<h3>Награда за квест «{quest}»</h3>:<label className="field">Название события<input required maxLength={120} value={title} onChange={event=>setTitle(event.target.value)} placeholder="Например, находка в подземелье"/></label>}
    <label className="field adventure-gold">Награда, зм<input type="number" min="0" step="0.01" placeholder="0" value={gold} onChange={event=>setGold(event.target.value)}/></label>
    <fieldset className="adventure-loot"><legend>Предметы в награду</legend>
      {!!items.length&&<ul className="adventure-loot-list">{items.map((item,index)=><li key={index}>{item.name} × {item.quantity}<button type="button" className="icon-button" aria-label={`Убрать ${item.name} из награды`} onClick={()=>setItems(items.filter((_,i)=>i!==index))}><Trash2 size={15}/></button></li>)}</ul>}
      <ItemPicker stock={stock} selected={selected} label="Поиск предмета для награды" choose={row=>{setSelected(row);setCustom('');setCount('1')}}/>
      {selected?<div className="adventure-selection"><strong>{selected.name}</strong><button type="button" className="text-button" onClick={()=>setSelected(null)}>Убрать выбор</button></div>:<label className="field">Или свой предмет<input value={custom} maxLength={120} onChange={event=>setCustom(event.target.value)}/></label>}
      {!!name&&<div className="adventure-fields">
        <label className="field">Количество в награде<input type="number" min="1" max="999" step="1" required value={count} onChange={event=>setCount(event.target.value)}/></label>
        <button type="button" className="secondary" disabled={!pendingItem} onClick={()=>{
          if(!pendingItem)return
          setItems([...items,pendingItem]);setSelected(null);setCustom('');setCount('1')
        }}><Plus size={15}/> Добавить предмет</button>
      </div>}
      {!!name&&validCount(count)&&!rewardQuantityValid(selected?.lot,Number(count))&&<p className="field-note">За одну награду можно добавить не больше 999 предметов.</p>}
    </fieldset>
    <div className="adventure-actions">{cancel&&<button type="button" className="secondary" onClick={cancel}>Отмена</button>}
      <button className="primary" disabled={!valid}>{quest?'Завершить и начислить награду':'Записать событие'}</button>
    </div>
  </form>
}

function Quests({progress,stock,record}:{progress:Draft['progression'];stock:Stock[];record:RecordAction}) {
  const [title,setTitle]=useState('')
  const [closing,setClosing]=useState('')
  const quests=progress?.quests??[]
  const current=quests.find(quest=>quest.id===closing)
  return <div className="adventure-form">
    <form className="adventure-fields" onSubmit={event=>{
      event.preventDefault()
      if(!title.trim())return
      record({kind:'start-quest',id:id(),title});setTitle('')
    }}>
      <label className="field">Название квеста<input required maxLength={120} value={title} onChange={event=>setTitle(event.target.value)}/></label>
      <button className="secondary" disabled={!title.trim()}><Plus size={15}/> Добавить квест</button>
    </form>
    {quests.length?<ul className="adventure-quests">{quests.map(quest=><li key={quest.id}><strong>{quest.title}</strong><button className="secondary" type="button" aria-pressed={closing===quest.id} onClick={()=>setClosing(quest.id)}>Завершить</button></li>)}</ul>:<p className="field-note">Активных квестов нет. Награду можно указать при завершении.</p>}
    {current&&<RewardForm key={current.id} quest={current.title} stock={stock} cancel={()=>setClosing('')} save={(_,reward)=>{
      record({kind:'quest',id:current.id,at:Date.now(),...reward});setClosing('')
    }}/>}
  </div>
}

const sections=[{id:'history',label:'История',icon:BookOpen},{id:'quests',label:'Квесты',icon:ScrollText},{id:'shop',label:'Магазин',icon:ShoppingBag},{id:'event',label:'Событие',icon:Feather}] as const

export function Adventures({draft,sheet,record,levelUp}:{draft:Draft;sheet:Sheet;record:RecordAction;levelUp:()=>void}) {
  const [section,setSection]=useState<typeof sections[number]['id']>('history')
  const titleId=useId()
  const progress=draft.progression??emptyProgression
  const stock=useMemo(()=>sheet.catalog.items.filter(item=>item.id!=='unarmed'&&!isLegacyItemAlias(sheet.edition,item.id)&&!isUnpricedAmmoAlias(item)).map(item=>({
    item,name:itemLabel(item),copper:catalogPrice(item.cost),lot:item.quantity??Number(item.id.match(/^(?:arrows|crossbow-bolts|sling-bullets|blowgun-needles)-(20|50)$/)?.[1]??1),
  })),[sheet.catalog.items,sheet.edition])
  const balance=Math.round(sheet.gold*100)
  return <section className="adventures" aria-labelledby={titleId}>
    <div className="adventure-header">
      <div><h2 id={titleId}>Журнал приключений</h2><p><span>Уровень {sheet.level}</span><span aria-live="polite"><Coins size={15}/> В кошельке {money(balance)}</span></p></div>
      {sheet.level<20?<button className="secondary" type="button" onClick={levelUp}><TrendingUp size={17}/> Повысить уровень</button>:<p className="field-note">Достигнут 20-й уровень</p>}
    </div>
    <div className="adventure-nav" role="group" aria-label="Разделы журнала">{sections.map(({id,label,icon:Icon})=><button key={id} type="button" aria-pressed={section===id} onClick={()=>setSection(id)}><Icon size={15}/>{label}</button>)}</div>
    <div className="adventure-body">
      {section==='history'&&(progress.journal.length?<ol className="adventure-history">{[...progress.journal].reverse().map(entry=><li key={entry.id}>
        <div><small>{entryNames[entry.kind]} · {logDate.format(entry.at)}</small><h3>{entry.title}</h3>
        {entry.kind!=='level'&&entry.items.length>0&&<p>{entry.items.map(item=>`${item.name??item.id} × ${item.quantity}`).join(', ')}</p>}</div>
        {entry.kind!=='level'&&<strong className={entry.kind==='purchase'?'adventure-debit':'adventure-credit'}>{entry.kind==='purchase'&&entry.copper>0?'−':entry.copper>0?'+':''}{money(entry.copper)}</strong>}
      </li>)}</ol>:<p className="muted">Здесь будут новые уровни, покупки, выполненные квесты и события.</p>)}
      {section==='quests'&&<Quests progress={progress} stock={stock} record={record}/>}
      {section==='shop'&&<Shop stock={stock} balance={balance} record={record}/>}
      {section==='event'&&<RewardForm stock={stock} save={(title,reward)=>{record({kind:'event',id:id(),at:Date.now(),title,...reward});setSection('history')}}/>}
    </div>
  </section>
}
