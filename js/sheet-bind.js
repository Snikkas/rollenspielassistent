// Yjs-Abbildung des kollaborativen Ausschnitts.
// Zeichenketten sind Y.Text, Zeilen mit stabiler Id ein Ordnung+Map-Paar.
// Der Server erzeugt die Anfangstypen. Clients ändern sie nur noch.

import { applyStringDiff, spanDiff } from './sheet-proj.js';

const ROW = '__row';
const ORDER = '__order';
const ROWS = '__rows';
const JSON_MARK = '\u0001';

function isIdList(arr) {
  return Array.isArray(arr) && arr.length > 0 && arr.every((x) => x && typeof x === 'object' && !Array.isArray(x) && typeof x.id === 'string' && x.id && !x.id.startsWith('__'));
}

function isYText(v) {
  return Boolean(v && typeof v.insert === 'function' && typeof v.toDelta === 'function' && typeof v.toString === 'function');
}

function isProse(value) {
  return typeof value === 'string' && !value.startsWith('data:image') && !value.startsWith('data:application') && value.length <= 80000;
}

export function diffText(ytext, next) {
  const prev = ytext.toString();
  const wanted = String(next ?? '');
  if (prev === wanted) return false;
  const d = spanDiff(prev, wanted);
  if (d.removed) ytext.delete(d.start, d.removed.length);
  if (d.inserted) ytext.insert(d.start, d.inserted);
  return true;
}

function writeJson(parent, key, value) {
  const marked = JSON_MARK + JSON.stringify(value);
  if (parent.get(key) !== marked) parent.set(key, marked);
}

function writeMap(Y, ymap, obj, mode) {
  const next = obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
  if (mode === 'replace') {
    for (const key of [...ymap.keys()]) {
      if (String(key).startsWith('__')) continue;
      if (!Object.prototype.hasOwnProperty.call(next, key)) ymap.delete(key);
    }
  }
  for (const [k, v] of Object.entries(next)) writeKey(Y, ymap, k, v, mode);
}

function writeRows(Y, box, items, mode) {
  const order = box.get(ORDER);
  const rows = box.get(ROWS);
  const ids = [];
  const seen = new Set();
  for (const item of items) {
    if (!item || !item.id) continue;
    const id = String(item.id);
    if (seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
    let row = rows.get(id);
    if (!row || typeof row.get !== 'function') {
      row = new Y.Map();
      rows.set(id, row);
    }
    writeMap(Y, row, item, mode);
    if (row.get('id') !== id) row.set('id', id);
  }
  if (mode === 'replace') {
    for (const id of [...rows.keys()]) {
      if (!seen.has(id)) rows.delete(id);
    }
    const cur = order.toArray().map(String);
    if (cur.join('\0') !== ids.join('\0')) {
      if (order.length) order.delete(0, order.length);
      if (ids.length) order.insert(0, ids);
    }
  } else {
    const have = new Set(order.toArray().map(String));
    const add = ids.filter((id) => !have.has(id));
    if (add.length) order.insert(order.length, add);
  }
}

function writeKey(Y, parent, key, value, mode) {
  const cur = parent.get(key);
  if (isProse(value)) {
    let text = isYText(cur) ? cur : null;
    if (!text) {
      text = new Y.Text();
      parent.set(key, text);
    }
    diffText(text, value);
    return;
  }
  if (Array.isArray(value) && (isIdList(value) || (cur && cur.get && cur.get(ROW) === 1))) {
    let box = cur && cur.get && cur.get(ROW) === 1 ? cur : null;
    if (!box) {
      box = new Y.Map();
      box.set(ROW, 1);
      box.set(ORDER, new Y.Array());
      box.set(ROWS, new Y.Map());
      parent.set(key, box);
    }
    writeRows(Y, box, value, mode);
    return;
  }
  if (Array.isArray(value)) {
    writeJson(parent, key, value);
    return;
  }
  if (value && typeof value === 'object') {
    let child = cur && cur.get && cur.get(ROW) !== 1 && typeof cur.set === 'function' ? cur : null;
    if (!child) {
      child = new Y.Map();
      parent.set(key, child);
    }
    writeMap(Y, child, value, mode);
    return;
  }
  const plain = value === undefined ? null : value;
  if (cur && (typeof cur.insert === 'function' || typeof cur.set === 'function')) parent.set(key, plain);
  else if (cur !== plain) parent.set(key, plain);
}

export function writeTree(Y, ymap, plain, mode = 'replace') {
  const doc = ymap.doc;
  const run = () => writeMap(Y, ymap, plain, mode);
  if (doc && typeof doc.transact === 'function') doc.transact(run, 'local');
  else run();
}

function readRows(box) {
  const order = (box.get(ORDER)?.toArray?.() || []).map(String);
  const rows = box.get(ROWS);
  const seen = new Set();
  const out = [];
  for (const id of order) {
    const row = rows?.get?.(id);
    if (!row) continue;
    seen.add(id);
    const obj = readMap(row);
    obj.id = id;
    out.push(obj);
  }
  const rest = [...(rows?.keys?.() || [])].filter((id) => !seen.has(id)).sort();
  for (const id of rest) {
    const obj = readMap(rows.get(id));
    obj.id = id;
    out.push(obj);
  }
  return out;
}

function readMap(ymap) {
  const out = {};
  ymap.forEach((v, k) => {
    if (String(k).startsWith('__')) return;
    out[k] = readValue(v);
  });
  return out;
}

function readValue(v) {
  if (v && typeof v.toString === 'function' && typeof v.insert === 'function' && !v.get) return v.toString();
  if (v && v.get && v.get(ROW) === 1) return readRows(v);
  if (v && typeof v.forEach === 'function' && typeof v.get === 'function' && !v.insert) return readMap(v);
  if (typeof v === 'string' && v.startsWith(JSON_MARK)) {
    try { return JSON.parse(v.slice(1)); } catch (e) { return []; }
  }
  return v;
}

export function readTree(ymap) {
  if (!ymap || typeof ymap.forEach !== 'function') return {};
  return readMap(ymap);
}

function sameJson(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a == null || b == null || typeof a !== 'object') return false;
  try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; }
}

