import { describe, expect, it } from 'vitest'
import { catalogFor } from '../src/catalog'
import { itemEffectFor } from '../src/item-effects'
import { createDraft, derive, type Draft } from '../src/rules'

function hero(classes: string[], base = [15,14,13,12,10,8]): Draft {
  const draft = createDraft('2024')
  return {...draft, target:classes.length, base, levels:classes.map(classId=>({classId,choices:{}}))}
}

describe('постоянные эффекты персонажа D&D 2024', () => {
  it('показывает отдельную атаку Скимитаром скорости и снимает бонус при отмене настройки', () => {
    const draft = hero(['fighter'])
    draft.bonusGear = [{id:'scimitar',quantity:1},{id:'scimitar-of-speed',quantity:1}]
    draft.activeMagic = ['scimitar-of-speed']
    const sheet = derive(draft)
    expect(sheet.attacks.find(attack=>attack.id==='scimitar')).toMatchObject({bonus:4,damage:'1d6 +2'})
    expect(sheet.attacks.find(attack=>attack.id==='scimitar-of-speed')).toMatchObject({bonus:6,damage:'1d6 +4'})
    expect(derive({...draft,activeMagic:[]}).attacks.find(attack=>attack.id==='scimitar-of-speed')).toMatchObject({bonus:4,damage:'1d6 +2'})
    expect(derive({...draft,bonusGear:draft.bonusGear.slice(0,1)}).attacks.find(attack=>attack.id==='scimitar-of-speed')).toBeUndefined()
  })

  it('включает бонус жезла только для заклинаний колдуна после выбора разновидности', () => {
    const draft = hero(['warlock','wizard'], [8,12,10,15,13,14])
    draft.options.multiclass = true
    draft.levels[0].choices.cantrips = ['eldritch-blast']
    draft.levels[1].choices.cantrips = ['fire-bolt']
    draft.bonusGear = [{id:'rod-of-the-pact-keeper',quantity:1}]
    draft.activeMagic = ['rod-of-the-pact-keeper']
    draft.heldMagic = draft.activeMagic
    const before = derive(draft)
    const after = derive({...draft,magicItemBonuses:{'rod-of-the-pact-keeper':2}})
    const warlock = before.magic.find(source=>source.name==='Колдун')!
    expect(after.magic.find(source=>source.name==='Колдун')).toMatchObject({dc:warlock.dc+2,attack:warlock.attack+2})
    expect(after.magic.find(source=>source.name==='Волшебник')).toEqual(before.magic.find(source=>source.name==='Волшебник'))
    expect(derive({...draft,base:[8,14,10,15,13,12],magicItemBonuses:{'rod-of-the-pact-keeper':2}}).magic.find(source=>source.name==='Волшебник')).toBeUndefined()
  })

  it('учитывает только один настроенный жезл из одной семьи', () => {
    const draft = hero(['warlock'])
    draft.levels[0].choices.cantrips = ['eldritch-blast']
    draft.bonusGear = [{id:'rod-of-the-pact-keeper-1',quantity:1},{id:'rod-of-the-pact-keeper-3',quantity:1}]
    draft.activeMagic = ['rod-of-the-pact-keeper-1','rod-of-the-pact-keeper-3']
    draft.heldMagic = draft.activeMagic
    const sheet = derive(draft)
    const baseline = derive({...draft,activeMagic:[]})
    expect(sheet.magic[0].attack).toBe(baseline.magic[0].attack+3)
    expect(sheet.attunedItems).toEqual(['rod-of-the-pact-keeper-3'])
    expect(sheet.itemEffects['rod-of-the-pact-keeper-1'].reason).toContain('другую разновидность')
  })

  it('учитывает бонусы фокусов только для свободных рук', () => {
    const draft = hero(['warlock'])
    draft.levels[0].choices.cantrips = ['eldritch-blast']
    draft.bonusGear = ['staff-of-power','rod-of-the-pact-keeper-3','wand-of-the-war-mage-3','shield'].map(id=>({id,quantity:1}))
    draft.activeMagic = ['staff-of-power','rod-of-the-pact-keeper-3','wand-of-the-war-mage-3']
    draft.shield = false
    const initial = derive(draft)
    const held = derive({...draft,heldMagic:draft.activeMagic})
    expect(held.magic[0].attack).toBe(initial.magic[0].attack+5)
    expect(held.itemEffects['wand-of-the-war-mage-3'].holdReason).toContain('свободной руки')
    const withShield = derive({...draft,heldMagic:draft.activeMagic,shield:true})
    expect(withShield.magic[0].attack).toBe(initial.magic[0].attack+2)
  })

  it('учитывает прибавку Телосложения от пояса и хиты по уровням от секиры', () => {
    const draft = hero(['fighter','fighter'])
    draft.bonusGear = [{id:'belt-of-dwarvenkind',quantity:1},{id:'berserker-axe',quantity:1}]
    const base = derive(draft)
    const active = derive({...draft,magicItemBases:{'berserker-axe':'greataxe'},activeMagic:['belt-of-dwarvenkind','berserker-axe']})
    expect(active.values.con).toBe(base.values.con+2)
    expect(active.hp).toBe(base.hp+4)
    expect(active.languages).toContain('Дварфский')
  })

  it('показывает отдельные кости дополнительного урона Жнеца могил при попадании', () => {
    const draft = hero(['fighter'])
    draft.bonusGear = [{id:'grave-reaper',quantity:1}]
    const attack = derive({...draft,activeMagic:['grave-reaper']}).attacks.find(entry=>entry.id==='grave-reaper')
    expect(attack?.detail).toContain('2к8 некротического урона')
  })

  it('совмещает надетый магический доспех со щитом и снимает прибавку после смены доспеха', () => {
    const draft = hero(['fighter'])
    draft.bonusGear = [{id:'glamoured-studded-leather',quantity:1},{id:'shield',quantity:1},{id:'studded-leather-armor',quantity:1}]
    draft.armor = 'glamoured-studded-leather'
    draft.shield = true
    expect(derive(draft).armor).toBe(17)
    expect(derive({...draft,armor:'none'}).armor).toBe(14)
  })

  it('показывает помеху от необученного доспеха в атаках, навыках и спасбросках', () => {
    const draft = hero(['wizard'])
    draft.bonusGear = [{id:'chain-mail',quantity:1}]
    draft.armor = 'chain-mail'
    const sheet = derive(draft)
    expect(sheet.skills.find(skill=>skill.id==='athletics')?.disadvantage).toBe(true)
    expect(sheet.skills.find(skill=>skill.id==='arcana')?.disadvantage).toBe(false)
    expect(sheet.saves.find(save=>save.id==='dex')?.disadvantage).toBe(true)
    expect(sheet.initiativeDisadvantage).toBe(true)
    expect(sheet.attacks.find(attack=>attack.id==='unarmed')?.detail).toContain('Помеха от доспеха')
    expect(derive({...draft,armor:'none'}).saves.find(save=>save.id==='dex')?.disadvantage).toBe(false)
  })

  it('пересчитывает бонус мастерства и хиты по допустимым уровням после ранней правки', () => {
    const draft = hero(['fighter','fighter','fighter','fighter','rogue'])
    draft.options.multiclass = true
    const normal = derive(draft)
    expect(normal.proficiency).toBe(3)
    const changed = derive({...draft,base:[15,8,13,12,10,14]})
    expect(changed.classLevels).toEqual({fighter:4})
    expect(changed.hitDice).toEqual({10:4})
    expect(changed.proficiency).toBe(2)
    expect(changed.hp).toBeLessThan(normal.hp)
    expect(changed.issues.some(issue=>issue.step===5&&issue.message.includes('Ловкость'))).toBe(true)
  })

  it('сохраняет плавание и лазание следопыта в тяжёлом доспехе и выбирает большую скорость плавания', () => {
    const draft = hero(Array(6).fill('ranger'))
    draft.bonusGear = [{id:'chain-mail',quantity:1},{id:'ring-of-swimming',quantity:1}]
    const heavy = derive({...draft,armor:'chain-mail',activeMagic:['ring-of-swimming']})
    expect(heavy).toMatchObject({speed:30,climbSpeed:30,swimSpeed:40})
    expect(derive({...draft,armor:'none'})).toMatchObject({speed:40,climbSpeed:40,swimSpeed:40})
  })

  it('применяет посох силы только при допустимой настройке и складывает его защиту с кольцом', () => {
    const draft = hero(['wizard'])
    draft.armor = 'none'
    draft.levels[0].choices.cantrips = ['fire-bolt']
    draft.bonusGear = [{id:'staff-of-power',quantity:1},{id:'ring-of-protection',quantity:1}]
    draft.activeMagic = ['staff-of-power','ring-of-protection']
    draft.heldMagic = ['staff-of-power']
    const inactive = derive({...draft,activeMagic:['ring-of-protection']})
    const active = derive(draft)
    expect(active.armor).toBe(inactive.armor+2)
    expect(active.saves[0].value).toBe(inactive.saves[0].value+2)
    expect(active.magic[0]).toMatchObject({dc:inactive.magic[0].dc,attack:inactive.magic[0].attack+2})
    const fighter = derive({...draft,levels:[{classId:'fighter',choices:{}}]})
    expect(fighter.itemEffects['staff-of-power'].reason).toContain('Требуется уровень')
    expect(fighter.armor).toBe(inactive.armor)
  })

  it('разрешает базовые типы оружия и доспехов по ID рабочего каталога', () => {
    const catalog = catalogFor('2024','all')
    const items = new Map(catalog.items.map(item=>[item.id,item]))
    for(const item of catalog.items){
      const effect = itemEffectFor(item.id)
      for(const id of effect?.weapon?.bases??[]) expect(items.get(id)?.kind).toBe('weapon')
      for(const id of effect?.armor?.bases??[]) expect(items.get(id)?.kind).toBe('armor')
    }
  })

  it('добавляет экспертизу в Восприятии от Наблюдательного и меняет пассивное значение', () => {
    const draft = hero(Array(4).fill('fighter'),[15,13,12,10,14,8])
    draft.levels[0].choices['class-skills'] = ['perception','athletics']
    draft.levels[3].choices = {advancement:['observant'],'Воин · 4-feat-increase':['wis'],'Воин · 4-feat-skill':['perception']}
    const sheet = derive(draft)
    expect(sheet.skills.find(skill=>skill.id==='perception')).toMatchObject({expert:true,value:6})
    expect(sheet.passive).toBe(16)
  })
})
