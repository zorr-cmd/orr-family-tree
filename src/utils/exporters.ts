import { Person, Source, TreeDataset } from '../types';
import { formatLifespan } from './genealogy';

const MONTHS = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
];

function toGedcomDate(raw?: string, yearFallback?: number): string | undefined {
  if (!raw && !yearFallback) return undefined;
  if (!raw && yearFallback) return String(yearFallback);
  const s = (raw || '').trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const y = iso[1];
    const m = MONTHS[Number(iso[2]) - 1] || 'JAN';
    const d = Number(iso[3]);
    return `${d} ${m} ${y}`;
  }
  const isoMonth = s.match(/^(\d{4})-(\d{2})$/);
  if (isoMonth) {
    const y = isoMonth[1];
    const m = MONTHS[Number(isoMonth[2]) - 1] || 'JAN';
    return `${m} ${y}`;
  }
  if (/^c\.?\s*(\d{4})/i.test(s)) {
    const m = s.match(/(\d{4})/);
    return m ? `ABT ${m[1]}` : s;
  }
  return s.replace(/–/g, '-');
}

function cleanGedLine(text: string): string {
  return text.replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
}

export function generateGedcom(dataset: TreeDataset): string {
  const lines: string[] = [];
  const peopleById = new Map<string, Person>();
  const indiTag = new Map<string, string>();
  const sourTag = new Map<string, string>();

  dataset.people.forEach((p, idx) => {
    peopleById.set(p.id, p);
    indiTag.set(p.id, `@I${idx + 1}@`);
  });

  dataset.sources.forEach((src, idx) => {
    sourTag.set(src.id, `@S${idx + 1}@`);
  });

  // Build unique family records (husband/father + wife/mother + children)
  interface FamRecord {
    id: string;
    husb?: string;
    wife?: string;
    children: string[];
    marriageDate?: string;
    marriagePlace?: string;
  }

  const famMap = new Map<string, FamRecord>();
  const childToFam = new Map<string, string>();
  const spouseToFams = new Map<string, Set<string>>();

  const registerSpouseFam = (pid: string | undefined, famId: string) => {
    if (!pid) return;
    if (!spouseToFams.has(pid)) spouseToFams.set(pid, new Set());
    spouseToFams.get(pid)!.add(famId);
  };

  let famCounter = 1;
  const ensureFamily = (pA?: string, pB?: string): FamRecord => {
    let husb = pA;
    let wife = pB;
    if (pA && pB) {
      const a = peopleById.get(pA);
      const b = peopleById.get(pB);
      if (a?.gender === 'F' && b?.gender !== 'F') {
        husb = pB;
        wife = pA;
      }
    } else if (pA && peopleById.get(pA)?.gender === 'F') {
      husb = undefined;
      wife = pA;
    }
    const key = `${husb || '_'}::${wife || '_'}`;
    if (!famMap.has(key)) {
      const id = `@F${famCounter++}@`;
      famMap.set(key, { id, husb, wife, children: [] });
      registerSpouseFam(husb, id);
      registerSpouseFam(wife, id);
    }
    return famMap.get(key)!;
  };

  for (const p of dataset.people) {
    if (p.fatherId || p.motherId) {
      const fam = ensureFamily(p.fatherId, p.motherId);
      if (!fam.children.includes(p.id)) {
        fam.children.push(p.id);
      }
      childToFam.set(p.id, fam.id);
    }
    for (const spId of p.spouseIds || []) {
      if (peopleById.has(spId)) {
        ensureFamily(p.id, spId);
      }
    }
  }

  // Attach marriage events if present
  for (const ev of dataset.events) {
    if (ev.type === 'marriage' && ev.relatedPersonIds && ev.relatedPersonIds.length > 0) {
      const fam = ensureFamily(ev.personId, ev.relatedPersonIds[0]);
      if (!fam.marriageDate && ev.dateLabel) fam.marriageDate = ev.dateLabel;
      if (!fam.marriagePlace && ev.placeLabel) fam.marriagePlace = ev.placeLabel;
    }
  }

  // GEDCOM 5.5.1 Header
  lines.push('0 HEAD');
  lines.push('1 SOUR ORR_NGUYEN_ARCHIVE');
  lines.push('2 NAME Orr & Nguyen Family Archival Genealogy');
  lines.push('2 VERS 1.0');
  lines.push('1 GEDC');
  lines.push('2 VERS 5.5.1');
  lines.push('2 FORM LINEAGE-LINKED');
  lines.push('1 CHAR UTF-8');

  // Individuals
  for (const p of dataset.people) {
    const tag = indiTag.get(p.id)!;
    const given = [p.givenName, p.middleName].filter(Boolean).join(' ').trim();
    const sur = p.surname || '';
    lines.push(`0 ${tag} INDI`);
    lines.push(`1 NAME ${cleanGedLine(given)} /${cleanGedLine(sur)}/`);
    if (given) lines.push(`2 GIVN ${cleanGedLine(given)}`);
    if (sur) lines.push(`2 SURN ${cleanGedLine(sur)}`);
    if (p.gender === 'M' || p.gender === 'F') {
      lines.push(`1 SEX ${p.gender}`);
    }

    const bDate = toGedcomDate(p.birthDate, p.birthYear);
    if (bDate || p.birthPlaceLabel) {
      lines.push('1 BIRT');
      if (bDate) lines.push(`2 DATE ${cleanGedLine(bDate)}`);
      if (p.birthPlaceLabel) lines.push(`2 PLAC ${cleanGedLine(p.birthPlaceLabel)}`);
    }

    if (p.living === false) {
      const dDate = toGedcomDate(p.deathDate, p.deathYear);
      if (dDate || p.deathPlaceLabel) {
        lines.push('1 DEAT');
        if (dDate) lines.push(`2 DATE ${cleanGedLine(dDate)}`);
        if (p.deathPlaceLabel) lines.push(`2 PLAC ${cleanGedLine(p.deathPlaceLabel)}`);
      }
      if (p.burialPlace) {
        lines.push('1 BURI');
        lines.push(`2 PLAC ${cleanGedLine(p.burialPlace)}`);
      }
    }

    if (p.occupation) {
      lines.push(`1 OCCU ${cleanGedLine(p.occupation)}`);
    }

    const famc = childToFam.get(p.id);
    if (famc) {
      lines.push(`1 FAMC ${famc}`);
    }
    const famsSet = spouseToFams.get(p.id);
    if (famsSet) {
      for (const fams of famsSet) {
        lines.push(`1 FAMS ${fams}`);
      }
    }

    // GEDCOM 5.5.1 associations retain direct testimony without inventing parentage.
    for (const siblingId of p.siblingIds || []) {
      const sibling = indiTag.get(siblingId);
      if (sibling && siblingId !== p.id) {
        lines.push(`1 ASSO ${sibling}`);
        lines.push('2 RELA Sibling');
      }
    }
    for (const sid of p.sourceIds || []) {
      const st = sourTag.get(sid);
      if (st) lines.push(`1 SOUR ${st}`);
    }

    if (p.summary) {
      lines.push(`1 NOTE ${cleanGedLine(p.summary).slice(0, 240)}`);
    }
  }

  // Families
  for (const fam of famMap.values()) {
    lines.push(`0 ${fam.id} FAM`);
    if (fam.husb && indiTag.has(fam.husb)) {
      lines.push(`1 HUSB ${indiTag.get(fam.husb)}`);
    }
    if (fam.wife && indiTag.has(fam.wife)) {
      lines.push(`1 WIFE ${indiTag.get(fam.wife)}`);
    }
    for (const cid of fam.children) {
      if (indiTag.has(cid)) {
        lines.push(`1 CHIL ${indiTag.get(cid)}`);
      }
    }
    if (fam.marriageDate || fam.marriagePlace) {
      lines.push('1 MARR');
      if (fam.marriageDate) {
        lines.push(`2 DATE ${cleanGedLine(toGedcomDate(fam.marriageDate) || fam.marriageDate)}`);
      }
      if (fam.marriagePlace) {
        lines.push(`2 PLAC ${cleanGedLine(fam.marriagePlace)}`);
      }
    }
  }

  // Sources
  for (const src of dataset.sources) {
    const tag = sourTag.get(src.id)!;
    lines.push(`0 ${tag} SOUR`);
    lines.push(`1 TITL ${cleanGedLine(src.shortTitle)}`);
    lines.push(`1 PUBL ${cleanGedLine(src.repository)}`);
    lines.push(`1 TEXT ${cleanGedLine(src.fullCitation).slice(0, 240)}`);
    if (src.url) {
      lines.push(`1 NOTE ${cleanGedLine(src.url)}`);
    }
  }

  lines.push('0 TRLR');
  return lines.join('\n') + '\n';
}

