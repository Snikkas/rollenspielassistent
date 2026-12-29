import assert from 'node:assert/strict';
import * as Y from '../js/vendor/yjs.js';
import { projectSheet, applyProjection, applyStringDiff } from '../js/sheet-proj.js';
import { writeTree, readTree, mergeLocal } from '../js/sheet-bind.js';

function sheet() {
  return {
    activeTab: 'skills',
    appearance: { dark: true },
    sheetLayout: { version: 2 },
    profile: { name: 'Kael', ancestry: 'Mensch', concept: '' },
    secondary: { lpCurrent: 8, mlpCurrent: 7, apCurrent: 3, mapCurrent: 3, lpMod: 0 },
    customRes: { name: 'Fokus', current: 2, max: 3 },
    extraSecList: [{ id: 'ex1', name: 'Mana', current: 4, max: 5 }],
    wounds: [{ id: 'w1', note: 'alt' }],
    statusEffects: { nass: { active: true } },
    skills: [{ id: 'sk1', name: 'Klettern', rank: 2 }],
    powers: [{ id: 'pw1', name: 'Feuer', desc: 'Heiß', boxH: { desc: 40 } }],
    bio: { aussehen: 'groß', geschichte: '' }
  };
}

const proj = projectSheet(sheet());
assert.equal(proj.activeTab, undefined);
assert.equal(proj.appearance, undefined);
assert.equal(proj.wounds, undefined);
assert.equal(proj.statusEffects.nass.active, true);
assert.equal(proj.secondary.lpCurrent, undefined);
assert.equal(proj.secondary.lpMod, 0);
assert.equal(proj.customRes.current, undefined);
assert.equal(proj.customRes.name, 'Fokus');
assert.equal(proj.extraSecList[0].current, undefined);
assert.equal(proj.profile.name, 'Kael');

const live = sheet();
applyProjection(live, { ...proj, profile: { ...proj.profile, name: 'Kael Voss' }, skills: [{ id: 'sk1', name: 'Klettern', rank: 3 }, { id: 'sk2', name: 'Schwimmen', rank: 1 }] });
assert.equal(live.secondary.lpCurrent, 8);
assert.equal(live.wounds[0].note, 'alt');
assert.equal(live.statusEffects.nass.active, true);
assert.equal(live.extraSecList[0].current, 4);
assert.equal(live.profile.name, 'Kael Voss');
assert.equal(live.skills[1].id, 'sk2');
assert.equal(live.powers[0].boxH.desc, 40);
assert.equal(live.activeTab, 'skills');

assert.equal(applyStringDiff('Hallo', 'Hallo!', 'Hallo Welt'), 'Hallo! Welt');
assert.equal(applyStringDiff('abc', 'axc', 'abyc'), 'axyc');
assert.equal(applyStringDiff('abc', 'abc', 'abyc'), 'abyc');

function sync(a, b) {
  const ua = Y.encodeStateAsUpdate(a);
  const ub = Y.encodeStateAsUpdate(b);
  Y.applyUpdate(a, ub);
  Y.applyUpdate(b, ua);
}

const a = new Y.Doc();
const b = new Y.Doc();
writeTree(Y, a.getMap('tree'), proj);
Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
const aLocal = structuredClone(proj);
const bLocal = structuredClone(proj);
aLocal.profile.name = 'Kael Voss';
bLocal.profile.ancestry = 'Elf';
mergeLocal(Y, a.getMap('tree'), proj, aLocal);
mergeLocal(Y, b.getMap('tree'), proj, bLocal);
sync(a, b);
const mergedA = readTree(a.getMap('tree'));
const mergedB = readTree(b.getMap('tree'));
assert.equal(mergedA.profile.name, 'Kael Voss');
assert.equal(mergedA.profile.ancestry, 'Elf');
assert.deepEqual(mergedA.profile, mergedB.profile);

const t1 = new Y.Doc();
const t2 = new Y.Doc();
writeTree(Y, t1.getMap('tree'), { bio: { geschichte: 'Schiff' } });
Y.applyUpdate(t2, Y.encodeStateAsUpdate(t1));
mergeLocal(Y, t1.getMap('tree'), { bio: { geschichte: 'Schiff' } }, { bio: { geschichte: 'Schiff kam' } });
mergeLocal(Y, t2.getMap('tree'), { bio: { geschichte: 'Schiff' } }, { bio: { geschichte: 'Schiff früh' } });
sync(t1, t2);
const textA = readTree(t1.getMap('tree')).bio.geschichte;
const textB = readTree(t2.getMap('tree')).bio.geschichte;
assert.equal(textA, textB);
assert.ok(textA.includes('kam') && textA.includes('früh'), textA);

