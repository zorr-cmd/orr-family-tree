import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Calendar, FileText, MapPin, Search, User, X } from 'lucide-react';
import { TreeDataset } from '../types';
import { formatLifespan } from '../utils/genealogy';

export interface SearchSelection {
  kind: 'person' | 'artifact' | 'place' | 'chapter' | 'event';
  id: string;
}

interface SearchModalProps {
  dataset: TreeDataset;
  onClose: () => void;
  onSelectResult: (sel: SearchSelection) => void;
}

interface SearchHit {
  key: string;
  kind: SearchSelection['kind'];
  id: string;
  title: string;
  subtitle: string;
  categoryLabel: string;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  dataset,
  onClose,
  onSelectResult,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const searchIndex = useMemo(() => {
    const base: Array<{ hit: SearchHit; haystack: string }> = [];
    const events: Array<{ hit: SearchHit; haystack: string }> = [];

    for (const p of dataset.people) {
      if (p.confidence === 'gap') continue;
      const span = formatLifespan(p);
      base.push({
        hit: {
          key: `person-${p.id}`,
          kind: 'person',
          id: p.id,
          title: p.displayName,
          subtitle:
            [
              span,
              p.birthPlaceLabel,
              p.confidence === 'hypothesized' ? 'Unproven link' : '',
            ]
              .filter(Boolean)
              .join(' · ') || p.summary,
          categoryLabel: 'Person',
        },
        haystack: `${p.displayName} ${p.surname} ${p.marriedSurname || ''} ${
          p.birthPlaceLabel || ''
        } ${p.summary || ''} ${span}`.toLowerCase(),
      });
    }

    for (const a of dataset.artifacts) {
      base.push({
        hit: {
          key: `artifact-${a.id}`,
          kind: 'artifact',
          id: a.id,
          title: a.title,
          subtitle: `${a.dateLabel || (a.year != null ? String(a.year) : '')} · ${a.citation}`,
          categoryLabel: 'Artifact',
        },
        haystack: `${a.title} ${a.dateLabel || (a.year != null ? String(a.year) : '')} ${a.placeLabel || ''} ${
          a.citation
        }`.toLowerCase(),
      });
    }

    for (const pl of dataset.places) {
      base.push({
        hit: {
          key: `place-${pl.id}`,
          kind: 'place',
          id: pl.id,
          title: pl.name,
          subtitle: pl.fullLabel,
          categoryLabel: 'Place',
        },
        haystack: `${pl.name} ${pl.region} ${pl.country} ${pl.fullLabel}`.toLowerCase(),
      });
    }

    for (const ch of dataset.chapters) {
      base.push({
        hit: {
          key: `chapter-${ch.id}`,
          kind: 'chapter',
          id: ch.id,
          title: `Chapter ${ch.number}: ${ch.title}`,
          subtitle: ch.eraLabel,
          categoryLabel: 'Chronicle',
        },
        haystack: `${ch.title} ${ch.subtitle || ''} ${ch.eraLabel}`.toLowerCase(),
      });
    }

    for (const ev of dataset.events) {
      events.push({
        hit: {
          key: `event-${ev.id}`,
          kind: 'event',
          id: ev.personId,
          title: ev.title,
          subtitle: `${ev.dateLabel || (ev.year != null ? String(ev.year) : '')}${ev.placeLabel ? ` · ${ev.placeLabel}` : ''}`,
          categoryLabel: 'Event',
        },
        haystack: `${ev.title} ${ev.dateLabel || (ev.year != null ? String(ev.year) : '')} ${ev.placeLabel || ''} ${
          ev.description || ''
        }`.toLowerCase(),
      });
    }

    return { base, events };
  }, [dataset]);

  const hits: SearchHit[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: SearchHit[] = [];

    for (const entry of searchIndex.base) {
      if (!q || entry.haystack.includes(q)) {
        out.push(entry.hit);
        if (out.length >= 28) return out;
      }
    }

    if (q) {
      for (const entry of searchIndex.events) {
        if (entry.haystack.includes(q)) {
          out.push(entry.hit);
          if (out.length >= 28) return out;
        }
      }
    }

    return out;
  }, [searchIndex, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (hits.length ? (prev + 1) % hits.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        hits.length ? (prev - 1 + hits.length) % hits.length : 0
      );
    } else if (e.key === 'Enter' && hits[activeIndex]) {
      e.preventDefault();
      onSelectResult({
        kind: hits[activeIndex].kind,
        id: hits[activeIndex].id,
      });
    }
  };

  const renderIcon = (kind: SearchSelection['kind']) => {
    switch (kind) {
      case 'person':
        return <User size={15} color="#68645E" />;
      case 'artifact':
        return <FileText size={15} color="#7C5836" />;
      case 'place':
        return <MapPin size={15} color="#3A6B74" />;
      case 'chapter':
        return <BookOpen size={15} color="#68645E" />;
      default:
        return <Calendar size={15} color="#68645E" />;
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      onKeyDown={handleKeyDown}
      role="dialog"
      aria-modal="true"
      aria-label="Search archive"
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '14px 18px',
            borderBottom: '1px solid var(--border-hairline)',
          }}
        >
          <Search size={17} color="#68645E" />
          <input
            ref={inputRef}
            id="command-palette-input"
            type="text"
            placeholder="Search ancestors, archival documents, places, or chronicle chapters..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              background: 'transparent',
              fontSize: 15,
              color: 'var(--ink-primary)',
            }}
          />
          <button
            type="button"
            className="icon-ghost-btn"
            style={{ width: 28, height: 28 }}
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        <div style={{ maxHeight: '56vh', overflowY: 'auto', padding: 8 }}>
          {hits.length === 0 ? (
            <div
              style={{
                padding: '28px 16px',
                textAlign: 'center',
                fontSize: 13.5,
                color: 'var(--ink-muted)',
              }}
            >
              No matching records found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            hits.map((hit, idx) => {
              const isAct = idx === activeIndex;
              return (
                <button
                  key={hit.key}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => onSelectResult({ kind: hit.kind, id: hit.id })}
                  style={{
                    width: '100%',
                    border: 'none',
                    background: isAct ? 'var(--bg-stone)' : 'transparent',
                    borderRadius: 11,
                    padding: '10px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 11,
                      minWidth: 0,
                    }}
                  >
                    <div
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: 8,
                        background: '#FFFFFF',
                        border: '1px solid var(--border-hairline)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {renderIcon(hit.kind)}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 500,
                          color: 'var(--ink-primary)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {hit.title}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: 'var(--ink-muted)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {hit.subtitle}
                      </div>
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: 11.5,
                      color: 'var(--ink-faint)',
                      flexShrink: 0,
                    }}
                  >
                    {hit.categoryLabel}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div
          style={{
            padding: '8px 16px',
            borderTop: '1px solid var(--border-hairline)',
            background: 'var(--bg-stone-soft)',
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 11.5,
            color: 'var(--ink-muted)',
          }}
        >
          <span>Use &uarr;&darr; arrows to navigate, Enter to open</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
};
