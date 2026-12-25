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

// actorMayWrite Sicherheitsprüfungen (Netlify-Blobs + yjs via Node-22-Hook gemockt)
const { register } = await import('node:module');
const { pathToFileURL } = await import('node:url');
const yjsUrl = pathToFileURL(new URL('../js/vendor/yjs.js', import.meta.url).pathname).href;
register('data:text/javascript,' + encodeURIComponent(`
  export async function resolve(s, ctx, next) {
    if (s === '@netlify/blobs') return { shortCircuit: true, url: 'data:text/javascript,export function getStore(){ return { async get(){return null}, async setJSON(){}, async delete(){}, async list(){return {blobs:[]}} }; }' };
    if (s === 'yjs') return { shortCircuit: true, url: ${JSON.stringify(yjsUrl)} };
    return next(s, ctx);
  }
`));
const { actorMayWrite } = await import('../netlify/lib/sheet-room.mjs');
const reg = {
  adminHash: 'adm_real',
  gmUsers: ['gm_tom'],
  campaigns: [{ id: 'camp1', gmUsers: ['gm_tom'], allowedUsers: ['alice', 'bob'] }],
  charCampaigns: { c_def: 'default', c_c1: 'camp1' },
  claims: { c_def: 'Alice', c_c1: 'Alice' },
  enemyMeta: { e_ownerless: { campaignIds: ['camp1'], isEnemy: true } }
};
assert.equal(actorMayWrite(reg, { sheetType: 'enemy' }, 'e_ownerless', { actorUser: 'bob' }), false, 'Besitzerloser NSC darf nicht von Spielern beschrieben werden');
assert.equal(actorMayWrite(reg, { owner: 'Alice', campaignId: 'default' }, 'c_def', { actorUser: 'gm_tom' }), false, 'Globaler GM darf fremden default-Bogen nicht beschreiben');
assert.equal(actorMayWrite(reg, { owner: 'Alice', campaignId: 'camp1' }, 'c_c1', { actorUser: 'gm_tom' }), true, 'Zugewiesener Kampagnen-GM darf Kampagnenbogen beschreiben');
assert.equal(actorMayWrite(reg, { owner: 'Alice', campaignId: 'default' }, 'c_def', { actorUser: 'bob', isAdmin: true, adminHash: 'fake' }), false, 'Spoofed isAdmin wird abgelehnt');
assert.equal(actorMayWrite(reg, { owner: 'Alice', campaignId: 'default' }, 'c_def', { adminHash: 'adm_real' }), true, 'Verifizierter Admin darf schreiben');

console.log('sheet-room ok');
