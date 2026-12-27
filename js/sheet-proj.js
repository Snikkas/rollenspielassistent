// Kollaborativer Ausschnitt eines Charakterbogens.
// Persönliches Chrome und die Kampf-Zähler (LP, Wunden) gehören nicht hinein.
// Statuseffekte gehören hinein: ihr An- und Ausschalten muss live ankommen.

export const ROOT_SKIP = new Set([
  'activeTab', 'quickTab', 'sheetLayout', 'bioBoxH', 'statusCollapsed', 'chrTrExpanded',
  'appearance', 'lastHzRoll', 'lastSubHzRoll', 'lastSubHzZone',
  '_liveRev', '_summary', '_trashed', '_trashedAt', '_trashedAtMs', '_trashedBy',
  'cloudPin', '_pinProtected', '_pinVerified', 'cloudAutoSync'
]);

export const BRANCH_SKIP = new Set(['wounds', 'activeFx', 'burned']);

const TABLE_AT = {
  secondary: new Set(['lpCurrent', 'mlpCurrent', 'apCurrent', 'mapCurrent']),
  customRes: new Set(['current'])
};

const UI_KEYS = new Set(['boxH']);

export function isTableLeaf(path, key) {
  if (UI_KEYS.has(key)) return true;
  if (path === 'secondary' && TABLE_AT.secondary.has(key)) return true;
  if (path === 'customRes' && TABLE_AT.customRes.has(key)) return true;
  if (key === 'current' && (path === 'extraSecList' || path.endsWith('.extraSecList'))) return true;
  return false;
}

function projectValue(value, path, parentKey) {
  if (Array.isArray(value)) {
    return value.map((item) => projectValue(item, path, parentKey));
  }
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (typeof v === 'function' || v === undefined) continue;
      if (path === '' && (ROOT_SKIP.has(k) || BRANCH_SKIP.has(k))) continue;
      if (UI_KEYS.has(k) || isTableLeaf(parentKey === 'extraSecList' ? 'extraSecList' : path, k)) continue;
      if (parentKey === 'extraSecList' && k === 'current') continue;
      out[k] = projectValue(v, path ? `${path}.${k}` : k, k);
    }
    return out;
  }
  if (typeof value === 'number' && !Number.isFinite(value)) return null;
  return value ?? null;
}

export function projectSheet(sheet) {
  if (!sheet || typeof sheet !== 'object') return {};
  return projectValue(sheet, '', '');
}

function clonePlain(value) {
  if (Array.isArray(value)) return value.map(clonePlain);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = clonePlain(v);
    return out;
  }
  return value;
}

function isIdList(arr) {
  return Array.isArray(arr) && arr.length > 0 && arr.every((x) => x && typeof x === 'object' && !Array.isArray(x) && typeof x.id === 'string' && x.id);
}

function mergeRow(path, oldItem, nextItem) {
  const next = clonePlain(nextItem);
  if (oldItem && typeof oldItem === 'object') {
    if (oldItem.boxH && next.boxH === undefined) next.boxH = oldItem.boxH;
    if (path === 'extraSecList' && oldItem.current !== undefined) next.current = oldItem.current;
  }
  return next;
}

function mergeArray(path, prev, incoming) {
  if (!isIdList(incoming) && !(Array.isArray(prev) && isIdList(prev) && incoming.length === 0)) {
    return clonePlain(incoming);
  }
  const oldById = new Map((Array.isArray(prev) ? prev : []).filter((x) => x && x.id).map((x) => [String(x.id), x]));
  return incoming.map((item) => mergeRow(path, oldById.get(String(item.id)), item));
}

function mergeInto(target, proj, path) {
  if (!proj || typeof proj !== 'object' || Array.isArray(proj)) return;
  const skip = (k) => (path === '' && (ROOT_SKIP.has(k) || BRANCH_SKIP.has(k))) || isTableLeaf(path, k);
  for (const k of Object.keys(target)) {
    if (skip(k)) continue;
    if (!Object.prototype.hasOwnProperty.call(proj, k)) delete target[k];
  }
  for (const [k, v] of Object.entries(proj)) {
    if (skip(k)) continue;
    const child = path ? `${path}.${k}` : k;
    if (Array.isArray(v)) {
      target[k] = mergeArray(child, target[k], v);
    } else if (v && typeof v === 'object') {
      if (!target[k] || typeof target[k] !== 'object' || Array.isArray(target[k])) target[k] = {};
      mergeInto(target[k], v, child);
    } else {
      target[k] = v;
    }
  }
}

export function applyProjection(sheet, proj) {
  if (!sheet || typeof sheet !== 'object' || !proj || typeof proj !== 'object' || Array.isArray(proj)) return sheet;
  if (sheet.profile && typeof sheet.profile === 'object' && (!proj.profile || typeof proj.profile !== 'object')) return sheet;
  if (sheet.attributes && typeof sheet.attributes === 'object' && (!proj.attributes || typeof proj.attributes !== 'object')) return sheet;
  if (sheet.secondary && typeof sheet.secondary === 'object' && (!proj.secondary || typeof proj.secondary !== 'object')) return sheet;
  const prevCharId = sheet.charId;
  mergeInto(sheet, proj, '');
  if (prevCharId && !sheet.charId) sheet.charId = prevCharId;
  return sheet;
}

export function getByPath(sheet, path) {
  if (!sheet || !path) return undefined;
  let cur = sheet;
  for (const part of String(path).split('.')) {
    if (cur == null) return undefined;
    if (Array.isArray(cur)) cur = cur.find((x) => x && String(x.id) === part);
    else cur = cur[part];
  }
  return cur;
}

export function spanDiff(prev, next) {
  const a = String(prev ?? '');
  const b = String(next ?? '');
  let start = 0;
  const min = Math.min(a.length, b.length);
  while (start < min && a[start] === b[start]) start += 1;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA -= 1;
    endB -= 1;
  }
  return { start, removed: a.slice(start, endA), inserted: b.slice(start, endB) };
}

// Wendet die Änderung base→local auf remote an. Gleicher Bereich: beide Einfügungen bleiben.
export function applyStringDiff(base, local, remote) {
  base = String(base ?? '');
  local = String(local ?? '');
  remote = String(remote ?? '');
  if (local === base) return remote;
  if (remote === base || local === remote) return local;
  const d = spanDiff(base, local);
  if (remote.slice(d.start, d.start + d.removed.length) === d.removed) {
    return remote.slice(0, d.start) + d.inserted + remote.slice(d.start + d.removed.length);
  }
  if (d.removed) {
    const at = remote.indexOf(d.removed);
    if (at >= 0) return remote.slice(0, at) + d.inserted + remote.slice(at + d.removed.length);
  } else if (remote.startsWith(base.slice(0, d.start))) {
    return remote.slice(0, d.start) + d.inserted + remote.slice(d.start);
  }
  if (d.inserted && remote.includes(d.inserted)) return remote;
  return remote.slice(0, d.start) + d.inserted + remote.slice(d.start);
}

export function structureSig(proj) {
  const walk = (v) => {
    if (Array.isArray(v)) {
      if (isIdList(v)) return v.map((x) => x.id);
      return v.length;
    }
    if (v && typeof v === 'object') {
      const out = {};
      for (const k of Object.keys(v).sort()) {
        if (typeof v[k] === 'string') continue;
        out[k] = walk(v[k]);
      }
      return out;
    }
    return typeof v;
  };
  try { return JSON.stringify(walk(proj)); } catch (e) { return ''; }
}
