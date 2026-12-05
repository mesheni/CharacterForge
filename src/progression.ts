import type { Item } from './catalog'
import type { Gear } from './rules'

export type Reward = { copper:number; items:Gear[] }
export type Quest = { id:string; title:string }
export type JournalEntry = { id:string; at:number; title:string } & (
  | ({ kind:'quest'|'event' } & Reward)
  | ({ kind:'purchase'; lots:number; unitCopper:number } & Reward)
  | { kind:'level'; level:number }
)
export type Progression = { quests:Quest[]; journal:JournalEntry[] }

export const emptyProgression:Progression = { quests:[], journal:[] }
const coinRate = { cp:1, sp:10, ep:50, gp:100, pp:1000 } as const

export function goldToCopper(value:number):number|null {
  const copper=Math.round(value*100)
  return value>=0&&Number.isSafeInteger(copper)&&Math.abs(value-copper/100)<1e-9?copper:null
}

export const rewardQuantity = (lot:number|undefined, count:number) => (lot ?? 1) * count

export const rewardQuantityValid = (lot:number|undefined, count:number) =>
  Number.isInteger(count) && count>=1 && count<=999 && rewardQuantity(lot,count)<=999

export function catalogPrice(cost:Item['cost']):number|null {
  if(typeof cost==='number')return goldToCopper(cost)
  const match=cost?.trim().match(/^((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(cp|sp|ep|gp|pp)$/i)
  if(!match)return null
  const copper=Number(match[1].replaceAll(',',''))*coinRate[match[2].toLowerCase() as keyof typeof coinRate]
  return goldToCopper(copper/100)
}

export function progressionTotals(progression:Progression=emptyProgression) {
  let copper=0
  const items:Gear[]=[]
  for(const entry of progression.journal) {
    if(entry.kind==='level')continue
    copper+=(entry.kind==='purchase'?-1:1)*entry.copper
    items.push(...entry.items)
  }
  return {copper,items}
}

export type JournalAction =
  | { kind:'start-quest'; id:string; title:string }
  | ({ kind:'event'; id:string; at:number; title:string } & Reward)
  | ({ kind:'quest'; id:string; at:number } & Reward)
  | { kind:'purchase'; id:string; at:number; item:Gear & {name:string}; unitCopper:number; lots?:number }
  | { kind:'level'; id:string; at:number; level:number; title:string }

const validGear = (item:Gear) => !!item.id&&Number.isInteger(item.quantity)&&item.quantity>=1&&item.quantity<=999
const validCopper = (amount:number) => Number.isSafeInteger(amount)&&amount>=0

export function recordProgression(progress:Progression=emptyProgression,action:JournalAction,balanceCopper:number):Progression {
  if(action.kind==='start-quest') {
    const title=action.title.trim()
    if(!title||progress.quests.some(quest=>quest.id===action.id)||progress.journal.some(entry=>entry.id===action.id))return progress
    return {...progress,quests:[...progress.quests,{id:action.id,title}]}
  }
  if(progress.journal.some(entry=>entry.id===action.id)||action.kind!=='quest'&&progress.quests.some(quest=>quest.id===action.id))return progress
  let entry:JournalEntry
  let quests=progress.quests
  if(action.kind==='purchase') {
    const lots=action.lots??action.item.quantity
    const copper=action.unitCopper*lots
    if(!validCopper(action.unitCopper)||!validGear(action.item)||!Number.isInteger(lots)||lots<1||action.item.quantity%lots!==0||!validCopper(copper)||!validCopper(balanceCopper)||copper>balanceCopper)return progress
    entry={kind:action.kind,id:action.id,at:action.at,title:action.item.name,copper,items:[action.item],lots,unitCopper:action.unitCopper}
  } else if(action.kind==='level') {
    if(!Number.isInteger(action.level)||action.level<2||action.level>20)return progress
    entry=action
  } else {
    const quest=action.kind==='quest'?quests.find(quest=>quest.id===action.id):undefined
    const title=action.kind==='quest'?quest?.title:action.title.trim()
    if(!title||!validCopper(action.copper)||!action.items.every(validGear))return progress
    if(quest)quests=quests.filter(quest=>quest.id!==action.id)
    entry={kind:action.kind,id:action.id,at:action.at,title,copper:action.copper,items:action.items}
  }
  return {quests,journal:[...progress.journal,entry]}
}
