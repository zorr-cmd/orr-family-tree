import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, X } from 'lucide-react';
import { Artifact, Chapter, ResearchLogEntry, Source, TreeDataset } from '../types';
import { renderInlineMarkdown } from '../utils/markdown';

interface SummaryViewProps {
  dataset: TreeDataset;
  scrollTargetId: { id: string; nonce: number } | null;
  onSelectPerson: (personId: string) => void;
  onOpenArtifact: (artifactId: string, cropBbox?: [number, number, number, number]) => void;
}

export const SummaryView: React.FC<SummaryViewProps> = ({
  dataset,
  scrollTargetId,
  onSelectPerson,
  onOpenArtifact,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [activeChapterId, setActiveChapterId] = useState<string>(
    dataset.chapters[0]?.id || 'methodology'
  );
  const [activeFootnote, setActiveFootnote] = useState<{
    source: Source;
    num: number;
    rect: { top: number; left: number };
  } | null>(null);
  const [showAllResearchLogs, setShowAllResearchLogs] = useState(false);

  const visibleResearchLogs = useMemo(() => {
    const all = (dataset.researchLog || []).filter(
      (e) => Boolean(e.summary && e.summary.trim().length > 0)
    );
    if (showAllResearchLogs || all.length <= 10) return all;

    // Select 1 representative milestone per research lane first, then top up to 10
    const picked: ResearchLogEntry[] = [];
    const pickedIdx = new Set<number>();
    const seenLanes = new Set<string>();
    all.forEach((entry, idx) => {
      const laneKey = (entry.lane || entry.topic || '').toLowerCase();
      if (picked.length < 10 && laneKey && !seenLanes.has(laneKey)) {
        seenLanes.add(laneKey);
        picked.push(entry);
        pickedIdx.add(idx);
      }
    });
    all.forEach((entry, idx) => {
      if (picked.length < 10 && !pickedIdx.has(idx)) {
        picked.push(entry);
        pickedIdx.add(idx);
      }
    });
    return picked;
  }, [dataset.researchLog, showAllResearchLogs]);

  const artifactsById = useMemo(() => {
    const m = new Map<string, Artifact>();
    for (const a of dataset.artifacts) m.set(a.id, a);
    return m;
  }, [dataset.artifacts]);

  const sourcesById = useMemo(() => {
    const m = new Map<string, Source>();
    for (const s of dataset.sources) m.set(s.id, s);
    return m;
  }, [dataset.sources]);

  // Build sequential 1..N citation numbers in order of first appearance across chapters
  const { footnoteNumberBySourceId, orderedBibliography } = useMemo(() => {
    const numMap = new Map<string, number>();
    const ordered: Array<{ num: number; source: Source }> = [];
    let counter = 1;

    const register = (sid: string) => {
      if (numMap.has(sid)) return;
      const src = sourcesById.get(sid);
      if (src) {
        numMap.set(sid, counter);
        ordered.push({ num: counter, source: src });
        counter += 1;
      }
    };

    const footnoteRegex = /\[\^([^\]]+)\]/g;
    for (const ch of dataset.chapters) {
      for (const p of ch.paragraphs) {
        let match: RegExpExecArray | null;
        while ((match = footnoteRegex.exec(p.text)) !== null) {
          register(match[1]);
        }
      }
    }
    for (const src of dataset.sources) {
      register(src.id);
    }

    return { footnoteNumberBySourceId: numMap, orderedBibliography: ordered };
  }, [dataset.chapters, dataset.sources, sourcesById]);

  // Track active chapter on scroll
  useEffect(() => {
    const root = scrollContainerRef.current;
    if (!root) return;

    const onScroll = () => {
      setActiveFootnote(null);
      const sections = root.querySelectorAll<HTMLElement>('[data-chapter-section]');
      let current = dataset.chapters[0]?.id || 'methodology';
      for (const sec of Array.from(sections)) {
        const rect = sec.getBoundingClientRect();
        if (rect.top <= window.innerHeight * 0.42) {
          current = sec.dataset.chapterSection || current;
        }
      }
      setActiveChapterId(current);
    };

    root.addEventListener('scroll', onScroll, { passive: true });
    return () => root.removeEventListener('scroll', onScroll);
  }, [dataset.chapters]);

  // Programmatic jump to chapter or methodology
  useEffect(() => {
    if (!scrollTargetId || !scrollContainerRef.current) return;
    const el = scrollContainerRef.current.querySelector<HTMLElement>(
      `[data-chapter-section="${scrollTargetId.id}"]`
    );
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveChapterId(scrollTargetId.id);
    }
  }, [scrollTargetId]);

  const jumpToSection = (sectionId: string) => {
    if (!scrollContainerRef.current) return;
    const el = scrollContainerRef.current.querySelector<HTMLElement>(
      `[data-chapter-section="${sectionId}"]`
    );
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveChapterId(sectionId);
    }
  };

  // Parse inline [[person:id|Name]], [^sourceId], and *italics*
  const renderRichParagraph = (rawText: string) => {
    const cleaned = rawText.replace(/—/g, ' - ');
    const normalizedText = cleaned.replace(
      /(\]\]|\[\^[^\]]+\])\s+([,.;:!?])/g,
      '$1$2'
    );
    const tokenRegex =
      /(\[\[person:([^|\]]+)\|([^\]]+)\]\]|\[\^([^\]]+)\]|\*\*([^*]+)\*\*|\*([^*]+)\*)/g;
    const nodes: React.ReactNode[] = [];
    let lastIdx = 0;
    let match: RegExpExecArray | null;
    let keySeq = 0;

    while ((match = tokenRegex.exec(normalizedText)) !== null) {
      if (match.index > lastIdx) {
        nodes.push(normalizedText.slice(lastIdx, match.index));
      }
      if (match[2] && match[3]) {
        const pid = match[2].trim();
        const label = match[3].trim();
        nodes.push(
          <a
            key={`p-${keySeq++}`}
            href={`#person-${pid}`}
            className="inline-person-link"
            onClick={(e) => {
              e.preventDefault();
              onSelectPerson(pid);
            }}
          >
            {label}
          </a>
        );
      } else if (match[4]) {
        const sid = match[4].trim();
        const src = sourcesById.get(sid);
        const num = footnoteNumberBySourceId.get(sid);
        if (src && num) {
          nodes.push(
            <button
              key={`fn-${keySeq++}`}
              type="button"
              className="inline-footnote-sup"
              title={src.shortTitle}
              onClick={(e) => {
                const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                setActiveFootnote((prev) =>
                  prev && prev.num === num
                    ? null
                    : {
                        source: src,
                        num,
                        rect: {
                          top: Math.min(window.innerHeight - 210, r.bottom + 10),
                          left: Math.min(
                            window.innerWidth - 360,
                            Math.max(20, r.left - 140)
                          ),
                        },
                      }
                );
              }}
            >
              {num}
            </button>
          );
        }
      } else if (match[5]) {
        nodes.push(
          <strong key={`st-${keySeq++}`}>{renderRichParagraph(match[5])}</strong>
        );
      } else if (match[6]) {
        nodes.push(
          <em key={`em-${keySeq++}`}>{renderRichParagraph(match[6])}</em>
        );
      }
      lastIdx = tokenRegex.lastIndex;
    }

    if (lastIdx < normalizedText.length) {
      nodes.push(normalizedText.slice(lastIdx));
    }

    return nodes;
  };

  const railItems = [
    ...dataset.chapters.map((c: Chapter) => ({
      id: c.id,
      label: `Chapter ${c.number} · ${c.title}`,
    })),
    { id: 'methodology', label: 'Documentary Horizons & Methodology' },
    { id: 'references', label: 'Archival Citations' },
  ];

  return (
    <div ref={scrollContainerRef} className="summary-scroll-sheet">
      <div className="summary-edge-fade-top" />
      <div className="summary-edge-fade-bottom" />
      {/* Minimalist Left-Edge Chapter Progress Ticks */}
      <nav className="chapter-progress-rail" aria-label="Chronicle chapters">
        {railItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`chapter-tick-btn ${
              activeChapterId === item.id ? 'active' : ''
            }`}
            title={item.label}
            aria-label={item.label}
            onClick={() => jumpToSection(item.id)}
          >
            <span className="chapter-tick-bar" />
          </button>
        ))}
      </nav>

      {/* Main Centered Editorial Book Sheet */}
      <article className="summary-book-column">
        <header style={{ textAlign: 'center', marginBottom: 16 }}>
          <h1 className="book-main-title">The Orr &amp; Nguyen Family</h1>
          <p
            style={{
              fontFamily: 'var(--font-serif)',
              fontStyle: 'italic',
              fontSize: 18,
              color: 'var(--ink-muted)',
              margin: '8px 0 0',
            }}
          >
            An Archival Chronicle of Zachary Alan Orr&rsquo;s Lineage
          </p>
        </header>

        <hr className="book-short-rule" />

        {/* Illustrated Narrative Chapters */}
        {dataset.chapters.map((chapter) => (
          <section
            key={chapter.id}
            data-chapter-section={chapter.id}
            style={{ scrollMarginTop: 84 }}
          >
            <div className="chapter-rubric">
              Orr &amp; Nguyen · Chapter {chapter.number} ·{' '}
              {(chapter.eraLabel || '').replace(/–/g, '-')}
            </div>
            <h2 className="chapter-heading">
              {chapter.title.replace(/—/g, ' - ')}
            </h2>

            {chapter.paragraphs.map((para, pIdx) => {
              const figArt = para.figure
                ? artifactsById.get(para.figure.artifactId)
                : undefined;

              return (
                <React.Fragment key={pIdx}>
                  <p className="book-paragraph">{renderRichParagraph(para.text)}</p>

                  {para.figure && figArt && (
                    <figure
                      style={{
                        margin: '34px 0 38px',
                        textAlign: 'center',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onOpenArtifact(figArt.id, para.figure?.cropBbox)
                        }
                        style={{
                          border: '1px solid #E5E0D6',
                          background: '#FAF9F5',
                          padding: 8,
                          borderRadius: 4,
                          boxShadow: '0 6px 24px rgba(31, 30, 28, 0.07)',
                          cursor: 'pointer',
                          maxWidth: '100%',
                          overflow: 'hidden',
                          display: 'inline-block',
                        }}
                      >
                        {para.figure.cropBbox ? (() => {
                          const [rawX, rawY, rawW, rawH] = para.figure.cropBbox;
                          const effW = Math.min(1, Math.max(0.22, rawW));
                          const effH = Math.min(1, Math.max(0.18, rawH));
                          const effX = Math.max(
                            0,
                            Math.min(1 - effW, rawX - (effW - rawW) / 2)
                          );
                          const effY = Math.max(
                            0,
                            Math.min(1 - effH, rawY - (effH - rawH) / 2)
                          );
                          const natW = figArt.width || 1200;
                          const natH = figArt.height || 1600;
                          const cropAspectW = Math.max(10, effW * natW);
                          const cropAspectH = Math.max(10, effH * natH);

                          return (
                            <div
                              className="summary-figure-crop-frame"
                              style={{
                                width: 'min(524px, 82vw)',
                                aspectRatio: `${cropAspectW.toFixed(1)} / ${cropAspectH.toFixed(1)}`,
                                maxHeight: 330,
                                overflow: 'hidden',
                                position: 'relative',
                                background: '#F4F1EA',
                              }}
                            >
                              <img
                                src={figArt.imageUrl}
                                alt={para.figure.caption}
                                decoding="async"
                                style={{
                                  display: 'block',
                                  width: `${(100 / effW).toFixed(3)}%`,
                                  height: 'auto',
                                  maxWidth: 'none',
                                  transform: `translate(${(-effX * 100).toFixed(
                                    3
                                  )}%, ${(-effY * 100).toFixed(3)}%)`,
                                }}
                              />
                            </div>
                          );
                        })() : (
                          <img
                            src={figArt.imageUrl}
                            alt={para.figure.caption}
                            decoding="async"
                            style={{
                              maxWidth: '100%',
                              maxHeight: 340,
                              display: 'block',
                              margin: '0 auto',
                            }}
                          />
                        )}
                      </button>
                      <figcaption
                        style={{
                          fontFamily: 'var(--font-serif)',
                          fontStyle: 'italic',
                          fontSize: 15.5,
                          color: 'var(--accent-teal)',
                          marginTop: 12,
                          lineHeight: 1.45,
                        }}
                      >
                        {para.figure.caption.replace(/—/g, ' - ')}
                      </figcaption>
                    </figure>
                  )}
                </React.Fragment>
              );
            })}

            <hr className="book-short-rule" />
          </section>
        ))}

        {/* Documentary Horizons & Research Methodology */}
        <section
          data-chapter-section="methodology"
          style={{ scrollMarginTop: 84 }}
        >
          <div className="chapter-rubric">
            Evidentiary Standards &amp; Research Log
          </div>
          <h2 className="chapter-heading">
            Documentary Horizons &amp; Methodology
          </h2>
          <p className="book-paragraph">
            Every lineage bond rendered in the primary fan chart rests on
            contemporary civil, parish, census, mortuary, patent, or obituary
            evidence. Conjectural surname matches and unsourced trees are
            excluded, and living relatives appear without residential street
            addresses, telephone numbers, or private identifiers.
          </p>

          {visibleResearchLogs.length > 0 && (
            <div
              style={{
                display: 'grid',
                gap: 12,
                margin: '24px 0 32px',
              }}
            >
              {visibleResearchLogs.map((entry, idx) => (
                <div
                  key={`${entry.topic || 'log'}-${idx}`}
                  style={{
                    padding: '14px 16px',
                    background: '#FAF9F5',
                    border: '1px solid var(--border-hairline)',
                    borderRadius: 12,
                  }}
                >
                  {entry.lane && entry.lane !== entry.topic && (
                    <div
                      style={{
                        fontSize: 11,
                        letterSpacing: '0.04em',
                        textTransform: 'uppercase',
                        color: 'var(--ink-muted)',
                        marginBottom: 3,
                      }}
                    >
                      {entry.lane}
                    </div>
                  )}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      gap: 10,
                      marginBottom: 5,
                    }}
                  >
                    <strong style={{ fontSize: 14, color: 'var(--ink-primary)' }}>
                      {entry.topic || entry.lane || 'Archival Repository Check'}
                    </strong>
                    <span
                      className="tabular-nums"
                      style={{
                        fontSize: 12,
                        color: 'var(--accent-teal)',
                        flexShrink: 0,
                      }}
                    >
                      {entry.status || 'verified'}
                    </span>
                  </div>
                  {entry.summary && (
                    <p
                      style={{
                        margin: 0,
                        fontSize: 13.5,
                        lineHeight: 1.55,
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      {renderInlineMarkdown(entry.summary)}
                    </p>
                  )}
                </div>
              ))}

              {(dataset.researchLog?.length || 0) > 10 && (
                <button
                  id="toggle-all-research-logs-btn"
                  type="button"
                  onClick={() => setShowAllResearchLogs((v) => !v)}
                  style={{
                    justifySelf: 'start',
                    marginTop: 4,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '8px 14px',
                    borderRadius: 999,
                    border: '1px solid var(--border-hairline)',
                    background: '#FAF9F5',
                    color: 'var(--ink-primary)',
                    fontSize: 13,
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  <span>
                    {showAllResearchLogs
                      ? 'Show concise milestone selection'
                      : `Show all ${dataset.researchLog?.length} archival repository checks`}
                  </span>
                  {showAllResearchLogs ? (
                    <ChevronUp size={14} color="#68645E" />
                  ) : (
                    <ChevronDown size={14} color="#68645E" />
                  )}
                </button>
              )}
            </div>
          )}

          <hr className="book-short-rule" />
        </section>

        {/* Numbered Primary Bibliography */}
        <section
          data-chapter-section="references"
          style={{ scrollMarginTop: 84 }}
        >
          <div className="chapter-rubric">Primary Repository Register</div>
          <h2 className="chapter-heading">Sources &amp; Archival Citations</h2>

          <ol
            style={{
              paddingLeft: 22,
              margin: 0,
              display: 'grid',
              gap: 14,
              fontSize: 14,
              lineHeight: 1.58,
              color: 'var(--ink-secondary)',
            }}
          >
            {orderedBibliography.map(({ num, source }) => (
              <li
                key={source.id}
                value={num}
                style={{ paddingLeft: 4 }}
              >
                <strong style={{ color: 'var(--ink-primary)' }}>
                  {source.shortTitle}
                </strong>
                . {source.fullCitation.replace(/—/g, ' - ')} ({source.repository}
                ).{' '}
                {source.url && (
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      color: 'var(--accent-teal)',
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                      fontWeight: 500,
                    }}
                  >
                    <span>Archive link</span>
                    <ExternalLink size={12} />
                  </a>
                )}
              </li>
            ))}
          </ol>
        </section>
      </article>

      {/* Floating Superscript Footnote Citation Card */}
      {activeFootnote && (
        <div
          style={{
            position: 'fixed',
            top: activeFootnote.rect.top,
            left: activeFootnote.rect.left,
            width: 340,
            maxWidth: 'calc(100vw - 32px)',
            background: '#FCFBF8',
            border: '1px solid var(--border-strong)',
            borderRadius: 14,
            boxShadow: 'var(--shadow-drawer)',
            padding: '13px 15px',
            zIndex: 90,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              gap: 8,
              marginBottom: 5,
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-primary)' }}>
              [{activeFootnote.num}] {activeFootnote.source.shortTitle}
            </div>
            <button
              type="button"
              onClick={() => setActiveFootnote(null)}
              style={{
                border: 'none',
                background: 'transparent',
                padding: 2,
                cursor: 'pointer',
                color: 'var(--ink-muted)',
              }}
            >
              <X size={14} />
            </button>
          </div>
          <p
            style={{
              margin: '0 0 8px',
              fontSize: 12.5,
              lineHeight: 1.52,
              color: 'var(--ink-secondary)',
            }}
          >
            {activeFootnote.source.fullCitation.replace(/—/g, ' - ')}
          </p>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 11.5,
              color: 'var(--ink-muted)',
            }}
          >
            <span>{activeFootnote.source.repository}</span>
            {activeFootnote.source.url && (
              <a
                href={activeFootnote.source.url}
                target="_blank"
                rel="noreferrer"
                style={{
                  color: 'var(--accent-teal)',
                  fontWeight: 500,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <span>Open source</span>
                <ExternalLink size={11.5} />
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
