import { canonicalItemId } from './catalog'
import type { Draft } from './rules'

const DATABASE = 'character-forge'
const STORE = 'drafts'
let database: Promise<IDBDatabase> | undefined
function open() {
  if (!database) {
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, {keyPath:'id'})
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    database.catch(() => { database = undefined })
  }
  return database
}
function rekey<T>(record?:Record<string,T>) {
  return record && Object.fromEntries(Object.entries(record).map(([key,value])=>[canonicalItemId(key),value])) as Record<string,T>|undefined
}
function remap(record?:Record<string,string>) {
  return record && Object.fromEntries(Object.entries(record).map(([key,value])=>[canonicalItemId(key),canonicalItemId(value)])) as Record<string,string>|undefined
}
export function normalizeDraftItemIds(draft:Draft):Draft {
  return {...draft,
    bonusGear:draft.bonusGear.map(item=>({...item,id:canonicalItemId(item.id)})),
    magicWeaponTargets:remap(draft.magicWeaponTargets),
    magicWeaponBonuses:rekey(draft.magicWeaponBonuses),
    magicArmorTargets:remap(draft.magicArmorTargets),
    magicArmorBonuses:rekey(draft.magicArmorBonuses),
    magicArmorChoices:remap(draft.magicArmorChoices),
    magicItemBases:remap(draft.magicItemBases),
    magicItemBonuses:rekey(draft.magicItemBonuses),
    activeMagic:draft.activeMagic?.map(canonicalItemId),
    heldMagic:draft.heldMagic?.map(canonicalItemId),
    magicShield:draft.magicShield?canonicalItemId(draft.magicShield):draft.magicShield,
  }
}
export async function loadDrafts() {
  const db = await open()
  return new Promise<Draft[]>((resolve,reject) => {
    const request = db.transaction(STORE).objectStore(STORE).getAll()
    request.onsuccess = () => resolve((request.result as Draft[]).filter(draft=>draft.schema===1).map(normalizeDraftItemIds).sort((a,b)=>b.updated-a.updated))
    request.onerror = () => reject(request.error)
  })
}
export const isStaleSave = (current:{updated:number}|undefined, baseline:number|undefined) =>
  baseline!==undefined && (current ? current.updated > baseline : baseline > 0)
async function write(operation:(store:IDBObjectStore)=>void) {
  const db = await open()
  return new Promise<void>((resolve,reject) => {
    const transaction = db.transaction(STORE, 'readwrite')
    operation(transaction.objectStore(STORE))
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
    transaction.onerror = () => reject(transaction.error)
  })
}
export async function saveDraft(draft:Draft, baseline?:number) {
  const db = await open()
  return new Promise<boolean>((resolve,reject) => {
    const transaction = db.transaction(STORE, 'readwrite')
    const store = transaction.objectStore(STORE)
    const request = store.get(draft.id)
    let conflict = false
    request.onsuccess = () => {
      if (isStaleSave(request.result as Draft | undefined, baseline)) {
        conflict = true
        resolve(false)
        return
      }
      store.put(draft)
    }
    request.onerror = () => reject(request.error)
    transaction.oncomplete = () => { if (!conflict) resolve(true) }
    transaction.onabort = () => reject(transaction.error)
    transaction.onerror = () => reject(transaction.error)
  })
}
export const deleteDraft = (id:string) => write(store=>{store.delete(id)})
export const addDrafts = (drafts:Draft[]) => write(store=>{for(const draft of drafts) store.put(draft)})
