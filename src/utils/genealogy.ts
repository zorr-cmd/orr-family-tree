import {
  CustomUserState,
  EraFilter,
  LifeEvent,
  Person,
  ResearchLogEntry,
  TreeDataset,
} from '../types';

export const ROOT_PERSON_ID = 'zachary-alan-orr';
export const CUSTOM_STORAGE_KEY = 'orr_family_tree_custom_v1';

export function loadCustomState(): CustomUserState {
  try {
    const raw = localStorage.getItem(CUSTOM_STORAGE_KEY);
    if (!raw) {
      return { addedPeople: [], addedEvents: [], personOverrides: {} };
    }
    const parsed = JSON.parse(raw);
    return {
      addedPeople: Array.isArray(parsed.addedPeople) ? parsed.addedPeople : [],
      addedEvents: Array.isArray(parsed.addedEvents) ? parsed.addedEvents : [],
      personOverrides:
        parsed.personOverrides && typeof parsed.personOverrides === 'object'
          ? parsed.personOverrides
          : {},
    };
  } catch {
    return { addedPeople: [], addedEvents: [], personOverrides: {} };
  }
}

export function saveCustomState(state: CustomUserState): void {
  try {
    localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function getInitials(person: Pick<Person, 'givenName' | 'surname' | 'displayName'>): string {
  const g = cleanDisplayName(person.givenName || '');
  const s = cleanDisplayName(person.surname || '');
  if (g && s) {
    return `${g[0]}${s[0]}`.toUpperCase();
  }
  const cleanedDisplay = cleanDisplayName(person.displayName || '');
  const parts = cleanedDisplay.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return (parts[0]?.slice(0, 2) || 'OR').toUpperCase();
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatDisplayDate(rawDate?: string): string {
  if (!rawDate) return '';
  const trimmed = rawDate.trim().replace(/[–—]/g, '-');
  const isoDay = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoDay) {
    const [, y, mStr, dStr] = isoDay;
    const mIdx = Number(mStr) - 1;
    const day = Number(dStr);
    if (mIdx >= 0 && mIdx < 12 && day >= 1 && day <= 31) {
      return `${SHORT_MONTHS[mIdx]} ${day}, ${y}`;
    }
  }
  const isoMonth = trimmed.match(/^(\d{4})-(\d{2})$/);
  if (isoMonth) {
    const [, y, mStr] = isoMonth;
    const mIdx = Number(mStr) - 1;
    if (mIdx >= 0 && mIdx < 12) {
      return `${SHORT_MONTHS[mIdx]} ${y}`;
    }
  }
  return trimmed;
}

export function extractYear(dateStr?: string, fallbackYear?: number): number | undefined {
  if (typeof fallbackYear === 'number' && !Number.isNaN(fallbackYear)) {
    return fallbackYear;
  }
  if (!dateStr) return undefined;
  const match = dateStr.match(/\b(1[4-9]\d{2}|20[0-2]\d)\b/);
  return match ? Number(match[1]) : undefined;
}

function formatBound(
  dateStr: string | undefined,
  fallbackYr: number | undefined,
  compact: boolean
): string {
  const s = (dateStr || '').trim().toLowerCase();
  if (s.startsWith('bet')) {
    const yrs = s.match(/\b(1[4-9]\d{2}|20[0-2]\d)\b/g);
    if (yrs && yrs.length >= 2) {
      const y1 = Number(yrs[0]);
      const y2 = Number(yrs[1]);
      if (y1 === y2) return String(y1);
      if (compact) {
        return Math.floor(y1 / 100) === Math.floor(y2 / 100)
          ? `${y1}-${String(y2).slice(-2)}?`
          : `${y1}-${y2}?`;
      }
      return `bet. ${y1}-${y2}`;
    }
  }
  const yr = extractYear(dateStr, fallbackYr);
  if (yr === undefined) return '';
  let prefix = '';
  if (s.startsWith('bef')) {
    prefix = 'bef. ';
  } else if (s.startsWith('aft') || s.startsWith('after')) {
    prefix = 'aft. ';
  } else if (s.includes('c.') || s.startsWith('abt') || s.startsWith('about')) {
    prefix = 'c. ';
  }
  return `${prefix}${yr}`;
}

export function formatLifespan(person: Person, compact = false): string {
  if ((person.confidence === 'gap' || person.living === null) &&
      !person.birthYear && !person.deathYear && !person.birthDate && !person.deathDate) {
    return 'Dates unknown';
  }
  const bStr = formatBound(person.birthDate, person.birthYear, compact);
  const dStr = formatBound(person.deathDate, person.deathYear, compact);

  if (person.living) {
    return bStr ? `Born ${bStr}` : 'Living';
  }
  if (bStr && dStr) {
    return `${bStr} - ${dStr}`;
  }
  if (bStr) {
    return `Born ${bStr}`;
  }
  if (dStr) {
    return `Died ${dStr}`;
  }
  return '';
}

export function cleanDisplayName(rawName: string): string {
  return rawName
    .replace(/\s*\(Unknown\)\s*/gi, ' ')
    .replace(/\bUnknown$/i, '')
    .replace(/\s+\?$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function formatCompactName(person: Person, maxChars = 18): string {
  const full = cleanDisplayName(
    person.displayName || `${person.givenName} ${person.surname}`.trim()
  );
  if (full.length <= maxChars) return full;

  // Strip parenthetical alternate spellings & quoted nicknames before abbreviating
  const deAlt = full
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s*"[^"]*"\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (deAlt && deAlt.length <= maxChars) return deAlt;

  const g = cleanDisplayName(person.givenName || '')
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s*"[^"]*"\s*/g, ' ')
    .trim();
  const m = (person.middleName || '').replace(/"[^"]*"/g, '').trim();
  const s = cleanDisplayName(person.surname || person.marriedSurname || '')
    .replace(/\s*\([^)]*\)/g, '')
    .trim();
  if (!s) return (deAlt || g || full).slice(0, maxChars);
  if (g && m) {
    const midInit = `${g} ${m[0].replace(/\.$/, '')}. ${s}`;
    if (midInit.length <= maxChars) return midInit;
  }
  if (g && s) {
    const noMid = `${g} ${s}`;
    if (noMid.length <= maxChars) return noMid;
    const firstToken = g.split(/\s+/)[0];
    const firstPlusS = `${firstToken} ${s}`;
    if (firstPlusS.length <= maxChars) return firstPlusS;
    const init = `${g[0]}. ${s}`;
    if (init.length <= maxChars) return init;
  }
  const basis = deAlt || full;
  return basis.slice(0, Math.max(4, maxChars - 1)) + '…';
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function getRelationshipLabel(
  person: Person,
  peopleById: Map<string, Person>
): string {
  if (person.id === ROOT_PERSON_ID || person.ahnenNumbers?.includes(1)) {
    return 'You';
  }
  const primaryAhnen =
    person.ahnenNumbers && person.ahnenNumbers.length > 0
      ? Math.min(...person.ahnenNumbers)
      : undefined;

  if (primaryAhnen && primaryAhnen > 1) {
    const gen = Math.floor(Math.log2(primaryAhnen)) + 1;
    const isMale = primaryAhnen % 2 === 0;
    if (gen === 2) return isMale ? 'Father' : 'Mother';
    if (gen === 3) {
      const side = primaryAhnen < 6 ? 'Paternal' : 'Maternal';
      return `${side} ${isMale ? 'grandfather' : 'grandmother'}`;
    }
    if (gen === 4) {
      return isMale ? 'Great-grandfather' : 'Great-grandmother';
    }
    const degree = gen - 3;
    return `${ordinal(degree)} ${isMale ? 'great-grandfather' : 'great-grandmother'}`;
  }

  // Collateral relationship inference
  const root = peopleById.get(ROOT_PERSON_ID);
  if (root) {
    if (
      (person.fatherId && person.fatherId === root.fatherId) ||
      (person.motherId && person.motherId === root.motherId)
    ) {
      return person.gender === 'F' ? 'Sister' : person.gender === 'M' ? 'Brother' : 'Sibling';
    }
    const father = root.fatherId ? peopleById.get(root.fatherId) : undefined;
    const mother = root.motherId ? peopleById.get(root.motherId) : undefined;

    // A grandparent's place in the family can be known before their name is.
    if (person.confidence === 'gap') {
      if (mother?.fatherId === person.id) return 'Maternal grandfather';
      if (mother?.motherId === person.id) return 'Maternal grandmother';
      if (father?.fatherId === person.id) return 'Paternal grandfather';
      if (father?.motherId === person.id) return 'Paternal grandmother';
    }

    if (
      father &&
      ((person.fatherId && person.fatherId === father.fatherId) ||
        (person.motherId && person.motherId === father.motherId))
    ) {
      return person.gender === 'F' ? 'Paternal aunt' : 'Paternal uncle';
    }
    if (
      mother &&
      (mother.siblingIds?.includes(person.id) ||
        (person.fatherId && person.fatherId === mother.fatherId) ||
        (person.motherId && person.motherId === mother.motherId))
    ) {
      return person.gender === 'F' ? 'Maternal aunt' :
        person.gender === 'M' ? 'Maternal uncle' : 'Mother’s sibling';
    }
  }

  if (person.generation === 1) return 'Cousin / Peer generation';
  if (person.generation === 2) {
    return person.gender === 'F' ? 'Aunt' : person.gender === 'M' ? 'Uncle' : 'Relative';
  }
  return 'Collateral relative';
}

/**
 * Computes all directed paths from an ancestor down to Zachary Alan Orr.
 * Each path is ordered [ancestor, ..., child, Zachary].
 */
export function computeFamilyPathsToRoot(
  personId: string,
  peopleById: Map<string, Person>,
  rootId = ROOT_PERSON_ID
): Person[][] {
  if (personId === rootId) {
    const root = peopleById.get(rootId);
    return root ? [[root]] : [];
  }

  const results: Person[][] = [];
  const target = peopleById.get(personId);
  if (!target) return results;

  // Use Ahnentafel paths first if available, or DFS from root up to personId
  const root = peopleById.get(rootId);
  if (!root) return results;

  const dfs = (current: Person, stack: Person[], visited: Set<string>) => {
    if (current.id === personId) {
      results.push([...stack].reverse());
      return;
    }
    if (stack.length > 22) return;
    const parents = [current.fatherId, current.motherId]
      .filter((pid): pid is string => Boolean(pid))
      .map((pid) => peopleById.get(pid))
      .filter((p): p is Person => Boolean(p));

    for (const parent of parents) {
      if (!visited.has(parent.id)) {
        visited.add(parent.id);
        stack.push(parent);
        dfs(parent, stack, visited);
        stack.pop();
        visited.delete(parent.id);
      }
    }
  };

  dfs(root, [root], new Set([root.id]));
  return results;
}

export function computeQuadrantFromAhnen(ahnen: number): 0 | 1 | 2 | 3 {
  if (ahnen <= 1) return 0;
  if (ahnen === 2) return 0;
  if (ahnen === 3) return 2;
  let curr = ahnen;
  while (curr >= 8) {
    curr = Math.floor(curr / 2);
  }
  if (curr === 4) return 0;
  if (curr === 5) return 1;
  if (curr === 6) return 2;
  return 3;
}

function ancestorAtGeneration(ahnen: number, targetGen: number): number {
  let cur = ahnen;
  let gen = Math.floor(Math.log2(cur)) + 1;
  while (gen > targetGen && cur > 1) {
    cur = Math.floor(cur / 2);
    gen -= 1;
  }
  return cur;
}

export function getWedgeFillColor(quadrant: 0 | 1 | 2 | 3, generation: number, ahnen?: number): string {
  // Root parents & grandparents
  if (ahnen === 2) return '#DDD1BE';
  if (ahnen === 3) return '#C5D5E2';
  if (ahnen === 4) return '#E2D6C2';

  const depthFactor = Math.min(1, Math.max(0, (generation - 4) / 10));

  // Harmonic sub-branch archival mineral vellums within Quadrant 0 (Alan Orr Sr.)
  // so Orr/McIlhany, Webster/Maryland, Huffman, Duprey, Walker/Virginia, & Liston/Delaware read distinctly
  if (quadrant === 0 && ahnen && ahnen >= 8) {
    if (ahnen === 8) return 'rgb(225, 211, 185)';
    if (ahnen === 9) return 'rgb(214, 219, 199)';
    if (ahnen === 16) return 'rgb(227, 208, 183)';
    if (ahnen === 17) return 'rgb(225, 216, 186)';
    if (ahnen === 18) return 'rgb(216, 218, 194)';
    if (ahnen === 19) return 'rgb(205, 218, 209)';

    const g6 = ancestorAtGeneration(ahnen, 6);
    const subPalettes: Record<number, [number, number, number, number, number, number]> = {
      32: [224, 209, 178, 243, 236, 221], // Paternal Orr / McIlhany / Rippey: warm honey ochre
      33: [231, 203, 186, 245, 233, 225], // Colonial Maryland Webster / Brice / Bond: warm apricot clay
      34: [225, 216, 185, 243, 239, 224], // Huffman: antique wheat gold
      35: [225, 216, 185, 243, 239, 224], // Tuttle: antique wheat gold
      36: [216, 218, 193, 239, 240, 228], // Duprey: warm olive flax
      37: [216, 218, 193, 239, 240, 228], // McFee: warm olive flax
      38: [206, 219, 202, 234, 241, 232], // Appalachian Walker / McNeer / Adams: muted celadon moss
      39: [199, 217, 216, 232, 241, 240], // Colonial Delaware & Irish Quaker Liston: soft seafoam vellum
    };
    const sub = subPalettes[g6];
    if (sub) {
      const [r0, g0, b0, r1, g1, b1] = sub;
      const r = Math.round(r0 + (r1 - r0) * depthFactor);
      const g = Math.round(g0 + (g1 - g0) * depthFactor);
      const b = Math.round(b0 + (b1 - b0) * depthFactor);
      return `rgb(${r}, ${g}, ${b})`;
    }
  }

  const qFactor = Math.min(1, Math.max(0, (generation - 3) / 11));
  const palettes: Record<0 | 1 | 2 | 3, [number, number, number, number, number, number]> = {
    0: [226, 214, 195, 244, 239, 230], // Paternal fallback: warm archival sand
    1: [199, 221, 198, 233, 243, 232], // Paternal Alice: muted botanical sage
    2: [205, 219, 231, 235, 241, 246], // Maternal Grandfather: dusty slate blue
    3: [229, 206, 209, 244, 234, 236], // Maternal Grandmother: dusty rose
  };
  const [r0, g0, b0, r1, g1, b1] = palettes[quadrant] || palettes[0];
  const r = Math.round(r0 + (r1 - r0) * qFactor);
  const g = Math.round(g0 + (g1 - g0) * qFactor);
  const b = Math.round(b0 + (b1 - b0) * qFactor);
  return `rgb(${r}, ${g}, ${b})`;
}

const SLUG_TOKEN_MAP: Record<string, string> = {
  md: 'Maryland',
  pa: 'Pennsylvania',
  va: 'Virginia',
  wv: 'West Virginia',
  de: 'Delaware',
  oh: 'Ohio',
  in: 'Indiana',
  il: 'Illinois',
  ia: 'Iowa',
  ky: 'Kentucky',
  ca: 'California',
  socal: 'Southern California',
  revwar: 'Revolutionary War',
  orr: 'Orr',
  nguyen: 'Nguyen',
  duprey: 'Duprey',
  walker: 'Walker',
  liston: 'Liston',
  webster: 'Webster',
  brice: 'Brice',
  huffman: 'Huffman',
  tuttle: 'Tuttle',
  mcneer: 'McNeer',
  busby: 'Busby',
  vantreese: 'Van Treese',
};

function cleanEditorialLogText(raw: string): string {
  return raw
    .replace(/[–—]/g, ' - ')
    .replace(/\bsearch_web\b/gi, 'Public Repository Search')
    .replace(/,\s*appId=[A-Za-z0-9_-]+/g, '')
    .replace(/_djvu\.txt\b/gi, '')
    .replace(/\.json\b/gi, '')
    .replace(/[_-]wave\d+[a-z]?\b/gi, '')
    .replace(/\bWave\s+\d+[A-Za-z]?\b/g, 'Archival Pass')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function humanizeLogTopic(raw: string): string {
  const cleaned = cleanEditorialLogText(raw);
  if (!cleaned) return '';
  const looksLikeSlug =
    /^[a-z0-9]+([_-][a-z0-9]+)+$/i.test(cleaned) || cleaned.includes('_');
  if (!looksLikeSlug) return cleaned;
  const words = cleaned
    .split(/[_-]+/)
    .filter((w) => w && !/^wave\d+[a-z]?$/i.test(w) && w.toLowerCase() !== 'deep')
    .map((w) => SLUG_TOKEN_MAP[w.toLowerCase()] || w.charAt(0).toUpperCase() + w.slice(1));
  return words.length > 0 ? `${words.join(' ')} Archival Records` : '';
}

function normalizeResearchLogEntries(rawList?: ResearchLogEntry[]): ResearchLogEntry[] {
  if (!Array.isArray(rawList) || rawList.length === 0) return [];
  const out: ResearchLogEntry[] = [];
  const seen = new Set<string>();

  for (const item of rawList) {
    const anyItem = item as unknown as Record<string, unknown>;
    const pickStr = (k: string) =>
      typeof anyItem[k] === 'string' ? (anyItem[k] as string).trim() : '';

    const rawLane = pickStr('lane') || pickStr('branch') || pickStr('shard');
    const rawTopic =
      pickStr('topic') ||
      pickStr('target') ||
      pickStr('source') ||
      pickStr('repository') ||
      rawLane;
    const rawSummary =
      pickStr('summary') ||
      [
        pickStr('action') || pickStr('query'),
        pickStr('result') || pickStr('findings') || pickStr('note') || pickStr('notes'),
      ]
        .filter(Boolean)
        .join(' - ');

    const lane = humanizeLogTopic(rawLane) || 'Archival Research';
    const topic = humanizeLogTopic(rawTopic) || lane;
    const summary = cleanEditorialLogText(rawSummary);

    if (!summary || summary.length < 14) continue;
    if (/HTTP\s+200\s+(status|verification)|placeId\s+fix/i.test(`${topic} ${summary}`)) {
      continue;
    }

    const dedupKey = `${topic.toLowerCase()}|${summary.slice(0, 120).toLowerCase()}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const rawStatus = cleanEditorialLogText(pickStr('status')).toLowerCase();
    const status =
      rawStatus && !rawStatus.includes('archival pass') ? rawStatus : 'verified';

    out.push({
      lane,
      topic,
      summary,
      status,
      date: pickStr('date') || undefined,
    });
  }

  return out;
}

export function matchesEraFilter(year: number | undefined, era: EraFilter): boolean {
  if (era === 'all') return true;
  if (year === undefined) return false;
  switch (era) {
    case 'pre-1800':
      return year < 1800;
    case '1800-1899':
      return year >= 1800 && year <= 1899;
    case '1900-1949':
      return year >= 1900 && year <= 1949;
    case '1950-2026':
      return year >= 1950 && year <= 2030;
    default:
      return true;
  }
}

export function mergeDatasetWithCustomState(
  raw: TreeDataset,
  custom: CustomUserState
): TreeDataset {
  const peopleMap = new Map<string, Person>();
  for (const p of raw.people || []) {
    const override = custom.personOverrides[p.id];
    const merged: Person = {
      ...p,
      displayName: cleanDisplayName(p.displayName || `${p.givenName} ${p.surname}`),
      surname: cleanDisplayName(p.surname || ''),
      ahnenNumbers: Array.isArray(p.ahnenNumbers) ? [...p.ahnenNumbers] : [],
      spouseIds: Array.isArray(p.spouseIds) ? [...p.spouseIds] : [],
      childrenIds: Array.isArray(p.childrenIds) ? [...p.childrenIds] : [],
      sourceIds: Array.isArray(p.sourceIds) ? [...p.sourceIds] : [],
      artifactIds: Array.isArray(p.artifactIds) ? [...p.artifactIds] : [],
      ...(override || {}),
    };
    peopleMap.set(p.id, merged);
  }

  for (const added of custom.addedPeople) {
    const override = custom.personOverrides[added.id];
    const personCopy: Person = {
      ...added,
      isCustom: true,
      ...(override || {}),
    };
    peopleMap.set(personCopy.id, personCopy);
  }

  // Ensure bidirectional parent/child/spouse links & recompute Ahnentafel numbers from root
  for (const person of peopleMap.values()) {
    if (person.fatherId && peopleMap.has(person.fatherId)) {
      const father = peopleMap.get(person.fatherId)!;
      if (!father.childrenIds.includes(person.id)) {
        father.childrenIds.push(person.id);
      }
    }
    if (person.motherId && peopleMap.has(person.motherId)) {
      const mother = peopleMap.get(person.motherId)!;
      if (!mother.childrenIds.includes(person.id)) {
        mother.childrenIds.push(person.id);
      }
    }
    for (const spId of person.spouseIds) {
      const sp = peopleMap.get(spId);
      if (sp && !sp.spouseIds.includes(person.id)) {
        sp.spouseIds.push(person.id);
      }
    }
  }

  // Fill in Ahnentafel numbers for verified/probable/custom and linked hypothesized direct ancestors
  // (never jump across a 'gap' bridge onto unlinked outer rings)
  const root = peopleMap.get(ROOT_PERSON_ID);
  if (root) {
    const ahnenCollector = new Map<string, Set<number>>();
    const walk = (pid: string, ahnen: number, depth: number) => {
      if (depth > 20) return;
      const p = peopleMap.get(pid);
      if (!p) return;
      if (
        ahnen > 1 &&
        p.confidence === 'gap' &&
        !p.isCustom
      ) {
        return;
      }
      if (!ahnenCollector.has(pid)) ahnenCollector.set(pid, new Set());
      ahnenCollector.get(pid)!.add(ahnen);
      if (p.fatherId) walk(p.fatherId, ahnen * 2, depth + 1);
      if (p.motherId) walk(p.motherId, ahnen * 2 + 1, depth + 1);
    };
    walk(ROOT_PERSON_ID, 1, 1);

    for (const [pid, set] of ahnenCollector.entries()) {
      const p = peopleMap.get(pid)!;
      const merged = Array.from(new Set([...(p.ahnenNumbers || []), ...set])).sort(
        (a, b) => a - b
      );
      p.ahnenNumbers = merged;
      if (merged.length > 0) {
        const minA = merged[0];
        p.generation = Math.floor(Math.log2(minA)) + 1;
        p.quadrant = computeQuadrantFromAhnen(minA);
      }
    }
  }

  const events: LifeEvent[] = [
    ...(raw.events || []),
    ...custom.addedEvents.map((e) => ({ ...e, isCustom: true })),
  ]
    .map((e) => ({
      ...e,
      dateLabel: formatDisplayDate(e.dateLabel),
    }))
    .sort((a, b) => (a.sortDate || '').localeCompare(b.sortDate || ''));

  const people = Array.from(peopleMap.values());
  const activePeople = people.filter(
    (p) =>
      (p.confidence === 'verified' || p.confidence === 'probable' || p.isCustom) &&
      p.ahnenNumbers.length > 0
  );
  const unprovenDirectCount = people.filter(
    (p) => p.confidence === 'hypothesized' && !p.isCustom && p.ahnenNumbers.length > 0
  ).length;
  const maxGeneration = activePeople.reduce(
    (acc, p) => Math.max(acc, p.generation || 1),
    1
  );

  const places = (raw.places || []).map((pl) => {
    const anyPl = pl as unknown as Record<string, unknown>;
    const rawName = (pl.name || '').trim();
    const isSlugName =
      !rawName || rawName === pl.id || /^[a-z0-9]+(-[a-z0-9]+)+$/.test(rawName);
    if (!isSlugName) return pl;

    const altLabel =
      typeof anyPl.label === 'string' && anyPl.label.trim()
        ? anyPl.label.trim()
        : '';
    const cleanedName = altLabel
      ? altLabel.split(',')[0].trim()
      : pl.id
          .replace(/-[a-z]{2}$/i, '')
          .split('-')
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');
    const region = pl.region || (typeof anyPl.state === 'string' ? anyPl.state : '');
    const fullLabel =
      altLabel ||
      [cleanedName, region, pl.country].filter(Boolean).join(', ');
    return {
      ...pl,
      name: cleanedName,
      fullLabel,
    };
  });

  return {
    ...raw,
    meta: {
      ...(raw.meta || raw.stats || {}),
      totalPeople: people.length,
      directAncestors: activePeople.length + unprovenDirectCount,
      supportedDirectAncestors: activePeople.length,
      unprovenDirectAncestors: unprovenDirectCount,
      maxGeneration,
      verifiedPeople: people.filter((p) => p.confidence === 'verified').length,
      probablePeople: people.filter((p) => p.confidence === 'probable').length,
      totalArtifacts: (raw.artifacts || []).length,
      totalPlaces: places.length,
      totalEvents: events.length,
    },
    people,
    artifacts: [...(raw.artifacts || [])].sort((a, b) => (a.number || 0) - (b.number || 0)),
    events,
    places,
    stories: [...(raw.stories || [])].sort((a, b) => (a.year || 0) - (b.year || 0)),
    chapters: [...(raw.chapters || [])].sort((a, b) => (a.number || 0) - (b.number || 0)),
    sources: raw.sources || [],
    researchLog: normalizeResearchLogEntries(raw.researchLog),
  };
}

export const FALLBACK_SEED_DATASET: TreeDataset = {
  meta: {
    title: 'Orr & Nguyen Family Tree',
    rootPersonId: ROOT_PERSON_ID,
    version: 'seed-bootstrap',
  },
  people: [
    {
      id: 'zachary-alan-orr',
      givenName: 'Zachary',
      middleName: 'Alan',
      surname: 'Orr',
      displayName: 'Zachary Alan Orr',
      gender: 'M',
      generation: 1,
      ahnenNumbers: [1],
      branch: 'paternal-orr',
      quadrant: 0,
      living: true,
      confidence: 'verified',
      birthDate: '2001',
      birthYear: 2001,
      birthPlaceId: 'san-diego-ca',
      birthPlaceLabel: 'San Diego, California',
      fatherId: 'alan-r-orr',
      motherId: 'ngoc-nguyen',
      spouseIds: [],
      childrenIds: ['jennifer-nicole-orr'].filter(() => false),
      summary:
        'Born in San Diego, California; grew up in Rancho Bernardo. Studied Business Administration at USC before joining Bain & Company and Google BizOps in San Francisco.',
      bio: 'Zachary Alan Orr was born in 2001 in San Diego, California and grew up in Rancho Bernardo. At Rancho Bernardo High School (Class of 2019), he was a National Merit Finalist, Varsity Tennis Captain, member of the Chamber Bravura choir performing at Carnegie Hall, and founder of Vasta Recording Studios. He graduated from the University of Southern California in 2022, worked at Bain & Company in Los Angeles, and serves on Google Business Operations and Strategy in San Francisco.',
      sourceIds: [],
      artifactIds: [],
    },
    {
      id: 'alan-r-orr',
      givenName: 'Alan',
      middleName: 'R.',
      surname: 'Orr',
      displayName: 'Alan R. Orr',
      gender: 'M',
      generation: 2,
      ahnenNumbers: [2],
      branch: 'paternal-orr',
      quadrant: 0,
      living: true,
      confidence: 'verified',
      fatherId: 'alan-orr-sr',
      motherId: 'alice-orr',
      spouseIds: ['ngoc-nguyen'],
      childrenIds: ['zachary-alan-orr'],
      summary:
        'Grew up in Fallbrook, San Diego County, California; attended Fallbrook Union High School and raised his family in Rancho Bernardo.',
      bio: 'Alan R. Orr grew up in rural Fallbrook in northern San Diego County, attending Fallbrook Union High School, with later academic and community ties across Pensacola, Colorado Springs, Long Beach, and Rancho Bernardo, San Diego.',
      sourceIds: [],
      artifactIds: [],
    },
    {
      id: 'ngoc-nguyen',
      givenName: 'Ngoc',
      surname: 'Nguyen',
      marriedSurname: 'Orr',
      displayName: 'Ngoc Nguyen',
      gender: 'F',
      generation: 2,
      ahnenNumbers: [3],
      branch: 'maternal-nguyen',
      quadrant: 2,
      living: true,
      confidence: 'verified',
      spouseIds: ['alan-r-orr'],
      childrenIds: ['zachary-alan-orr'],
      birthYear: 1967,
      summary: 'Ngoc was the eldest of four children and attended San Marcos High School in Santa Barbara.',
      bio: 'Ngoc grew up with three younger siblings, Hao, Hiep and Han. She and Alan raised Zach and Jennifer in Rancho Bernardo, San Diego.',
      sourceIds: [],
      artifactIds: [],
    },
    {
      id: 'alan-orr-sr',
      givenName: 'Alan',
      surname: 'Orr',
      displayName: 'Alan Orr',
      gender: 'M',
      generation: 3,
      ahnenNumbers: [4],
      branch: 'paternal-orr',
      quadrant: 0,
      living: false,
      confidence: 'verified',
      birthYear: 1938,
      birthDate: 'c. 1938',
      birthPlaceId: 'danville-vermilion-il',
      birthPlaceLabel: 'Danville, Vermilion County, Illinois',
      deathDate: 'Feb 2026',
      deathYear: 2026,
      deathPlaceId: 'fallbrook-san-diego-ca',
      deathPlaceLabel: 'Fallbrook, San Diego County, California',
      fatherId: 'ridgeway-ralph-orr',
      motherId: 'margaret-pearl-duprey',
      spouseIds: ['alice-orr'],
      childrenIds: ['alan-r-orr'],
      summary:
        'Born in Danville, Vermilion County, Illinois to Ridgeway Ralph Orr and Margaret Pearl Duprey; longtime resident of Fallbrook, California.',
      bio: 'Alan Orr was born in Danville, Vermilion County, Illinois, one of seven children of Ridgeway Ralph Orr and Margaret Pearl Duprey. He settled with his wife Alice in rural Fallbrook, San Diego County, California, where he lived for decades until his passing in February 2026.',
      sourceIds: [],
      artifactIds: [],
    },
    {
      id: 'alice-orr',
      givenName: 'Alice',
      surname: 'Orr',
      displayName: 'Alice Orr',
      gender: 'F',
      generation: 3,
      ahnenNumbers: [5],
      branch: 'paternal-alice',
      quadrant: 1,
      living: true,
      confidence: 'verified',
      spouseIds: ['alan-orr-sr'],
      childrenIds: ['alan-r-orr'],
      summary: 'Paternal grandmother ("Grammy"); longtime resident of Fallbrook, San Diego County, California.',
      bio: 'Alice Orr lived for decades with her husband Alan Orr in the rural avocado-grove community of Fallbrook in northern San Diego County, California.',
      sourceIds: [],
      artifactIds: [],
    },
    {
      id: 'ridgeway-ralph-orr',
      givenName: 'Ridgeway',
      middleName: 'Ralph',
      surname: 'Orr',
      displayName: 'Ridgeway Ralph Orr',
      gender: 'M',
      generation: 4,
      ahnenNumbers: [8],
      branch: 'paternal-orr',
      quadrant: 0,
      living: false,
      confidence: 'verified',
      birthDate: 'c. 1904',
      birthYear: 1904,
      birthPlaceId: 'danville-vermilion-il',
      birthPlaceLabel: 'Danville, Vermilion County, Illinois',
      spouseIds: ['margaret-pearl-duprey'],
      childrenIds: ['alan-orr-sr'],
      summary: 'Father of seven children in Danville, Vermilion County, Illinois; married Margaret Pearl Duprey.',
      bio: 'Ridgeway Ralph Orr was born around 1904–1905 and raised a family of seven children in Danville, Vermilion County, Illinois with his wife Margaret Pearl Duprey.',
      sourceIds: [],
      artifactIds: [],
    },
    {
      id: 'margaret-pearl-duprey',
      givenName: 'Margaret',
      middleName: 'Pearl',
      surname: 'Duprey',
      marriedSurname: 'Orr',
      displayName: 'Margaret Pearl Duprey',
      gender: 'F',
      generation: 4,
      ahnenNumbers: [9],
      branch: 'paternal-orr',
      quadrant: 0,
      living: false,
      confidence: 'verified',
      birthDate: 'c. 1910',
      birthYear: 1910,
      birthPlaceId: 'danville-vermilion-il',
      birthPlaceLabel: 'Danville, Vermilion County, Illinois',
      fatherId: 'charles-henry-duprey',
      motherId: 'ida-mae-walker',
      spouseIds: ['ridgeway-ralph-orr'],
      childrenIds: ['alan-orr-sr'],
      summary: 'Born in Danville, Illinois to Charles Henry Duprey and Ida Mae Walker; married Ridgeway Ralph Orr.',
      bio: 'Margaret Pearl Duprey was born around 1910 in Danville, Vermilion County, Illinois, daughter of Ohio-born Charles Henry Duprey and Danville native Ida Mae Walker.',
      sourceIds: [],
      artifactIds: [],
    },
    {
      id: 'charles-henry-duprey',
      givenName: 'Charles',
      middleName: 'Henry',
      surname: 'Duprey',
      displayName: 'Charles Henry Duprey',
      gender: 'M',
      generation: 5,
      ahnenNumbers: [18],
      branch: 'paternal-orr',
      quadrant: 0,
      living: false,
      confidence: 'verified',
      birthDate: '1876-11-02',
      birthYear: 1876,
      birthPlaceId: 'coshocton-oh',
      birthPlaceLabel: 'Monroe Township, Coshocton County, Ohio',
      deathDate: '1919-11-24',
      deathYear: 1919,
      deathPlaceId: 'coshocton-oh',
      deathPlaceLabel: 'Coshocton, Ohio',
      spouseIds: ['ida-mae-walker'],
      childrenIds: ['margaret-pearl-duprey'],
      summary: 'Born November 2, 1876 in Monroe Township, Coshocton County, Ohio; married Ida Mae Walker in Vermilion County, Illinois.',
      bio: 'Charles Henry Duprey was born in Monroe Township, Coshocton County, Ohio on November 2, 1876, son of James F. Duprey and Carlinda Amy McFee, and married Ida Mae Walker around 1903 in Vermilion County, Illinois.',
      sourceIds: [],
      artifactIds: [],
    },
    {
      id: 'ida-mae-walker',
      givenName: 'Ida',
      middleName: 'Mae',
      surname: 'Walker',
      marriedSurname: 'Duprey',
      displayName: 'Ida Mae Walker',
      gender: 'F',
      generation: 5,
      ahnenNumbers: [19],
      branch: 'paternal-orr',
      quadrant: 0,
      living: false,
      confidence: 'verified',
      birthDate: '1873-05-24',
      birthYear: 1873,
      birthPlaceId: 'danville-vermilion-il',
      birthPlaceLabel: 'Danville, Vermilion County, Illinois',
      deathDate: '1943-06-04',
      deathYear: 1943,
      deathPlaceId: 'danville-vermilion-il',
      deathPlaceLabel: 'Danville, Vermilion County, Illinois',
      fatherId: 'william-henry-walker',
      motherId: 'hannah-liston',
      spouseIds: ['charles-henry-duprey'],
      childrenIds: ['margaret-pearl-duprey'],
      summary: 'Born May 24, 1873 in Danville, Illinois to William Henry Walker and Hannah Liston; buried at Oak Hill Cemetery.',
      bio: 'Ida Mae Walker spent her life in Danville, Vermilion County, Illinois, born May 24, 1873 and laid to rest at Oak Hill Cemetery after her passing on June 4, 1943.',
      sourceIds: [],
      artifactIds: [],
    },
    {
      id: 'william-henry-walker',
      givenName: 'William',
      middleName: 'Henry',
      surname: 'Walker',
      displayName: 'William Henry Walker',
      gender: 'M',
      generation: 6,
      ahnenNumbers: [38],
      branch: 'paternal-orr',
      quadrant: 0,
      living: false,
      confidence: 'verified',
      birthDate: '1826',
      birthYear: 1826,
      birthPlaceId: 'monroe-county-wv',
      birthPlaceLabel: 'Monroe County, Virginia (West Virginia)',
      deathDate: '1905',
      deathYear: 1905,
      deathPlaceId: 'danville-vermilion-il',
      deathPlaceLabel: 'Danville, Vermilion County, Illinois',
      spouseIds: ['hannah-liston'],
      childrenIds: ['ida-mae-walker'],
      summary: 'Born 1826 in Monroe County, Virginia (now West Virginia); married Hannah Liston in Vermilion County, Illinois on April 18, 1867.',
      bio: 'William Henry Walker migrated west from Monroe County, Virginia to Vermilion County, Illinois, where he married Ohio-born Hannah Liston on April 18, 1867.',
      sourceIds: [],
      artifactIds: [],
    },
    {
      id: 'hannah-liston',
      givenName: 'Hannah',
      surname: 'Liston',
      marriedSurname: 'Walker',
      displayName: 'Hannah Liston',
      gender: 'F',
      generation: 6,
      ahnenNumbers: [39],
      branch: 'paternal-orr',
      quadrant: 0,
      living: false,
      confidence: 'verified',
      birthDate: '1845',
      birthYear: 1845,
      birthPlaceId: 'perry-county-oh',
      birthPlaceLabel: 'Perry County, Ohio',
      deathDate: '1893-08-15',
      deathYear: 1893,
      deathPlaceId: 'danville-vermilion-il',
      deathPlaceLabel: 'Danville, Vermilion County, Illinois',
      spouseIds: ['william-henry-walker'],
      childrenIds: ['ida-mae-walker'],
      summary: 'Born 1845 in Perry County, Ohio; married William Henry Walker in 1867 and died August 15, 1893 in Danville, Illinois.',
      bio: 'Hannah Liston was born in Perry County, Ohio in 1845, moved west to Vermilion County, Illinois, married William Henry Walker on April 18, 1867, and died in Danville on August 15, 1893.',
      sourceIds: [],
      artifactIds: [],
    },
  ],
  artifacts: [],
  events: [],
  places: [
    {
      id: 'san-diego-ca',
      name: 'San Diego',
      region: 'San Diego County, California',
      country: 'United States',
      fullLabel: 'San Diego, California, USA',
      lat: 32.7157,
      lng: -117.1611,
    },
    {
      id: 'fallbrook-san-diego-ca',
      name: 'Fallbrook',
      region: 'San Diego County, California',
      country: 'United States',
      fullLabel: 'Fallbrook, San Diego County, California, USA',
      lat: 33.3764,
      lng: -117.2511,
    },
    {
      id: 'danville-vermilion-il',
      name: 'Danville',
      region: 'Vermilion County, Illinois',
      country: 'United States',
      fullLabel: 'Danville, Vermilion County, Illinois, USA',
      lat: 40.1245,
      lng: -87.63,
    },
    {
      id: 'coshocton-oh',
      name: 'Coshocton',
      region: 'Coshocton County, Ohio',
      country: 'United States',
      fullLabel: 'Coshocton County, Ohio, USA',
      lat: 40.272,
      lng: -81.8596,
    },
    {
      id: 'perry-county-oh',
      name: 'Perry County',
      region: 'Ohio',
      country: 'United States',
      fullLabel: 'Perry County, Ohio, USA',
      lat: 39.7406,
      lng: -82.236,
    },
    {
      id: 'monroe-county-wv',
      name: 'Monroe County',
      region: 'West Virginia (colonial Virginia)',
      country: 'United States',
      fullLabel: 'Monroe County, West Virginia, USA',
      lat: 37.5612,
      lng: -80.5476,
    },
    {
      id: 'vietnam',
      name: 'Vietnam',
      region: 'Southeast Asia',
      country: 'Vietnam',
      fullLabel: 'Vietnam',
      lat: 10.8231,
      lng: 106.6297,
    },
  ],
  stories: [],
  chapters: [],
  sources: [],
};
