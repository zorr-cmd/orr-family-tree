import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  GitBranch,
  Pencil,
  Plus,
  X,
} from 'lucide-react';
import {
  Artifact,
  LifeEvent,
  Person,
  PersonOverride,
  Source,
  TreeDataset,
} from '../types';
import {
  computeFamilyPathsToRoot,
  formatLifespan,
  getInitials,
  getRelationshipLabel,
  ROOT_PERSON_ID,
} from '../utils/genealogy';
import { renderInlineMarkdown, renderMarkdownBlocks } from '../utils/markdown';

interface PersonDrawerProps {
  person: Person;
  dataset: TreeDataset;
  onClose: () => void;
  onSelectPerson: (personId: string) => void;
  onShowInTree: (personId: string) => void;
  onOpenArtifact: (artifactId: string) => void;
  onSelectPlace: (placeId: string) => void;
  onHighlightPath: (personIds: string[] | null) => void;
  onSavePersonOverride: (personId: string, override: PersonOverride) => void;
  onOpenAddEventForPerson: (personId: string) => void;
}

type DrawerTab = 'story' | 'family' | 'sources' | 'notes';

export const PersonDrawer: React.FC<PersonDrawerProps> = ({
  person,
  dataset,
  onClose,
  onSelectPerson,
  onShowInTree,
  onOpenArtifact,
  onSelectPlace,
  onHighlightPath,
  onSavePersonOverride,
  onOpenAddEventForPerson,
}) => {
  const [tab, setTab] = useState<DrawerTab>('story');
  const [pathsExpanded, setPathsExpanded] = useState(false);
  const [activePathIdx, setActivePathIdx] = useState<number>(0);
  const [isEditing, setIsEditing] = useState(false);

  const [editSummary, setEditSummary] = useState(person.summary || '');
  const [editBio, setEditBio] = useState(person.bio || '');
  const [editNotes, setEditNotes] = useState(person.notes || '');
  const [editOccupation, setEditOccupation] = useState(person.occupation || '');

  useEffect(() => {
    setIsEditing(false);
    setPathsExpanded(false);
    setActivePathIdx(0);
    setEditSummary(person.summary || '');
    setEditBio(person.bio || '');
    setEditNotes(person.notes || '');
    setEditOccupation(person.occupation || '');
  }, [person.id, person.summary, person.bio, person.notes, person.occupation]);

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

  const sourcesById = useMemo(() => {
    const m = new Map<string, Source>();
    for (const s of dataset.sources) m.set(s.id, s);
    return m;
  }, [dataset.sources]);

  const familyPaths = useMemo(
    () => computeFamilyPathsToRoot(person.id, peopleById),
    [person.id, peopleById]
  );

  // Sync highlighted path to Fan Chart when paths are expanded or person changes
  useEffect(() => {
    if (familyPaths.length > 0 && person.id !== ROOT_PERSON_ID) {
      const chosen = familyPaths[activePathIdx] || familyPaths[0];
      onHighlightPath(chosen.map((p) => p.id));
    } else {
      onHighlightPath(null);
    }
    return () => onHighlightPath(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [person.id, activePathIdx, familyPaths]);

  const personArtifacts = useMemo(() => {
    const ids = new Set<string>(person.artifactIds || []);
    for (const a of dataset.artifacts) {
      if (a.personIds?.includes(person.id)) ids.add(a.id);
    }
    return Array.from(ids)
      .map((id) => artifactsById.get(id))
      .filter((a): a is Artifact => Boolean(a));
  }, [person, dataset.artifacts, artifactsById]);

  const personEvents = useMemo(() => {
    const evs: LifeEvent[] = dataset.events.filter(
      (e) =>
        e.personId === person.id ||
        (e.relatedPersonIds && e.relatedPersonIds.includes(person.id))
    );
    return evs.sort((a, b) => (a.sortDate || '').localeCompare(b.sortDate || ''));
  }, [person.id, dataset.events]);

  const personSources = useMemo(() => {
    const ids = new Set<string>(person.sourceIds || []);
    for (const ev of personEvents) {
      for (const sid of ev.sourceIds || []) ids.add(sid);
    }
    return Array.from(ids)
      .map((id) => sourcesById.get(id))
      .filter((s): s is Source => Boolean(s));
  }, [person.sourceIds, personEvents, sourcesById]);

  // Family members
  const father = person.fatherId ? peopleById.get(person.fatherId) : undefined;
  const mother = person.motherId ? peopleById.get(person.motherId) : undefined;
  const spouses = (person.spouseIds || [])
    .map((id) => peopleById.get(id))
    .filter((p): p is Person => Boolean(p));
  const children = (person.childrenIds || [])
    .map((id) => peopleById.get(id))
    .filter((p): p is Person => Boolean(p));
  const siblings = useMemo(() => {
    if (!person.fatherId && !person.motherId && !person.siblingIds?.length) return [];
    return dataset.people.filter(
      (p) =>
        p.id !== person.id &&
        (person.siblingIds?.includes(p.id) ||
          (person.fatherId && p.fatherId === person.fatherId) ||
          (person.motherId && p.motherId === person.motherId))
    );
  }, [dataset.people, person.id, person.fatherId, person.motherId, person.siblingIds]);

  const relationship = getRelationshipLabel(person, peopleById);
  const lifespan = formatLifespan(person);

  const handleSaveEdits = (e: React.FormEvent) => {
    e.preventDefault();
    onSavePersonOverride(person.id, {
      summary: editSummary.trim(),
      bio: editBio.trim(),
      notes: editNotes.trim(),
      occupation: editOccupation.trim() || undefined,
    });
    setIsEditing(false);
  };

  const renderRelativeRow = (rel: Person, roleLabel: string) => (
    <button
      key={`${roleLabel}-${rel.id}`}
      type="button"
      onClick={() => onSelectPerson(rel.id)}
      style={{
        width: '100%',
        border: 'none',
        borderBottom: '1px solid var(--border-hairline)',
        background: 'transparent',
        padding: '10px 4px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        cursor: 'pointer',
        textAlign: 'left',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
        <div className="monogram-avatar sm">
          {rel.avatarUrl ? (
            <img
              src={rel.avatarUrl}
              alt={rel.displayName}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            getInitials(rel)
          )}
        </div>
        <div>
          <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--ink-primary)' }}>
            {rel.displayName}
          </div>
          <div
            style={{
              fontSize: 12.5,
              color: 'var(--ink-muted)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {roleLabel}
            {formatLifespan(rel) ? (
              <>
                {' · '}
                <span style={{ whiteSpace: 'nowrap' }}>{formatLifespan(rel)}</span>
              </>
            ) : (
              ''
            )}
          </div>
        </div>
      </div>
      <ChevronRight size={15} color="#8F8A81" />
    </button>
  );

  return (
    <>
      <div className="drawer-right-gutter-mask" />
      <aside className="right-drawer" aria-label={`Details for ${person.displayName}`}>
      <div className="drawer-header">
        <div className="drawer-top-actions">
          {person.confidence !== 'verified' && (
            <span
              style={{
                marginRight: 'auto',
                fontSize: 11.5,
                color:
                  person.confidence === 'probable' ? '#7C5836' : 'var(--ink-muted)',
                background: 'var(--bg-stone)',
                padding: '3px 9px',
                borderRadius: 999,
                fontWeight: 500,
              }}
            >
              {person.confidence === 'probable'
                ? 'Probable primary link'
                : person.confidence === 'hypothesized'
                ? 'Unproven link'
                : person.confidence}
            </span>
          )}
          <button
            type="button"
            className="icon-ghost-btn"
            aria-label="Close person drawer"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <div className="person-hero-row">
          <div className="monogram-avatar">
            {person.avatarUrl ? (
              <img
                src={person.avatarUrl}
                alt={person.displayName}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              getInitials(person)
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <h2 className="person-drawer-title">{person.displayName}</h2>
            <p className="person-drawer-subtitle">
              {relationship}
              {lifespan ? (
                <>
                  {' · '}
                  <span style={{ whiteSpace: 'nowrap' }}>{lifespan}</span>
                </>
              ) : (
                ''
              )}
            </p>
          </div>
        </div>

        <div className="drawer-cta-grid">
          <button
            id="person-show-in-tree-btn"
            type="button"
            className="btn-charcoal"
            onClick={() => onShowInTree(person.id)}
          >
            <GitBranch size={14} />
            <span>Show in tree</span>
          </button>
          <button
            id="person-edit-btn"
            type="button"
            className="btn-stone"
            onClick={() => setIsEditing(!isEditing)}
          >
            <Pencil size={13.5} />
            <span>{isEditing ? 'Cancel edit' : 'Edit'}</span>
          </button>
        </div>

        <div className="drawer-tabs-track" role="tablist">
          {(
            [
              ['story', 'Story'],
              ['family', 'Family'],
              ['sources', `Sources${personSources.length ? ` (${personSources.length})` : ''}`],
              ['notes', 'Notes'],
            ] as Array<[DrawerTab, string]>
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              className={`drawer-tab-btn ${tab === k ? 'active' : ''}`}
              onClick={() => setTab(k)}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="drawer-body">
        {isEditing ? (
          <form onSubmit={handleSaveEdits} style={{ display: 'grid', gap: 12 }}>
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: 12,
                  color: 'var(--ink-muted)',
                  marginBottom: 4,
                }}
              >
                Occupation / Role
              </label>
              <input
                type="text"
                value={editOccupation}
                onChange={(e) => setEditOccupation(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: 9,
                  border: '1px solid var(--border-strong)',
                  background: '#FFFFFF',
                  fontSize: 13.5,
                }}
              />
            </div>
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: 12,
                  color: 'var(--ink-muted)',
                  marginBottom: 4,
                }}
              >
                Archival summary
              </label>
              <textarea
                rows={3}
                value={editSummary}
                onChange={(e) => setEditSummary(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: 9,
                  border: '1px solid var(--border-strong)',
                  background: '#FFFFFF',
                  fontSize: 13.5,
                }}
              />
            </div>
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: 12,
                  color: 'var(--ink-muted)',
                  marginBottom: 4,
                }}
              >
                Full biography
              </label>
              <textarea
                rows={6}
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: 9,
                  border: '1px solid var(--border-strong)',
                  background: '#FFFFFF',
                  fontSize: 13.5,
                  lineHeight: 1.5,
                }}
              />
            </div>
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: 12,
                  color: 'var(--ink-muted)',
                  marginBottom: 4,
                }}
              >
                Research notes
              </label>
              <textarea
                rows={4}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: 9,
                  border: '1px solid var(--border-strong)',
                  background: '#FFFFFF',
                  fontSize: 13.5,
                }}
              />
            </div>
            <button type="submit" className="btn-charcoal">
              Save local edits
            </button>
          </form>
        ) : (
          <>
            {tab === 'story' && (
              <div>
                {/* Family Paths to Zachary */}
                {familyPaths.length > 0 && person.id !== ROOT_PERSON_ID && (
                  <div className="paths-pill-box">
                    <button
                      type="button"
                      className="paths-pill-trigger"
                      onClick={() => setPathsExpanded(!pathsExpanded)}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <GitBranch size={14} color="#68645E" />
                        <span>
                          {familyPaths.length === 1
                            ? '1 family path to Zachary'
                            : `${familyPaths.length} family paths to Zachary`}
                        </span>
                      </span>
                      {pathsExpanded ? (
                        <ChevronDown size={15} color="#68645E" />
                      ) : (
                        <ChevronRight size={15} color="#68645E" />
                      )}
                    </button>

                    {pathsExpanded && (
                      <div
                        style={{
                          padding: '6px 14px 12px',
                          borderTop: '1px solid var(--border-hairline)',
                          display: 'grid',
                          gap: 10,
                        }}
                      >
                        {familyPaths.map((chain, idx) => (
                          <div
                            key={idx}
                            onClick={() => setActivePathIdx(idx)}
                            style={{
                              padding: '8px 10px',
                              borderRadius: 9,
                              background:
                                activePathIdx === idx ? '#FFFFFF' : 'transparent',
                              border:
                                activePathIdx === idx
                                  ? '1px solid #D5C8B5'
                                  : '1px solid transparent',
                              cursor: 'pointer',
                            }}
                          >
                            {familyPaths.length > 1 && (
                              <div
                                style={{
                                  fontSize: 11.5,
                                  color: '#7C5836',
                                  fontWeight: 500,
                                  marginBottom: 4,
                                }}
                              >
                                Lineage path {idx + 1}
                              </div>
                            )}
                            <div
                              style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                alignItems: 'center',
                                gap: '4px 6px',
                                fontSize: 12.5,
                              }}
                            >
                              {chain.map((stepPerson, sIdx) => (
                                <React.Fragment key={`${stepPerson.id}-${sIdx}`}>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectPerson(stepPerson.id);
                                    }}
                                    style={{
                                      border: 'none',
                                      background: 'transparent',
                                      padding: 0,
                                      cursor: 'pointer',
                                      color:
                                        stepPerson.id === person.id
                                          ? 'var(--ink-primary)'
                                          : 'var(--ink-secondary)',
                                      fontWeight:
                                        stepPerson.id === person.id ? 600 : 400,
                                      textDecoration: 'underline',
                                      textDecorationColor: '#D6D0C5',
                                    }}
                                  >
                                    {stepPerson.displayName}
                                  </button>
                                  {sIdx < chain.length - 1 && (
                                    <span style={{ color: '#9E998F' }}>&rarr;</span>
                                  )}
                                </React.Fragment>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {person.occupation && (
                  <div
                    style={{
                      fontSize: 13,
                      color: 'var(--ink-muted)',
                      marginBottom: 10,
                    }}
                  >
                    {person.occupation}
                  </div>
                )}

                {/* Biography paragraphs & structured blocks */}
                <div
                  style={{
                    fontSize: 14.5,
                    lineHeight: 1.62,
                    color: 'var(--ink-secondary)',
                  }}
                >
                  {renderMarkdownBlocks(person.bio || person.summary || '')}
                </div>

                {/* Artifacts Horizontal Strip */}
                {personArtifacts.length > 0 && (
                  <>
                    <div className="drawer-section-heading">
                      <span>Artifacts</span>
                      <span
                        style={{
                          fontFamily: 'var(--font-sans)',
                          fontSize: 12.5,
                          color: 'var(--ink-muted)',
                        }}
                      >
                        {personArtifacts.length}{' '}
                        {personArtifacts.length === 1 ? 'image' : 'images'}
                      </span>
                    </div>
                    <div className="artifact-strip">
                      {personArtifacts.map((art) => (
                        <button
                          key={art.id}
                          type="button"
                          className="artifact-thumb-card"
                          title={art.title}
                          onClick={() => onOpenArtifact(art.id)}
                        >
                          <img
                            src={art.thumbnailUrl || art.imageUrl}
                            alt={art.title}
                            loading="lazy"
                            decoding="async"
                          />
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {/* Chronological Life Events */}
                <div className="drawer-section-heading">
                  <span>Life events</span>
                  <button
                    type="button"
                    className="icon-ghost-btn"
                    title="Add life event"
                    onClick={() => onOpenAddEventForPerson(person.id)}
                    style={{ width: 28, height: 28 }}
                  >
                    <Plus size={14} />
                  </button>
                </div>

                {personEvents.length === 0 ? (
                  <p style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
                    {person.birthDate || person.birthPlaceLabel
                      ? `Born ${person.birthDate || ''}${
                          person.birthPlaceLabel ? ` in ${person.birthPlaceLabel}` : ''
                        }.`
                      : 'No individual life events logged yet.'}
                  </p>
                ) : (
                  <div className="drawer-timeline">
                    {personEvents.map((ev) => {
                      const linkedArts = (ev.artifactIds || [])
                        .map((aid) => artifactsById.get(aid))
                        .filter((a): a is Artifact => Boolean(a));
                      const firstArt = linkedArts[0];

                      return (
                        <div key={ev.id} className="drawer-event-item">
                          <div className="drawer-event-dot" />
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              gap: 12,
                            }}
                          >
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  fontSize: 12.5,
                                  color: 'var(--ink-muted)',
                                  marginBottom: 2,
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                {ev.dateLabel || (ev.year != null ? String(ev.year) : '')}
                                {ev.placeLabel ? (
                                  <>
                                    {' · '}
                                    {ev.placeId ? (
                                      <button
                                        type="button"
                                        onClick={() => onSelectPlace(ev.placeId!)}
                                        style={{
                                          border: 'none',
                                          background: 'transparent',
                                          padding: 0,
                                          color: 'inherit',
                                          textDecoration: 'underline',
                                          textDecorationColor: '#D4CFC4',
                                          cursor: 'pointer',
                                        }}
                                      >
                                        {ev.placeLabel}
                                      </button>
                                    ) : (
                                      ev.placeLabel
                                    )}
                                  </>
                                ) : null}
                              </div>
                              <div
                                style={{
                                  fontSize: 14.5,
                                  fontWeight: 600,
                                  color: 'var(--ink-primary)',
                                  marginBottom: 4,
                                }}
                              >
                                {renderInlineMarkdown(ev.title)}
                              </div>
                              {ev.description && (
                                <p
                                  style={{
                                    margin: '0 0 6px',
                                    fontSize: 13.5,
                                    lineHeight: 1.52,
                                    color: 'var(--ink-secondary)',
                                  }}
                                >
                                  {renderInlineMarkdown(ev.description)}
                                </p>
                              )}
                              {linkedArts.map((la) => (
                                <button
                                  key={la.id}
                                  type="button"
                                  onClick={() => onOpenArtifact(la.id)}
                                  style={{
                                    border: 'none',
                                    background: 'transparent',
                                    padding: '2px 0',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    fontSize: 12.5,
                                    color: 'var(--ink-muted)',
                                    cursor: 'pointer',
                                  }}
                                >
                                  <FileText size={12.5} />
                                  <span style={{ textDecoration: 'underline' }}>
                                    {la.title}
                                  </span>
                                </button>
                              ))}
                            </div>

                            {firstArt && (
                              <button
                                type="button"
                                onClick={() => onOpenArtifact(firstArt.id)}
                                style={{
                                  width: 54,
                                  height: 54,
                                  borderRadius: 8,
                                  border: '1px solid var(--border-hairline)',
                                  overflow: 'hidden',
                                  padding: 0,
                                  background: '#F4F1EA',
                                  cursor: 'pointer',
                                  flexShrink: 0,
                                }}
                              >
                                <img
                                  src={firstArt.thumbnailUrl || firstArt.imageUrl}
                                  alt={firstArt.title}
                                  loading="lazy"
                                  decoding="async"
                                  style={{
                                    width: '100%',
                                    height: '100%',
                                    objectFit: 'cover',
                                  }}
                                />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {tab === 'family' && (
              <div>
                {(father || mother) && (
                  <div style={{ marginBottom: 18 }}>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 500,
                        color: 'var(--ink-muted)',
                        marginBottom: 4,
                      }}
                    >
                      Parents
                    </div>
                    {father && renderRelativeRow(father, 'Father')}
                    {mother && renderRelativeRow(mother, 'Mother')}
                  </div>
                )}

                {spouses.length > 0 && (
                  <div style={{ marginBottom: 18 }}>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 500,
                        color: 'var(--ink-muted)',
                        marginBottom: 4,
                      }}
                    >
                      Spouse
                    </div>
                    {spouses.map((sp) => renderRelativeRow(sp, 'Spouse'))}
                  </div>
                )}

                {siblings.length > 0 && (
                  <div style={{ marginBottom: 18 }}>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 500,
                        color: 'var(--ink-muted)',
                        marginBottom: 4,
                      }}
                    >
                      Siblings ({siblings.length})
                    </div>
                    {siblings.map((sib) =>
                      renderRelativeRow(
                        sib,
                        sib.gender === 'F'
                          ? 'Sister'
                          : sib.gender === 'M'
                          ? 'Brother'
                          : 'Sibling'
                      )
                    )}
                  </div>
                )}

                {children.length > 0 && (
                  <div style={{ marginBottom: 18 }}>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 500,
                        color: 'var(--ink-muted)',
                        marginBottom: 4,
                      }}
                    >
                      Children ({children.length})
                    </div>
                    {children.map((ch) =>
                      renderRelativeRow(
                        ch,
                        ch.gender === 'F'
                          ? 'Daughter'
                          : ch.gender === 'M'
                          ? 'Son'
                          : 'Child'
                      )
                    )}
                  </div>
                )}

                {!father &&
                  !mother &&
                  spouses.length === 0 &&
                  siblings.length === 0 &&
                  children.length === 0 && (
                    <p style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
                      No connected family records documented yet.
                    </p>
                  )}
              </div>
            )}

            {tab === 'sources' && (
              <div style={{ display: 'grid', gap: 12 }}>
                {person.externalIds && Object.keys(person.externalIds).length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 8,
                      marginBottom: 4,
                    }}
                  >
                    {person.externalIds.wikitree && (
                      <a
                        href={`https://www.wikitree.com/wiki/${person.externalIds.wikitree}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-stone"
                        style={{
                          height: 30,
                          padding: '0 12px',
                          fontSize: 12,
                          textDecoration: 'none',
                        }}
                      >
                        <span>WikiTree: {person.externalIds.wikitree}</span>
                        <ExternalLink size={12} />
                      </a>
                    )}
                    {person.externalIds.findagrave && (
                      <a
                        href={`https://www.findagrave.com/memorial/${person.externalIds.findagrave}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-stone"
                        style={{
                          height: 30,
                          padding: '0 12px',
                          fontSize: 12,
                          textDecoration: 'none',
                        }}
                      >
                        <span>Find A Grave</span>
                        <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                )}

                {personSources.length === 0 ? (
                  <p style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
                    Primary citations are being linked as archival shards compile.
                  </p>
                ) : (
                  personSources.map((src) => (
                    <div
                      key={src.id}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 12,
                        background: 'var(--bg-stone-soft)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'baseline',
                          gap: 8,
                          marginBottom: 4,
                        }}
                      >
                        <div
                          style={{
                            fontSize: 13.5,
                            fontWeight: 600,
                            color: 'var(--ink-primary)',
                          }}
                        >
                          {src.shortTitle}
                        </div>
                        <span
                          style={{
                            fontSize: 11,
                            color: src.verified ? '#3A6B74' : 'var(--ink-muted)',
                            fontWeight: 500,
                          }}
                        >
                          {src.recordType}
                        </span>
                      </div>
                      <p
                        style={{
                          margin: '0 0 6px',
                          fontSize: 12.5,
                          lineHeight: 1.5,
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        {renderInlineMarkdown(src.fullCitation)}
                      </p>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: 12,
                          color: 'var(--ink-muted)',
                        }}
                      >
                        <span>{src.repository}</span>
                        {src.url && (
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              color: 'var(--accent-teal)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              textDecoration: 'none',
                              fontWeight: 500,
                            }}
                          >
                            <span>View record</span>
                            <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'notes' && (
              <div>
                <div
                  style={{
                    padding: '14px 16px',
                    borderRadius: 12,
                    background: 'var(--bg-stone-soft)',
                    border: '1px solid var(--border-hairline)',
                    fontSize: 13.5,
                    lineHeight: 1.6,
                    color: 'var(--ink-secondary)',
                  }}
                >
                  {person.notes ? (
                    renderMarkdownBlocks(person.notes)
                  ) : (
                    <p style={{ margin: 0, color: 'var(--ink-muted)' }}>
                      No additional genealogical proof notes recorded. Click Edit above to
                      add personal research notes.
                    </p>
                  )}
                </div>
                {person.ahnenNumbers.length > 0 && (
                  <div
                    style={{
                      marginTop: 12,
                      fontSize: 12,
                      color: 'var(--ink-muted)',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    Ahnentafel #{person.ahnenNumbers.join(', #')} · Generation{' '}
                    {person.generation}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
    </>
  );
};
