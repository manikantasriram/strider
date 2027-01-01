import { test } from 'node:test'
import assert from 'node:assert/strict'
import { activeLook, appName, clockText, comboFrom, focusedWindow, layoutKey, lookOf, looks, matches, orderedLayouts,
  parseSplit, readLocal, saveLocal, splitText, suggest, templates, zonesOf } from '../app/src/lib.ts'

test('shared splits accept every integer ratio in bounds and only that data', () => {
  for(let n=25; n<=75; n++) assert.equal(parseSplit(splitText(n)), n)
  for (const input of [null, '', 'null', '[]', 'false', splitText(24), splitText(76), splitText(50.1),
    splitText('50'), splitText(null), ' '.repeat(900)+splitText(40), '{"split":65}',
    '{"format":"strider-layout-1","split":60,"apps":["example"]}',
    '{"format":"strider-layout-1","split":50,"__proto__":1}']) {
    assert.throws(() => parseSplit(input))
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
  assert.equal(focusedWindow(strip)?.id,'8')
  assert.equal(focusedWindow({...strip,focused:2})?.id,'7')
  assert.equal(focusedWindow({columns:[]}),undefined)
})
test('style presets cannot alter rules or shortcuts',()=>{
  const saved={rules:['work'],hotkeys:{},...looks[0].patch}
  for (const profile of looks) {
    assert.equal(activeLook({...saved,...profile.patch}),profile.name)
    for (const key of ['rules','hotkeys']) {
      assert(!(key in profile.patch))
      assert(!(key in lookOf(saved)))
    }
  }
})
test('zone previews match the layouts in the core',()=>{
  for (const [id, count] of [['priority',3],['main-side',3],['columns-4',4],['rows-3',3],['grid-3x2',6],['nonsense',0]]) {
    const zones = zonesOf(id)
    assert.equal(zones.length, count, id)
    if (count) assert(Math.abs(zones.reduce((sum,[,,w,h]) => sum + w*h, 0) - 1) < 1e-9, id)
  }
  assert.deepEqual(zonesOf('grid-2x2')[3],[0.5,0.5,0.5,0.5])
})
test('recorded shortcuts use the names the core knows',()=>{
  const keys = ['Left','[','K','7','F5','Space','/']
  const press = (code, mods) => comboFrom({ code, ctrlKey:false, metaKey:false, altKey:false, shiftKey:false, ...mods }, keys)
  assert.equal(press('KeyK',{ctrlKey:true,altKey:true}),'Ctrl+Alt+K')
  assert.equal(press('ArrowLeft',{shiftKey:true,metaKey:true}),'Win+Shift+Left')
  assert.equal(press('BracketLeft',{altKey:true}),'Alt+[')
  assert.equal(press('Digit7',{ctrlKey:true}),'Ctrl+7')
  assert.equal(press('KeyK',{shiftKey:true}),null)
  assert.equal(press('KeyK',{}),null)
  assert.equal(press('ControlLeft',{ctrlKey:true}),null)
  assert.equal(press('KeyQ',{ctrlKey:true}),null)
})
test('apps get the name people use',()=>{
  assert.equal(appName('msedge.exe'),'Edge')
  assert.equal(appName('MyTool.EXE'),'MyTool')
  assert.equal(appName(''),'Window')
})
