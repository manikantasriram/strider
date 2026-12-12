import { test } from 'node:test'
import assert from 'node:assert/strict'
import { templates, suggest, parseRecipe, recipe, clockText, readLocal, saveLocal } from '../app/src/recipes.js'
import { orderedLayouts, matches, focusedId, layoutKey, activeProfile, profiles, appearance } from '../app/src/workspace.js'

test('shared splits accept every integer ratio in bounds and only that data', () => {
  for(let n=25; n<=75; n++) assert.equal(parseRecipe(recipe(n)), n)
  for (const input of [null, '', 'null', '[]', 'false', recipe(24), recipe(76), recipe(50.1),
    recipe('50'), recipe(null), ' '.repeat(900)+recipe(40), '{"split":65}',
    '{"format":"strider-layout-1","split":60,"apps":["example"]}',
    '{"format":"strider-layout-1","split":50,"__proto__":1}']) {
    assert.throws(() => parseRecipe(input))
  }
})
const strip = { mode:'strip', focused:3, columns:[
  {pinned:'left',windows:[{ id:'8',exe:'code.exe'}]},
  {windows:[{id:'9',exe:'Chrome.exe'}]},
  {windows:[{id:'6',exe:'Code.exe'},{id:'7',exe:'notepad.exe',active:true}]}
]}
test('pairing skips pinned windows and chooses editor before preview',()=>{
  assert.deepEqual(suggest(strip,templates[0]),['6','9'])
  assert.deepEqual(suggest(strip,templates[2]),['9','7'])
  for (const template of templates) {
    assert.equal(suggest({...strip,mode:'zones'},template),null)
    assert.equal(suggest({...strip,mode:'bento'},template),null)
    assert.equal(suggest(undefined,template),null)
    assert.equal(suggest({...strip,columns:strip.columns.slice(0,2)},template),null)
    const pair = suggest(strip,template)
    assert.equal(new Set(pair).size,2)
    assert(!pair.includes('8'))
  }
})
test('timer rounds up, clamps negatives, survives blocked storage',()=>{
  assert.deepEqual([-35,0,0.001,59.9,300,1500].map(clockText),['0:00','0:00','0:01','1:00','5:00','25:00'])
  assert.equal(readLocal('timer','empty'),'empty')
  assert.equal(saveLocal('timer',100),false)
})
test('layout collisions, special characters and search tokens',()=>{
  assert.equal(layoutKey(' QA workspace '),layoutKey('QA-workspace'))
  assert.equal(layoutKey('../?*'), '')
  assert(matches('Code • Chrome',' CHRO  coDe '))
  assert(!matches('Code','code chrome'))
  const items=[{name:'A'},{name:'B'},{name:'C'}]
  assert.deepEqual(orderedLayouts(items,['B']).map(i=>i.name), ['B','A','C'])
  assert.equal(items[0].name,'A')
})
test('focus follows active tabs or safe fallback after a close',()=>{
  assert.equal(focusedId(strip),'8')
  assert.equal(focusedId({...strip,focused:2}),'7')
  assert.equal(focusedId({columns:[]}),undefined)
})
test('style presets cannot alter rules, licence or shortcuts',()=>{
  const saved={rules:['work'],hotkeys:{},license:'never-export',...profiles[0].patch}
  for (const profile of profiles) {
    assert.equal(activeProfile({...saved,...profile.patch}),profile.name)
    for (const key of ['rules','hotkeys','license']) {
      assert(!(key in profile.patch))
      assert(!(key in appearance(saved)))
    }
  }
})
