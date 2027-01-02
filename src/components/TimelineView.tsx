import React, { useMemo, useState } from 'react';
import { FileText, MapPin, Search } from 'lucide-react';
import {
  Artifact,
  FamilyBranch,
  LifeEvent,
  LifeEventType,
  Person,
  TimelineStory,
  TimelineSubMode,
  TreeDataset,
} from '../types';
import { extractYear, getInitials } from '../utils/genealogy';
import { renderInlineMarkdown } from '../utils/markdown';

interface TimelineViewProps {
  dataset: TreeDataset;
  subMode: TimelineSubMode;
  onSelectPerson: (personId: string) => void;
  onOpenArtifact: (artifactId: string) => void;
  onSelectPlace: (placeId: string) => void;
}

export const TimelineView: React.FC<TimelineViewProps> = ({
  dataset,
  subMode,
  onSelectPerson,
  onOpenArtifact,
  onSelectPlace,
}) => {
  const [query, setQuery] = useState('');
  const [eventTypeFilter, setEventTypeFilter] = useState<LifeEventType | 'all'>('all');
  const [branchFilter, setBranchFilter] = useState<FamilyBranch | 'all'>('all');

  const peopleById = useMemo(() => {
    const m = new Map<string, Person>();
    for (const p of dataset.people) m.set(p.id, p);
    return m;
  }, [dataset.people]);

  const artifactsById = useMemo(() => {
    const m = new Map<string, Artifact>();
    for (const a of dataset.artifacts) m.set(a.id, a);
    return m;
  }, [dataset.artifacts]);

  // Synthesize curated stories fallback if stories array is empty
  const stories: TimelineStory[] = useMemo(() => {
    if (dataset.stories && dataset.stories.length > 0) {
      return dataset.stories;
    }
    return dataset.events.slice(0, 18).map((ev) => ({
      id: `story-${ev.id}`,
      year: ev.year || extractYear(ev.dateLabel) || 1900,
      yearLabel: String(ev.year || extractYear(ev.dateLabel) || ev.dateLabel),
      headline: ev.title,
      deck: ev.description,
      personIds: [ev.personId, ...(ev.relatedPersonIds || [])],
      placeId: ev.placeId,
      artifactId: ev.artifactIds?.[0],
      sourceIds: ev.sourceIds || [],
    }));
  }, [dataset.stories, dataset.events]);

  const { firstArtifactByPersonId, firstArtifactByPlaceId } = useMemo(() => {
    const byPerson = new Map<string, Artifact>();
    const byPlace = new Map<string, Artifact>();
    for (const a of dataset.artifacts) {
      if (a.placeId && !byPlace.has(a.placeId)) {
        byPlace.set(a.placeId, a);
      }
      for (const pid of a.personIds || []) {
        if (!byPerson.has(pid)) {
          byPerson.set(pid, a);
        }
      }
    }
    return { firstArtifactByPersonId: byPerson, firstArtifactByPlaceId: byPlace };
  }, [dataset.artifacts]);

  const eventSearchMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const ev of dataset.events) {
      const personNames = [ev.personId, ...(ev.relatedPersonIds || [])]
        .map((pid) => peopleById.get(pid)?.displayName || '')
        .join(' ');
      map.set(
        ev.id,
        `${ev.title} ${ev.description || ''} ${ev.placeLabel || ''} ${
          ev.dateLabel || ''
        } ${personNames}`.toLowerCase()
      );
    }
    return map;
  }, [dataset.events, peopleById]);

  const filteredEvents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataset.events.filter((ev: LifeEvent) => {
      if (eventTypeFilter !== 'all' && ev.type !== eventTypeFilter) return false;
      const primaryPerson = peopleById.get(ev.personId);
      if (branchFilter !== 'all' && primaryPerson?.branch !== branchFilter) {
        return false;
      }
      if (!q) return true;
      return (eventSearchMap.get(ev.id) || '').includes(q);
    });
  }, [dataset.events, eventTypeFilter, branchFilter, query, peopleById, eventSearchMap]);

  const findBestStoryArtifact = (story: TimelineStory): Artifact | undefined => {
    if (story.artifactId && artifactsById.has(story.artifactId)) {
      return artifactsById.get(story.artifactId);
    }
    for (const pid of story.personIds || []) {
      const match = firstArtifactByPersonId.get(pid);
      if (match) return match;
    }
    if (story.placeId) {
      return firstArtifactByPlaceId.get(story.placeId);
    }
    return undefined;
  };

  return (
    <>
      <div className="scrollable-edge-fade-top" aria-hidden="true" />
      <div className="scrollable-edge-fade-bottom" aria-hidden="true" />
      <div className="scrollable-view">
      {subMode === 'stories' ? (
        <div className="stories-stream">
          {stories.map((story) => {
            const people = (story.personIds || [])
              .map((pid) => peopleById.get(pid))
              .filter((p): p is Person => Boolean(p));
            const art = story.familyAccount && !story.artifactId ? undefined : findBestStoryArtifact(story);

            return (
              <article key={story.id} className="story-row">
                {/* Left Margin Large Thin Serif Year */}
                <div className="story-year-col">
                  {(story.yearLabel || String(story.year)).replace(/–/g, '-')}
                </div>

                {/* Vertical Hairline Axis & Milestone Dot */}
                <div className="story-axis-col">
                  <div className="story-axis-line" />
                  <div className="story-axis-dot" />
                </div>

                {/* Archival Specimen + Editorial Vignette */}
                <div className="story-content-col">
                  {art ? (
                    <button
                      type="button"
                      className="story-doc-card"
                      title={`Inspect ${art.title}`}
                      onClick={() => onOpenArtifact(art.id)}
                    >
                      <img
                        src={art.thumbnailUrl || art.imageUrl}
                        alt={art.title}
                        loading="lazy"
                        decoding="async"
                      />
                    </button>
                  ) : (
                    <div
                      className="story-doc-card"
                      style={{
                        cursor: 'default',
                        padding: '18px 16px',
                        background: '#FCFBF8',
                      }}
                    >
                      <div
                        style={{
                          border: '1px solid #EAE5DC',
                          padding: '14px 12px',
                          textAlign: 'center',
                        }}
                      >
                        <div
                          style={{
                            fontFamily: 'var(--font-serif)',
                            fontStyle: 'italic',
                            fontSize: 13,
                            color: 'var(--ink-muted)',
                            marginBottom: 4,
                          }}
                        >
                          {story.familyAccount ? 'Family account' : 'Archival Record'}
                        </div>
                        <div
                          className="tabular-nums"
                          style={{
                            fontFamily: 'var(--font-serif)',
                            fontSize: 20,
                            color: 'var(--ink-primary)',
                          }}
                        >
                          {(story.yearLabel || String(story.year)).replace(/–/g, '-')}
                        </div>
                      </div>
                    </div>
                  )}

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h2 className="story-headline">
                      {renderInlineMarkdown(story.headline)}
                    </h2>
                    <p className="story-deck">
                      {renderInlineMarkdown(story.deck)}
                    </p>

                    {people.length > 0 && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center' }}>
                          {people.slice(0, 4).map((p, idx) => (
                            <button
                              key={p.id}
                              type="button"
                              className="monogram-avatar xs"
                              title={p.displayName}
                              onClick={() => onSelectPerson(p.id)}
                              style={{
                                marginLeft: idx === 0 ? 0 : -3,
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            >
                              {getInitials(p)}
                            </button>
                          ))}
                        </div>

                        <div style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
                          {people.slice(0, 3).map((p, idx) => (
                            <React.Fragment key={p.id}>
                              <button
                                type="button"
                                onClick={() => onSelectPerson(p.id)}
                                style={{
                                  border: 'none',
                                  background: 'transparent',
                                  padding: 0,
                                  color: 'var(--ink-primary)',
                                  fontWeight: 500,
                                  cursor: 'pointer',
                                  textDecoration: 'underline',
                                  textDecorationColor: '#D6D0C5',
                                  textUnderlineOffset: 3,
                                }}
                              >
                                {p.displayName}
                              </button>
                              {idx < Math.min(people.length, 3) - 2
                                ? ', '
                                : idx === Math.min(people.length, 3) - 2
                                ? people.length === 2
                                  ? ' and '
                                  : ', and '
                                : ''}
                            </React.Fragment>
                          ))}
                          {people.length > 3 && (
                            <span style={{ color: 'var(--ink-muted)' }}>
                              {' '}
                              and {people.length - 3} others
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* All Events Chronological Ledger */
        <div style={{ maxWidth: 1080, margin: '0 auto' }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              marginBottom: 22,
              padding: '12px 16px',
              background: 'rgba(255,255,255,0.82)',
              border: '1px solid var(--border-hairline)',
              borderRadius: 16,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flex: '1 1 240px',
              }}
            >
              <Search size={15} color="#8F8A81" />
              <input
                type="text"
                placeholder="Search all life events by person, town, or record..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                style={{
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  width: '100%',
                  fontSize: 13.5,
                }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <select
                aria-label="Filter by event type"
                value={eventTypeFilter}
                onChange={(e) =>
                  setEventTypeFilter(e.target.value as LifeEventType | 'all')
                }
                style={{
                  background: 'var(--bg-stone-soft)',
                  border: '1px solid var(--border-hairline)',
                  borderRadius: 999,
                  padding: '6px 12px',
                  fontSize: 13,
                }}
              >
                <option value="all">All event types</option>
                <option value="birth">Births</option>
                <option value="marriage">Marriages</option>
                <option value="census">Census enumerations</option>
                <option value="migration">Migrations</option>
                <option value="education">Education</option>
                <option value="occupation">Occupation &amp; Patents</option>
                <option value="military">Military</option>
                <option value="accident">Historical incidents</option>
                <option value="death">Deaths &amp; Obituaries</option>
                <option value="burial">Burials</option>
                <option value="milestone">Milestones</option>
              </select>

              <select
                aria-label="Filter by family branch"
                value={branchFilter}
                onChange={(e) =>
                  setBranchFilter(e.target.value as FamilyBranch | 'all')
                }
                style={{
                  background: 'var(--bg-stone-soft)',
                  border: '1px solid var(--border-hairline)',
                  borderRadius: 999,
                  padding: '6px 12px',
                  fontSize: 13,
                }}
              >
                <option value="all">All branches</option>
                <option value="paternal-orr">Paternal · Orr, Duprey &amp; Walker</option>
                <option value="paternal-alice">Paternal · Alice line</option>
                <option value="maternal-nguyen">Maternal · Nguyen line</option>
                <option value="collateral">Collateral relatives</option>
              </select>

              <span
                className="tabular-nums"
                style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}
              >
                {filteredEvents.length} events
              </span>
            </div>
          </div>

          <div
            style={{
              background: 'rgba(255,255,255,0.78)',
              border: '1px solid var(--border-hairline)',
              borderRadius: 18,
              overflow: 'hidden',
            }}
          >
            {filteredEvents.map((ev) => {
              const mainPerson = peopleById.get(ev.personId);
              const related = (ev.relatedPersonIds || [])
                .map((pid) => peopleById.get(pid))
                .filter((p): p is Person => Boolean(p));
              const arts = (ev.artifactIds || [])
                .map((aid) => artifactsById.get(aid))
                .filter((a): a is Artifact => Boolean(a));

              return (
                <div
                  key={ev.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '135px 1fr auto',
                    gap: 18,
                    padding: '15px 20px',
                    borderBottom: '1px solid var(--border-hairline)',
                    alignItems: 'start',
                  }}
                >
                  <div
                    className="tabular-nums"
                    style={{
                      fontSize: 13,
                      fontWeight: 500,
                      color: 'var(--ink-muted)',
                      paddingTop: 2,
                    }}
                  >
                    {ev.dateLabel || (ev.year != null ? String(ev.year) : '')}
                  </div>

                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                        marginBottom: 4,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: 'var(--font-serif)',
                          fontSize: 17,
                          fontWeight: 500,
                          color: 'var(--ink-primary)',
                        }}
                      >
                        {renderInlineMarkdown(ev.title)}
                      </span>
                      <span
                        style={{
                          fontSize: 11.5,
                          color: 'var(--ink-muted)',
                          background: 'var(--bg-stone-soft)',
                          padding: '2px 8px',
                          borderRadius: 999,
                        }}
                      >
                        {ev.type}
                      </span>
                    </div>

                    {ev.description && (
                      <p
                        style={{
                          margin: '0 0 8px',
                          fontSize: 13.5,
                          lineHeight: 1.55,
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        {renderInlineMarkdown(ev.description)}
                      </p>
                    )}

                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: '6px 12px',
                        fontSize: 12.5,
                      }}
                    >
                      {mainPerson && (
                        <button
                          type="button"
                          onClick={() => onSelectPerson(mainPerson.id)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            fontWeight: 500,
                            color: 'var(--ink-primary)',
                            textDecoration: 'underline',
                            textDecorationColor: '#CFC9BD',
                            cursor: 'pointer',
                          }}
                        >
                          {mainPerson.displayName}
                        </button>
                      )}
                      {related.map((rp) => (
                        <button
                          key={rp.id}
                          type="button"
                          onClick={() => onSelectPerson(rp.id)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            color: 'var(--ink-secondary)',
                            textDecoration: 'underline',
                            textDecorationColor: '#DBD5CA',
                            cursor: 'pointer',
                          }}
                        >
                          {rp.displayName}
                        </button>
                      ))}
                      {ev.placeLabel && (
                        <button
                          type="button"
                          onClick={() => ev.placeId && onSelectPlace(ev.placeId)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            color: 'var(--ink-muted)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            cursor: ev.placeId ? 'pointer' : 'default',
                          }}
                        >
                          <MapPin size={12} />
                          <span>{ev.placeLabel}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {arts.length > 0 && (
                    <button
                      type="button"
                      className="btn-stone"
                      style={{ height: 30, padding: '0 10px', fontSize: 12 }}
                      onClick={() => onOpenArtifact(arts[0].id)}
                    >
                      <FileText size={12.5} />
                      <span>Document</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
      </div>
    </>
  );
};