const r1 = new Y.Doc();
const r2 = new Y.Doc();
writeTree(Y, r1.getMap('tree'), { skills: [{ id: 'sk1', name: 'Klettern', rank: 2 }] });
Y.applyUpdate(r2, Y.encodeStateAsUpdate(r1));
mergeLocal(Y, r1.getMap('tree'), { skills: [{ id: 'sk1', name: 'Klettern', rank: 2 }] }, { skills: [{ id: 'sk1', name: 'Klettern', rank: 2 }, { id: 'sk2', name: 'Schwimmen', rank: 1 }] });
mergeLocal(Y, r2.getMap('tree'), { skills: [{ id: 'sk1', name: 'Klettern', rank: 2 }] }, { skills: [{ id: 'sk1', name: 'Klettern', rank: 4 }] });
sync(r1, r2);
const skills = readTree(r1.getMap('tree')).skills;
assert.ok(skills.some((s) => s.id === 'sk1' && s.rank === 4));
assert.ok(skills.some((s) => s.id === 'sk2' && s.name === 'Schwimmen'));
assert.deepEqual(skills, readTree(r2.getMap('tree')).skills);

const kept = readTree(a.getMap('tree'));
assert.equal(kept.secondary.lpCurrent, undefined);
assert.equal(kept.secondary.lpMod, 0);

const stBase = { statusEffects: { gestaerkt: { active: true, stacks: 1 } }, profile: { name: 'Kael' } };
const stA = new Y.Doc();
const stB = new Y.Doc();
writeTree(Y, stA.getMap('tree'), stBase);
Y.applyUpdate(stB, Y.encodeStateAsUpdate(stA));
mergeLocal(Y, stA.getMap('tree'), stBase, { statusEffects: { gestaerkt: { active: false, stacks: 1 } }, profile: { name: 'Kael' } });
mergeLocal(Y, stB.getMap('tree'), stBase, { statusEffects: { gestaerkt: { active: true, stacks: 1 } }, profile: { name: 'Kael Voss' } });
sync(stA, stB);
assert.equal(readTree(stA.getMap('tree')).statusEffects.gestaerkt.active, false);
assert.equal(readTree(stB.getMap('tree')).statusEffects.gestaerkt.active, false);
assert.equal(readTree(stA.getMap('tree')).profile.name, 'Kael Voss');

// Serverseitige Regressions-Tests (Netlify-Blobs + yjs via Node-22-Hook gemockt, altes Live-Backend ohne Session-Auth)
const { register } = await import('node:module');
const { pathToFileURL } = await import('node:url');
const yjsUrl = pathToFileURL(new URL('../js/vendor/yjs.js', import.meta.url).pathname).href;
register('data:text/javascript,' + encodeURIComponent(`
  export async function resolve(s, ctx, next) {
    if (s === '@netlify/blobs') return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(\`
      export function getStore(name) {
        const key = typeof name === 'string' ? name : String(name?.name || '');
        globalThis.__ROOM_TEST_STORES__ = globalThis.__ROOM_TEST_STORES__ || new Map();
        if (!globalThis.__ROOM_TEST_STORES__.has(key)) globalThis.__ROOM_TEST_STORES__.set(key, new Map());
        const map = globalThis.__ROOM_TEST_STORES__.get(key);
        return {
          async get(k, opts) {
            const v = map.get(k);
            if (v === undefined) return null;
            return opts?.type === 'json' ? JSON.parse(JSON.stringify(v)) : v;
          },
          async setJSON(k, v) { map.set(k, JSON.parse(JSON.stringify(v))); },
          async set(k, v) { map.set(k, v); },
          async delete(k) { map.delete(k); },
          async list(opts) {
            const p = opts?.prefix || '';
            return { blobs: [...map.keys()].filter(x => x.startsWith(p)).map(x => ({ key: x })) };
          }
        };
      }
    \`) };
    if (s === 'yjs') return { shortCircuit: true, url: ${JSON.stringify(yjsUrl)} };
    return next(s, ctx);
  }
`));
const { handleSheetRoom } = await import('../netlify/lib/sheet-room.mjs');