export function generateChronicleMarkdown(dataset: TreeDataset): string {
  const out: string[] = [];
  const sourceIndex = new Map<string, { num: number; source: Source }>();
  dataset.sources.forEach((s, idx) => {
    sourceIndex.set(s.id, { num: idx + 1, source: s });
  });

  out.push('# The Orr & Nguyen Family Chronicle');
  out.push('');
  out.push(
    `> Family tree and historical chronicle (${dataset.people.length} individuals, ${dataset.artifacts.length} archival documents, ${dataset.places.length} places).`
  );
  out.push('');

  if (dataset.chapters.length > 0) {
    for (const ch of dataset.chapters) {
      out.push(`## Chapter ${ch.number}: ${ch.title} (${ch.eraLabel})`);
      if (ch.subtitle) {
        out.push(`*${ch.subtitle}*`);
      }
      out.push('');
      for (const para of ch.paragraphs) {
        const cleaned = para.text
          .replace(/\[\[person:[^|\]]+\|([^\]]+)\]\]/g, '**$1**')
          .replace(/\[\^([^\]]+)\]/g, (_, sid) => {
            const entry = sourceIndex.get(sid);
            return entry ? `[${entry.num}]` : '';
          });
        out.push(cleaned);
        out.push('');
        if (para.figure) {
          out.push(`> *Figure: ${para.figure.caption}*`);
          out.push('');
        }
      }
    }
  }

  out.push('---');
  out.push('');
  out.push('## Direct Ancestor & Family Register');
  out.push('');
  const sortedPeople = [...dataset.people].sort((a, b) => {
    const aMin = a.ahnenNumbers.length > 0 ? Math.min(...a.ahnenNumbers) : 999999;
    const bMin = b.ahnenNumbers.length > 0 ? Math.min(...b.ahnenNumbers) : 999999;
    return aMin - bMin || a.generation - b.generation;
  });

  for (const p of sortedPeople) {
    const span = formatLifespan(p);
    const ahnenLabel = p.ahnenNumbers.length > 0 ? ` [Ahnentafel #${p.ahnenNumbers.join(', #')}]` : '';
    out.push(`- **${p.displayName}** (${span || 'Dates unrecorded'})${ahnenLabel} - ${p.summary}`);
  }

  if (dataset.sources.length > 0) {
    out.push('');
    out.push('---');
    out.push('');
    out.push('## Sources and family accounts');
    out.push('');
    dataset.sources.forEach((s, idx) => {
      const link = s.url ? ` ([Source link](${s.url}))` : '';
      out.push(`${idx + 1}. **${s.shortTitle}** - ${s.fullCitation} (${s.repository})${link}`);
    });
  }

  return out.join('\n') + '\n';
}

export function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
