const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../app.js'),'utf8');
const code = source.slice(source.indexOf('const BrushShelf ='),source.indexOf('function buildShapePicker'));
function open(rows) {
  const db = { transaction() {
    const tx = { objectStore: () => ({
      add(item) { rows.set(item.id,structuredClone(item)); return {result:item.id}; },
      getAll() { return {result:structuredClone([...rows.values()])}; }
    }) };
    queueMicrotask(() => tx.oncomplete());
    return tx;
  }};
  const indexedDB = {open() {
    const r = {result:db};
    queueMicrotask(() => r.onsuccess());
    return r;
  }};
  return new Function('indexedDB','BrushIO',code+';return BrushShelf;')(indexedDB,
    {canvasToMask:m=>m, maskRecordToCanvas:m=>m});
}
test('Shared tip and grain survive reload, deduplicate within type and restore from backup', async () => {
  const rows=new Map(), a=open(rows);
  await a.load();
  const mask={w:2,h:2,a:Uint8Array.of(0,20,120,255)};
  const tip=await a.save('tip',mask,'A');
  assert.equal(await a.save('tip',mask,'B'),tip);
  const tex=await a.save('tex',mask,'A');
  assert.notEqual(tip,tex);
  const b=open(rows); await b.load();
  assert.deepEqual(b.canvas(tip),mask);
  const c=open(new Map()); await c.importItems(b.exportItems());
  assert.deepEqual(c.canvas(tex),mask);
  await c.importItems([{id:'saved:999',kind:'tip',title:'bad',mask:{...mask,w:9000}}]);
  assert.equal(c.exportItems().length,2);
  await assert.rejects(c.save('tip',{w:1,h:1,a:Uint8Array.of(0)},'empty'));
});