globalThis.__ROOM_TEST_STORES__ = new Map();
const charsMap = new Map();
const charsStore = {
  async get(k, opts) {
    const v = charsMap.get(k);
    if (v === undefined) return null;
    return opts?.type === 'json' ? JSON.parse(JSON.stringify(v)) : v;
  },
  async setJSON(k, v) { charsMap.set(k, JSON.parse(JSON.stringify(v))); },
  async delete(k) { charsMap.delete(k); },
  async list(opts) {
    const p = opts?.prefix || '';
    return { blobs: [...charsMap.keys()].filter((x) => x.startsWith(p)).map((x) => ({ key: x })) };
  }
};

// 1. Race-Condition-Schutz: Pull auf noch nicht gespeicherten Charakter erzeugt KEINEN leeren Snapshot
const rPending = await handleSheetRoom(charsStore, { action: 'sheetRoomPull', charId: 'c_brand_new', actorUser: 'Alice' });
assert.equal(rPending.status, 200);
const dPending = await rPending.json();
assert.equal(dPending.ok, true);
assert.equal(dPending.pending, true, 'Noch nicht gespeicherter Bogen liefert pending: true');
assert.equal(dPending.snap, null, 'Noch nicht gespeicherter Bogen liefert keinen Snapshot');
assert.deepEqual(dPending.ops, [], 'Noch nicht gespeicherter Bogen liefert leere ops');
const roomMap = globalThis.__ROOM_TEST_STORES__.get('scherbensturm-sheet-room');
assert.equal(roomMap.has('snap:c_brand_new'), false, 'Es darf kein leerer snap:-Blob angelegt werden');

// 2. Sobald der Charakter gespeichert wurde, baut der nächste Pull den echten Snapshot sauber auf
charsMap.set('c_brand_new', {
  charId: 'c_brand_new',
  owner: 'Alice',
  campaignId: 'default',
  profile: { name: 'Neuer Held', ancestry: 'Mensch', concept: 'Krieger' },
  attributes: { ST: { vw: 20, pot: 0, mod: 0, tr: [false, false, false, false, false, false] } },
  secondary: { lpCurrent: 8, lpMod: 0 }
});
const rReadyAfterSave = await handleSheetRoom(charsStore, { action: 'sheetRoomPull', charId: 'c_brand_new', actorUser: 'Alice' });
assert.equal(rReadyAfterSave.status, 200);
const dReadyAfterSave = await rReadyAfterSave.json();
assert.equal(dReadyAfterSave.ok, true);
assert.ok(dReadyAfterSave.snap?.gen && dReadyAfterSave.snap?.stateB64, 'Nach Cloud-Save wird ein gültiger Snapshot geliefert');
const checkNewDoc = new Y.Doc();
Y.applyUpdate(checkNewDoc, new Uint8Array(Buffer.from(dReadyAfterSave.snap.stateB64, 'base64')));
assert.equal(readTree(checkNewDoc.getMap('tree')).profile?.name, 'Neuer Held');

// 3. Selbstheilung: Bereits vergifteter leerer Snapshot inkl. veraltetem Op wird automatisch aus charsStore neu aufgebaut
const poisonedDoc = new Y.Doc();
poisonedDoc.getMap('tree');
roomMap.set('snap:c_poisoned', {
  gen: 'gen_poisoned_empty',
  stateB64: Buffer.from(Y.encodeStateAsUpdate(poisonedDoc)).toString('base64'),
  coveredAt: 0,
  at: Date.now() - 5000
});
const oldOpDoc = new Y.Doc();
oldOpDoc.getMap('tree').set('stale', 'bad');
roomMap.set('op:c_poisoned:old1', {
  id: 'old1',
  at: Date.now() - 4000,
  updateB64: Buffer.from(Y.encodeStateAsUpdate(oldOpDoc)).toString('base64'),
  actor: 'Alice',
  tabId: 'tab1'
});
charsMap.set('c_poisoned', {
  charId: 'c_poisoned',
  owner: 'Alice',
  campaignId: 'default',
  profile: { name: 'Geheilter Held', ancestry: 'Elf', concept: 'Magier' },
  attributes: { ST: { vw: 20, pot: 0, mod: 0, tr: [false, false, false, false, false, false] } },
  secondary: { lpCurrent: 8, lpMod: 0 }
});
const rHealed = await handleSheetRoom(charsStore, { action: 'sheetRoomPull', charId: 'c_poisoned', actorUser: 'Alice' });
assert.equal(rHealed.status, 200);
const dHealed = await rHealed.json();
assert.equal(dHealed.ok, true);
assert.notEqual(dHealed.snap?.gen, 'gen_poisoned_empty', 'Vergifteter Snapshot erhält eine neue gen');
assert.equal(dHealed.ops.length, 0, 'Veraltete Ops eines vergifteten Snapshots werden bereinigt');
assert.equal(roomMap.has('op:c_poisoned:old1'), false, 'Veralteter op:-Blob wurde gelöscht');
const healedDoc = new Y.Doc();
Y.applyUpdate(healedDoc, new Uint8Array(Buffer.from(dHealed.snap.stateB64, 'base64')));
assert.equal(readTree(healedDoc.getMap('tree')).profile?.name, 'Geheilter Held');

