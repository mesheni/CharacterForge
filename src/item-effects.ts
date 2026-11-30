export type ItemEffect = {
  weapon?: { bases: string[]; bonus: number; finesse?: boolean; critical?: number; onHitDamage?: {roll:string;type:'necrotic'}; damageType?: 'radiant' }
  armor?: { bases: string[]; bonus: number; training?: boolean }
  spell?: { bonus: number | 'choice'; dc?: boolean; source?: 'warlock'; family?: 'rod' | 'wand' }
  defense?: number
  hpPerLevel?: number
  constitution?: number
  requires?: 'caster' | 'warlock' | 'arcane' | 'dwarf'
}

const effects = new Map<string, ItemEffect>([
  ['scimitar-of-speed', {weapon:{bases:['scimitar'],bonus:2}}],
  ['dagger-of-venom', {weapon:{bases:['dagger'],bonus:1}}],
  ['mace-of-smiting', {weapon:{bases:['mace'],bonus:1}}],
  ['mage-breaker', {weapon:{bases:['dagger'],bonus:1}}],
  ['namers-needle', {weapon:{bases:['dagger'],bonus:1}}],
  ['shadowfang', {weapon:{bases:['longsword'],bonus:1}}],
  ['grave-reaper', {weapon:{bases:['sickle'],bonus:2,onHitDamage:{roll:'2к8',type:'necrotic'}}}],
  ['quarterstaff-of-the-acrobat', {weapon:{bases:['quarterstaff'],bonus:2}}],
  ['staff-of-striking', {weapon:{bases:['quarterstaff'],bonus:3}}],
  ['staff-of-withering', {weapon:{bases:['quarterstaff'],bonus:0}}],
  ['staff-of-power', {weapon:{bases:['quarterstaff'],bonus:2},spell:{bonus:2},defense:2,requires:'arcane'}],
  ['staff-of-the-magi', {weapon:{bases:['quarterstaff'],bonus:2},spell:{bonus:2},requires:'arcane'}],
  ['sun-blade', {weapon:{bases:['longsword'],bonus:2,finesse:true,damageType:'radiant'}}],
  ['sword-of-answering', {weapon:{bases:['longsword'],bonus:3}}],
  ['sword-of-kas', {weapon:{bases:['longsword'],bonus:3,critical:19}}],
  ['blackrazor', {weapon:{bases:['greatsword'],bonus:3}}],
  ['wave', {weapon:{bases:['trident'],bonus:3}}],
  ['axe-of-the-dwarvish-lords', {weapon:{bases:['battleaxe'],bonus:3}}],
  ['dwarven-thrower', {weapon:{bases:['warhammer'],bonus:3},requires:'dwarf'}],
  ['whelm', {weapon:{bases:['warhammer'],bonus:3},requires:'dwarf'}],
  ['berserker-axe', {weapon:{bases:['halberd','battleaxe','greataxe'],bonus:1},hpPerLevel:1}],
  ['belt-of-dwarvenkind', {constitution:2}],
  ['energy-bow', {weapon:{bases:['longbow','shortbow'],bonus:1}}],
  ['executioners-axe', {weapon:{bases:['halberd','battleaxe','handaxe','greataxe'],bonus:1}}],
  ['glamoured-studded-leather', {armor:{bases:['studded-leather-armor'],bonus:1}}],
  ['dragon-scale-mail', {armor:{bases:['scale-mail'],bonus:1}}],
  ['dwarven-plate', {armor:{bases:['plate-armor','half-plate'],bonus:2}}],
  ['elven-chain', {armor:{bases:['chain-shirt','chain-mail'],bonus:1,training:true}}],
  ['efreeti-chain', {armor:{bases:['chain-shirt','chain-mail'],bonus:3}}],
  ['rod-of-the-pact-keeper', {spell:{bonus:'choice',dc:true,source:'warlock',family:'rod'},requires:'warlock'}],
  ['wand-of-the-war-mage-1-2-or-3', {spell:{bonus:'choice',family:'wand'},requires:'caster'}],
])

for (const bonus of [1,2,3]) {
  effects.set(`rod-of-the-pact-keeper-${bonus}`, {spell:{bonus,dc:true,source:'warlock',family:'rod'},requires:'warlock'})
  effects.set(`wand-of-the-war-mage-${bonus}`, {spell:{bonus,family:'wand'},requires:'caster'})
}

export const itemEffectFor = (id: string) => effects.get(id)
