const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = f => fs.readFileSync(require.resolve('../'+f),'utf8').replace(/\r\n/g,'\n');
const app = read('app.js'), tools = read('tools.js');
const block = (src,head) => { const i = src.indexOf(head); assert.ok(i >= 0,head); return src.slice(i,src.indexOf('\n}',i)+2); };

test('Shortcuts leave keys typed into a field alone',()=>{
  const typing = vm.runInNewContext(app.match(/const typingKey = .*;/)[0] + '\ntypingKey');
  const key = (tagName,more) => ({target:{tagName,...more}});
  assert.equal(typing(key('TEXTAREA')),true);
  assert.equal(typing(key('INPUT')),true);
  assert.equal(typing(key('DIV',{isContentEditable:true})),true);
  assert.equal(typing({...key('BODY'),isComposing:true}),true);
  assert.equal(typing(key('BODY')),false);
  assert.equal(typing(key('BUTTON')),false);
  for (const src of [app,tools]) assert.ok(src.includes("window.addEventListener('keydown', e => {\n  if (typingKey(e)) return;"));
});

function shelf(records) {
  const db = new Map(records.map(r => [r.id,{layers:['pixels '+r.id],...r}])), saved = {};
  const idb = async (mode,fn) => { let out; fn({get:id => { out = db.get(id) && structuredClone(db.get(id)); },put:r => db.set(r.id,structuredClone(r))}); return out; };
  return {db,saved,idb};
}
const start = (records,last) => {
  const s = shelf(records), opened = [];
  const ctx = vm.createContext({idb:s.idb,store:{save:(k,v) => { s.saved[k] = v; }},loadRecord:async r => { opened.push(r.id); return true; }});
  vm.runInContext(block(app,'async function inTrash(id)') + '\n' + block(app,'async function openLast(id)'),ctx);
  return vm.runInContext('openLast',ctx)(last).then(ok => ({ok,opened,...s}));
};
test('A deleted work is not reopened at start',async()=>{
  for (const records of [[{id:'d1',trashed:5}],[{id:'d1',dir:'f1'},{id:'f1',folder:true,trashed:5}],[{id:'d1',dir:'f2'},{id:'f2',folder:true,dir:'f1'},{id:'f1',folder:true,trashed:5}],[]]) {
    const r = await start(records,'d1');
    assert.equal(r.ok,false); assert.deepEqual(r.opened,[]); assert.equal(r.saved.lastDoc,null);
  }
});
test('The last work still reopens at start',async()=>{
  for (const records of [[{id:'d1'}],[{id:'d1',dir:'f1'},{id:'f1',folder:true}],[{id:'d1',dir:'gone'}]]) {
    const r = await start(records,'d1');
    assert.equal(r.ok,true); assert.deepEqual(r.opened,['d1']); assert.ok(!('lastDoc' in r.saved));
  }
});

const {PackFile,LocalFile} = require('../localfile.js');
async function restore(records,file) {
  const s = shelf(records), ctx = vm.createContext({idb:s.idb});
  vm.runInContext(block(app,'async function inTrash(id)'),ctx);
  Object.assign(globalThis,{idb:s.idb,inTrash:vm.runInContext('inTrash',ctx),stageRecord:async()=>[],galDir:()=>null,
    Gallery:{edit:async (ids,fn) => { for (const id of ids) { const r = s.db.get(id); fn(r); } }}});
  const f = PackFile.file(LocalFile.docRecords(file)), {list} = await PackFile.index(f);
  return {r:await LocalFile.putDoc(f,list[0],1),...s};
}
const work = {id:'d1',name:'A',updated:7,layers:['pixels d1']};
test('Restoring a backup brings a deleted work back',async()=>{
  const a = await restore([{...work,trashed:9}],work);
  assert.equal(a.r,LocalFile.BACK); assert.equal(a.db.size,1); assert.deepEqual(a.db.get('d1'),work);
  const b = await restore([{...work,dir:'f1'},{id:'f1',folder:true,trashed:9}],{...work,dir:'f1'});
  assert.equal(b.r,LocalFile.BACK); assert.deepEqual(b.db.get('d1'),work); assert.equal(b.db.get('f1').trashed,9);
});
test('Restoring a backup leaves a present work alone and never overwrites a newer one',async()=>{
  const a = await restore([work],work);
  assert.equal(a.r,null); assert.deepEqual(a.db.get('d1'),work);
  const newer = {...work,updated:8,layers:['newer'],trashed:9}, b = await restore([newer],work);
  assert.deepEqual(b.db.get('d1'),newer); assert.equal(b.db.size,2);
  assert.deepEqual(b.db.get(b.r).layers,work.layers); assert.equal(b.db.get(b.r).trashed,undefined);
});