// 4. Selbstheilung: Teilweise vergifteter Snapshot (nur profile, fehlende attributes/secondary) wird vollständig wiederhergestellt
const partialDoc = new Y.Doc();
writeTree(Y, partialDoc.getMap('tree'), { profile: { name: 'Nur Profil' } });
roomMap.set('snap:c_partial', {
  gen: 'gen_poisoned_partial',
  stateB64: Buffer.from(Y.encodeStateAsUpdate(partialDoc)).toString('base64'),
  coveredAt: 0,
  at: Date.now() - 5000
});
charsMap.set('c_partial', {
  charId: 'c_partial',
  owner: 'Alice',
  campaignId: 'default',
  profile: { name: 'Vollständiger Held', ancestry: 'Zwerg', concept: 'Schmied' },
  attributes: { ST: { vw: 25, pot: 0, mod: 0, tr: [false, false, false, false, false, false] } },
  secondary: { lpCurrent: 10, lpMod: 2 }
});
const rPartialHealed = await handleSheetRoom(charsStore, { action: 'sheetRoomPull', charId: 'c_partial', actorUser: 'Alice' });
assert.equal(rPartialHealed.status, 200);
const dPartialHealed = await rPartialHealed.json();
assert.equal(dPartialHealed.ok, true);
assert.notEqual(dPartialHealed.snap?.gen, 'gen_poisoned_partial', 'Teilweise vergifteter Snapshot erhält eine neue gen');
const partialHealedDoc = new Y.Doc();
Y.applyUpdate(partialHealedDoc, new Uint8Array(Buffer.from(dPartialHealed.snap.stateB64, 'base64')));
const partialTree = readTree(partialHealedDoc.getMap('tree'));
assert.equal(partialTree.profile?.name, 'Vollständiger Held');
assert.equal(partialTree.attributes?.ST?.vw, 25);
assert.equal(partialTree.secondary?.lpMod, 2);

// 5. Client-Schutzschild: applyProjection darf einen gültigen Bogen weder mit {} noch mit unvollständiger Projektion löschen
const protectedSheet = {
  charId: 'c_guard',
  ...sheet(),
  attributes: { ST: { vw: 20 } }
};
applyProjection(protectedSheet, {});
assert.equal(protectedSheet.charId, 'c_guard', 'charId bleibt bei leerer Projektion erhalten');
assert.equal(protectedSheet.profile?.name, 'Kael', 'profile bleibt bei leerer Projektion erhalten');
assert.equal(protectedSheet.attributes?.ST?.vw, 20, 'attributes bleiben bei leerer Projektion erhalten');
assert.equal(protectedSheet.secondary?.lpCurrent, 8, 'secondary bleibt bei leerer Projektion erhalten');
applyProjection(protectedSheet, { profile: { name: 'NurProfil' } });
assert.equal(protectedSheet.charId, 'c_guard', 'charId bleibt bei Teil-Projektion erhalten');
assert.equal(protectedSheet.profile?.name, 'Kael', 'profile wird bei Teil-Projektion nicht überschrieben');
assert.equal(protectedSheet.attributes?.ST?.vw, 20, 'attributes bleiben bei Teil-Projektion erhalten');
assert.equal(protectedSheet.secondary?.lpCurrent, 8, 'secondary bleibt bei Teil-Projektion erhalten');

console.log('sheet-room ok');
