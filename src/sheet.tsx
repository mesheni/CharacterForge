import { Activity, BookOpen, Check, ChevronRight, Feather, Gem, ScrollText, Shield, Sparkles, Swords } from 'lucide-react'
import { abilities, abilityName, itemLabel, spellLabel } from './catalog'
import { giantStrengthBelts, sign, type Draft, type MagicSource, type Sheet } from './rules'
import { DetailButton } from './detail-dialog'
import { fieldKind, RuleMark, RuleModifier, RuleText } from './rule-display'

export function sheetIdentity(draft:Draft,sheet:Sheet) {
  const classes=Object.entries(sheet.classLevels).map(([id,n])=>[sheet.catalog.classes.find(cls=>cls.id===id)?.name+' '+n,sheet.subclasses[id]].filter(Boolean).join(' · '))
  return [sheet.species?.name,sheet.lineage,sheet.background?.name,...classes,draft.alignment].filter(Boolean).join(' / ')
}
export function combatValues(sheet:Sheet):[string,string][] {
  const initiativeStatus=sheet.initiativeDisadvantage?(sheet.initiativeAdvantage?' · преимущество и помеха отменяют друг друга':' · помеха от доспеха')
    :sheet.initiativeAdvantage?' · преимущество':''
  return [
    ['Класс доспеха',String(sheet.armor)],['Максимум хитов',String(sheet.hp)],['Инициатива',sign(sheet.initiative)+initiativeStatus],
    ['Скорость',sheet.speed+' фт.'],['Бонус мастерства',sign(sheet.proficiency)],['Пассивная внимательность',String(sheet.passive)],
    ['Кости хитов',Object.entries(sheet.hitDice).map(([die,n])=>n+'d'+die).join(', ')||'—'],['Размер',sheet.size],['Опыт',String(sheet.experience)],
    ...(sheet.protectionRing||sheet.protectionCloak ? [['Магическая защита',[sheet.protectionRing?'кольцо +1':undefined,sheet.protectionCloak?'плащ +1':undefined].filter(Boolean).join(', ')+' к КД и спасброскам']] as [string,string][] : []),
    ...(sheet.luckstone ? [['Камень удачи','+1 к проверкам характеристик и спасброскам']] as [string,string][] : []),
    ...(sheet.healthAmulet ? [['Амулет здоровья','Телосложение не ниже 19']] as [string,string][] : []),
    ...(sheet.intellectHeadband ? [['Повязка интеллекта','Интеллект не ниже 19']] as [string,string][] : []),
    ...(sheet.ogreGauntlets ? [['Рукавицы силы огра','Сила не ниже 19']] as [string,string][] : []),
    ...(sheet.eyesOfDeceit ? [['Очи обмана','+5 к проверкам Харизмы (Обман)']] as [string,string][] : []),
    ...(sheet.stridingBoots ? [['Сапоги ходьбы и прыжков','Скорость не ниже 30 фт.; прыжок до 30 фт. за 10 фт. движения раз за ход']] as [string,string][] : []),
    ...(sheet.climbSpeed ? [['Скорость лазания',sheet.climbSpeed+' фт.']] as [string,string][] : []),
    ...(sheet.swimSpeed ? [['Скорость плавания',sheet.swimSpeed+' фт.'+(sheet.swimmingRing&&sheet.swimSpeed===40?' · кольцо плавания':'')]] as [string,string][] : []),
    ...(sheet.magicShieldBonus ? [['Магический щит','+2 за щит и +'+sheet.magicShieldBonus+' к КД']] as [string,string][] : []),
    ...(sheet.magicArmorBonus ? [['Магический доспех','+'+sheet.magicArmorBonus+' к КД']] as [string,string][] : []),
    ...Object.values(sheet.itemEffects).flatMap(({item,effect,reason,holdReason}):[string,string][]=>
      effect.defense&&!reason&&!holdReason?[[itemLabel(item),'+'+effect.defense+' к КД и спасброскам']]:[]),
    ...sheet.activeGiantBelts.map(id=>[sheet.catalog.items.find(item=>item.id===id)?.ru??id,'Сила не ниже '+giantStrengthBelts[id]] as [string,string]),
    ...(sheet.genericGiantBeltScore ? [['Пояс силы великана','Сила не ниже '+sheet.genericGiantBeltScore]] as [string,string][] : []),
    ...(sheet.bracersDefenseActive ? [['Наручи защиты','+2 к КД без доспеха и щита']] as [string,string][] : []),
    ...(sheet.armorTrainingPenalty ? [['Доспех без обучения','Помеха проверкам, спасброскам и атакам с Силой или Ловкостью; нельзя сотворять заклинания.']] as [string,string][] : []),
    ...(sheet.shieldEquipped&&!sheet.shieldBonus ? [['Щит без обучения','Бонус щита к КД не применяется.']] as [string,string][] : []),
    ...(sheet.landDefense ? [['Сопротивление · круг земли',sheet.landDefense],['Иммунитет · круг земли','Состояние «Отравленный»']] as [string,string][] : []),
  ]
}
export function coins(draft:Draft,sheet:Sheet) {
  return [sheet.gold.toLocaleString('ru')+' зм',draft.otherCoins.sp+' см',draft.otherCoins.cp+' мм',draft.otherCoins.ep+' эм',draft.otherCoins.pp+' пм'].join(' · ')
}
export function inventoryItemState(sheet:Sheet,item:Sheet['items'][number]) {
  const used=item.id==='eyes-of-deceit'&&sheet.eyesOfDeceit||item.id==='ring-of-swimming'&&sheet.swimmingRing||item.id==='boots-of-elvenkind'&&sheet.elvenBoots
  return '× '+item.quantity+(sheet.attunedItems.includes(item.id)?' · настроен':used?' · используется':'')
}
export function InventoryState({sheet,item}:{sheet:Sheet;item:Sheet['items'][number]}) {
  const [quantity,status]=inventoryItemState(sheet,item).split(' · ')
  return <><RuleMark kind="neutral" value={quantity}/>{status&&<> · <RuleMark kind="condition" value={status}/></>}</>
}
export function skillRollStatus(skill:Sheet['skills'][number]) {
  return skill.advantage&&skill.disadvantage?'Преимущество и помеха от доспеха отменяют друг друга':skill.advantage?(skill.id==='athletics'?'Преимущество · Выдающийся атлет':'Преимущество от эльфийского снаряжения'):skill.disadvantage?'Помеха от доспеха':''
}
export function saveRollStatus(save:Sheet['saves'][number]) {
  if(save.advantage&&save.disadvantage)return 'Преимущество и помеха от доспеха отменяют друг друга'
  return save.advantage?'Преимущество · Несокрушимый':save.disadvantage?'Помеха от доспеха':''
}
export function AttackRows({attacks}:{attacks:Sheet['attacks']}) {
  return <div className="sheet-table sheet-attacks">{attacks.map(attack=><div key={attack.name}>
    <span><RuleText text={attack.name}/>{attack.detail&&<small><RuleText text={attack.detail}/></small>}</span>
    <strong><RuleModifier value={attack.bonus}/></strong><span><RuleText text={attack.damage} kind="magic"/></span>
  </div>)}</div>
}
export function MagicStats({source}:{source:MagicSource}) {
  return <><RuleMark kind="stat" value={abilityName[source.ability]}/> · <RuleMark kind="magic" value={'Сл '+source.dc}/> · атака <RuleModifier value={source.attack}/></>
}
export function biography(draft:Draft):[string,string][] {
  return ([['Внешность',draft.appearance],['Биография',draft.story],['Связи',draft.bonds],['Цели',draft.goals]] as [string,string][]).filter(([,text])=>text.trim())
}
export function CharacterSheet({draft,sheet,jump}:{draft:Draft;sheet:Sheet;jump:(step:number)=>void}) {
  const sections = [
    {id:'combat',name:'Бой'},{id:'skills',name:'Навыки'},{id:'features',name:'Способности'},
    ...(sheet.magic.length||sheet.slots.length||sheet.pact?[{id:'magic',name:'Магия'}]:[]),{id:'equipment',name:'Инвентарь'},...(biography(draft).length?[{id:'history',name:'История'}]:[]),
  ]
  return <>
    {!sheet.ready&&<section className="warning sheet-issues"><strong>Для готовой анкеты осталось завершить выборы</strong>
      <ul>{sheet.issues.map((issue,index)=><li key={index}><button type="button" onClick={()=>jump(issue.step)}>{issue.message}<ChevronRight size={14}/></button></li>)}</ul>
    </section>}
    <section className="panel sheet-card">
      <div className="character-identity">{draft.portrait&&<img src={draft.portrait} alt="Портрет героя"/>}<div><span className="eyebrow">D&D {sheet.edition} · УРОВЕНЬ {sheet.level}</span><h2>{sheet.name}</h2><p>{sheetIdentity(draft,sheet)||'Заполните информацию о герое'}</p></div>{sheet.ready&&<span className="sheet-ready"><Check size={14}/> Готово к игре</span>}</div>
      <div className="sheet-nav">{sections.map(item=><a key={item.id} href={'#'+item.id}>{item.name}</a>)}</div>
      <div className="sheet-abilities">{abilities.map(id=><div key={id}><span>{abilityName[id]}</span><strong><RuleMark kind="stat" value={sheet.values[id]}/></strong><small><RuleModifier value={sheet.mods[id]}/></small></div>)}</div>
    </section>
    <section className="panel sheet-card" id="combat">
      <h2><Shield size={20}/> Боевые показатели</h2>
      <div className="combat-grid">{combatValues(sheet).map(([label,value])=><div key={label}><span>{label}</span><strong><RuleText text={value} kind={fieldKind(label)}/></strong></div>)}</div>
      <h3><Swords size={16}/> Атаки</h3>
      <AttackRows attacks={sheet.attacks}/>
    </section>
    <section className="panel sheet-card" id="skills">
      <h2><Activity size={20}/> Навыки и спасброски</h2>
      <div className="sheet-split">
        <div><h3>Навыки</h3><div className="sheet-table two">{sheet.skills.map(skill=>{
          const status=skillRollStatus(skill)
          return <div key={skill.id}><span>{skill.name}{skill.expert&&<small><RuleMark kind="bonus" value="Компетентность"/></small>}{status&&<small><RuleText text={status}/></small>}</span><strong className={skill.proficient?'accent':''}><RuleModifier value={skill.value}/></strong></div>
        })}</div></div>
        <div><h3>Спасброски</h3><div className="sheet-table two">{sheet.saves.map(save=>{
          const status=saveRollStatus(save)
          return <div key={save.id}><span>{save.name}{status&&<small><RuleText text={status}/></small>}</span><strong className={save.proficient?'accent':''}><RuleModifier value={save.value}/></strong></div>
        })}</div>
          <h3>Владения</h3><p>{[...sheet.profs,...sheet.tools].join(', ')||'—'}</p><h3>Языки</h3><p>{sheet.languages.join(', ')}</p>
        </div>
      </div>
    </section>
    <section className="panel sheet-card" id="features">
      <h2><Sparkles size={20}/> Черты и способности</h2>
      {sheet.features.length===0&&<p className="muted">Особенности появятся после выбора класса и происхождения.</p>}
      <div className="gain-list">{sheet.features.map((feature,index)=><div className="detail-row" key={feature.name+index}>
        <span><RuleText text={feature.name}/> <small>{feature.source}{feature.level?<> · <RuleMark kind="stat" value={feature.level+' ур.'}/></>:null}</small></span>
        <DetailButton edition={sheet.edition} name={feature.name} entry={feature.detailRef} source={feature.source} url={feature.url} note={feature.detail}/>
      </div>)}</div>
    </section>
    {sections.some(section=>section.id==='magic')&&<section className="panel sheet-card" id="magic"><h2><BookOpen size={20}/> Заклинания</h2>
      {sheet.armorTrainingPenalty&&<p className="field-note">Чтобы сотворять заклинания, смените доспех на тот, с которым есть тренированность.</p>}
      {sheet.slots.length>0&&<div className="combat-grid">{sheet.slots.map((count,index)=><div key={index}><span>Ячейки {index+1}-го уровня</span><strong><RuleMark kind="magic" value={count}/></strong></div>)}</div>}
      {sheet.pact&&<p><strong>Магия договора</strong> · <RuleMark kind="magic" value={`${sheet.pact.count} яч. ${sheet.pact.level}-го уровня`}/></p>}
      {sheet.magic.map((source,index)=><div className="magic-source" key={index}><h3>{source.name}</h3><p><MagicStats source={source}/></p>
        <div className="gain-list">{source.spells.map(({spell,status})=><div className="detail-row" key={spell.id}>
          <span>{spellLabel(spell)} <small><RuleMark kind="magic" value={spell.level===0?'Заговор':'Ур. '+spell.level}/> · <RuleMark kind="condition" value={status}/></small></span>
          <DetailButton edition={sheet.edition} name={spellLabel(spell)} entry={{section:'spells',id:spell.id}} context={[
            ['Сл спасброска от ваших заклинаний',String(source.dc)],['Бонус атаки вашими заклинаниями',sign(source.attack)],
          ]}/>
        </div>)}</div>
      </div>)}
    </section>}
    <section className="panel sheet-card" id="equipment"><h2><Gem size={20}/> Инвентарь</h2><p><RuleText text={coins(draft,sheet)}/></p>
      <div className="inventory-list">{sheet.items.map(item=><div key={item.id}><span><RuleText text={item.name}/></span><strong><InventoryState sheet={sheet} item={item}/></strong>
        <DetailButton edition={sheet.edition} name={item.name} entry={{section:'items',id:item.id}} characterItem/></div>)}</div>
    </section>
    {biography(draft).length>0&&<section className="panel sheet-card" id="history"><h2><Feather size={20}/> История</h2>
      {biography(draft).map(([label,text])=><div key={label}><h3>{label}</h3><p className="reference-text">{text}</p></div>)}
    </section>}
  </>
}