function mergeRows(Y, box, baseArr, localArr) {
  const base = new Map((baseArr || []).filter((x) => x && x.id).map((x) => [String(x.id), x]));
  const local = new Map((localArr || []).filter((x) => x && x.id).map((x) => [String(x.id), x]));
  const rows = box.get(ROWS);
  const order = box.get(ORDER);
  for (const [id, item] of local) {
    if (sameJson(base.get(id), item)) continue;
    let row = rows.get(id);
    if (!row || typeof row.get !== 'function') {
      row = new Y.Map();
      rows.set(id, row);
      if (!order.toArray().map(String).includes(id)) order.insert(order.length, [id]);
    }
    mergeMap(Y, row, base.get(id) || {}, item);
    if (row.get('id') !== id) row.set('id', id);
  }
  for (const [id] of base) {
    if (!local.has(id)) rows.delete(id);
  }
}

function mergeMap(Y, ymap, base, local) {
  const keys = new Set([...Object.keys(base || {}), ...Object.keys(local || {})]);
  for (const k of keys) {
    const b = base ? base[k] : undefined;
    const l = local ? local[k] : undefined;
    if (sameJson(b, l)) continue;
    if (l === undefined) {
      ymap.delete(k);
      continue;
    }
    const cur = ymap.get(k);
    if (typeof l === 'string' && isProse(l)) {
      let text = cur && typeof cur.insert === 'function' ? cur : null;
      if (!text) {
        text = new Y.Text();
        ymap.set(k, text);
        if (typeof b === 'string') text.insert(0, b);
      }
      const remote = text.toString();
      const merged = applyStringDiff(typeof b === 'string' ? b : remote, l, remote);
      diffText(text, merged);
      continue;
    }
    if (Array.isArray(l) && (isIdList(l) || isIdList(b) || (cur && cur.get && cur.get(ROW) === 1))) {
      let box = cur && cur.get && cur.get(ROW) === 1 ? cur : null;
      if (!box) {
        box = new Y.Map();
        box.set(ROW, 1);
        box.set(ORDER, new Y.Array());
        box.set(ROWS, new Y.Map());
        ymap.set(k, box);
      }
      mergeRows(Y, box, Array.isArray(b) ? b : [], l);
      continue;
    }
    writeKey(Y, ymap, k, l, 'replace');
  }
}

// Übernimmt nur die Differenz base→local in den bereits gemergten Baum.
export function mergeLocal(Y, ymap, base, local) {
  const doc = ymap.doc;
  const run = () => mergeMap(Y, ymap, base || {}, local || {});
  if (doc && typeof doc.transact === 'function') doc.transact(run, 'local');
  else run();
}

export function findYText(ymap, path) {
  if (!ymap || !path) return null;
  const parts = String(path).split('.');
  let cur = ymap;
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (!cur || typeof cur.get !== 'function') return null;
    if (cur.get && cur.get(ROW) === 1) {
      cur = cur.get(ROWS)?.get?.(part);
      continue;
    }
    const next = cur.get(part);
    if (i === parts.length - 1) {
      return next && typeof next.insert === 'function' ? next : null;
    }
    if (next && next.get && next.get(ROW) === 1) {
      cur = next;
      continue;
    }
    cur = next;
  }
  return null;
}