test('The eyedropper uses the GPU value only when it agrees with the 2D one',()=>{
  const pick = (soft,gpu,ready=true) => vm.runInNewContext(block(app,'function sampleAt(') + '\nsampleAt(1,1)',{
    doc:{w:9,h:9,bg:'#ffffff',bgVisible:true},drawLayers() {},sampler:{},GPUView:{ready,pixel:() => gpu},
    samplerCtx:{fillRect() {},setTransform() {},getImageData:() => ({data:soft})}});
  assert.equal(pick([202,102,52,255],[200,100,50,255]),'#c86432');
  assert.equal(pick([202,102,52,255],[0,0,0,255]),'#ca6634');
  assert.equal(pick([202,102,52,255],null),'#ca6634');
  assert.equal(pick([202,102,52,255],[200,100,50,255],false),'#ca6634');
  const f = block(app,'function sampleAt('); assert.ok(f.indexOf('GPUView.pixel(') < f.indexOf('getImageData('),'the 2D read shifts the pixel, so the GPU copy comes first');
});

test('A selection mask is read once before strokes in it reach the layer',()=>{
  const order = [], mask = {getContext:() => ({getImageData:() => order.push('read')})}, src = {};
  const ctx = {mask,src,tmpBuf:{},strokeBuf:{},strokeSel:() => mask,strokeSource:() => src,liveMode:() => ({mode:0}),
    layer:{save() {},restore() {},drawImage:() => order.push('draw')}};
  vm.runInNewContext(app.match(/const settle = .*;/)[0] + '\n' + block(app,'function applyStrokeTo(').replace(/\r/g,'') + '\nfor (let i = 0; i < 2; i++) applyStrokeTo(layer,{opacity:1},{x:0,y:0,w:1,h:1});',ctx);
  assert.deepEqual(order,['read','draw','draw']);
});

const gpu = read('gpuview.js'), nested = (src,head) => { const i = src.indexOf(head); assert.ok(i >= 0,head); return src.slice(i,src.indexOf('\n  }\n',i)+4); };
test('GPU copies the last frame did not use are freed oldest first, and used ones stay',()=>{
  const MB = 1e6, e = f => ({t:'t'+f,w:1000,h:1000,f}), tex = new Map([1,2,3,4,5].map(f => ['c'+f,e(f)])), freed = [];
  const run = limit => vm.runInNewContext(gpu.match(/const texBytes = .*;/)[0] + '\n' + nested(gpu,'function trim(') + '\ntrim(limit)',{tex,frame:5,IDLE:48e6,limit,gl:{deleteTexture:t => freed.push(t)}});
  run(16*MB); assert.deepEqual(freed,[]);
  run(8*MB); assert.deepEqual(freed,['t1','t2']);
  run(0); assert.deepEqual([...tex.keys()],['c5']);
});
test('A closed storage connection is opened again once, and a full storage is not retried',async()=>{
  const make = errors => { let opened = 0; const ctx = vm.createContext({dbP:1,db:async () => ++opened});
    vm.runInContext(app.match(/const dbGone = .*;/)[0] + '\n' + block(app,'async function onDb('),ctx);
    return vm.runInContext('onDb',ctx)(async () => { if (errors.length) throw errors.shift(); return 'saved'; }).then(r => [r,opened],err => [err.name,opened]); };
  const err = (name,message='') => Object.assign(new Error(message),{name});
  assert.deepEqual(await make([err('InvalidStateError')]),['saved',2]);
  assert.deepEqual(await make([Object.assign(new Error('x'),{cause:err('UnknownError','Connection to Indexed Database server lost')})]),['saved',2]);
  assert.deepEqual(await make([err('QuotaExceededError')]),['QuotaExceededError',1]);
});
