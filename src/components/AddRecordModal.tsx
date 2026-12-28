import React, { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  CustomUserState,
  FamilyBranch,
  LifeEvent,
  LifeEventType,
  Person,
  TreeDataset,
} from '../types';
import { extractYear } from '../utils/genealogy';

interface AddRecordModalProps {
  dataset: TreeDataset;
  customState: CustomUserState;
  defaultPersonIdForEvent?: string | null;
  onClose: () => void;
  onAddPerson: (person: Person, linkInfo?: { anchorId: string; relation: 'father' | 'mother' | 'spouse' | 'child' }) => void;
  onAddEvent: (event: LifeEvent) => void;
  onRemoveCustomPerson: (personId: string) => void;
}

export const AddRecordModal: React.FC<AddRecordModalProps> = ({
  dataset,
  customState,
  defaultPersonIdForEvent,
  onClose,
  onAddPerson,
  onAddEvent,
  onRemoveCustomPerson,
}) => {
  const [mode, setMode] = useState<'person' | 'event'>(
    defaultPersonIdForEvent ? 'event' : 'person'
  );

  // Person fields
  const [givenName, setGivenName] = useState('');
  const [surname, setSurname] = useState('');
  const [gender, setGender] = useState<'M' | 'F' | 'U'>('U');
  const [branch, setBranch] = useState<FamilyBranch>('paternal-orr');
  const [living, setLiving] = useState(false);
  const [birthDate, setBirthDate] = useState('');
  const [birthPlaceLabel, setBirthPlaceLabel] = useState('');
  const [deathDate, setDeathDate] = useState('');
  const [summary, setSummary] = useState('');
  const [anchorPersonId, setAnchorPersonId] = useState('zachary-alan-orr');
  const [relationType, setRelationType] = useState<
    'none' | 'father' | 'mother' | 'spouse' | 'child'
  >('none');

  // Event fields
  const [evPersonId, setEvPersonId] = useState(
    defaultPersonIdForEvent || dataset.people[0]?.id || 'zachary-alan-orr'
  );
  const [evType, setEvType] = useState<LifeEventType>('milestone');
  const [evTitle, setEvTitle] = useState('');
  const [evDateLabel, setEvDateLabel] = useState('');
  const [evPlaceLabel, setEvPlaceLabel] = useState('');
  const [evDescription, setEvDescription] = useState('');

  const handlePersonSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!givenName.trim() && !surname.trim()) return;

    const slugBase = `${givenName}-${surname}-${Date.now().toString().slice(-4)}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const anchor = dataset.people.find((p) => p.id === anchorPersonId);
    let gen = anchor?.generation || 2;
    if (relationType === 'father' || relationType === 'mother') gen = (anchor?.generation || 1) + 1;
    if (relationType === 'child') gen = Math.max(1, (anchor?.generation || 2) - 1);

    const newPerson: Person = {
      id: slugBase || `custom-person-${Date.now()}`,
      givenName: givenName.trim(),
      surname: surname.trim(),
      displayName: `${givenName.trim()} ${surname.trim()}`.trim(),
      gender,
      generation: gen,
      ahnenNumbers: [],
      branch,
      quadrant:
        branch === 'paternal-alice'
          ? 1
          : branch === 'maternal-nguyen'
          ? 2
          : 0,
      living,
      confidence: 'verified',
      birthDate: birthDate.trim() || undefined,
      birthYear: extractYear(birthDate),
      birthPlaceLabel: birthPlaceLabel.trim() || undefined,
      deathDate: living ? undefined : deathDate.trim() || undefined,
      deathYear: living ? undefined : extractYear(deathDate),
      spouseIds: relationType === 'spouse' && anchorPersonId ? [anchorPersonId] : [],
      childrenIds:
        (relationType === 'father' || relationType === 'mother') && anchorPersonId
          ? [anchorPersonId]
          : [],
      fatherId:
        relationType === 'child' && anchor?.gender === 'M'
          ? anchorPersonId
          : undefined,
      motherId:
        relationType === 'child' && anchor?.gender === 'F'
          ? anchorPersonId
          : undefined,
      summary:
        summary.trim() ||
        `Added to the local Orr & Nguyen family archive.`,
      bio:
        summary.trim() ||
        `Added to the local Orr & Nguyen family archive.`,
      sourceIds: [],
      artifactIds: [],
      isCustom: true,
    };

    onAddPerson(
      newPerson,
      relationType !== 'none' && anchorPersonId
        ? { anchorId: anchorPersonId, relation: relationType }
        : undefined
    );
    onClose();
  };

  const handleEventSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    const yr = extractYear(evDateLabel);
    const sortDate = yr ? `${yr}-01-01` : '2000-01-01';
    const newEv: LifeEvent = {
      id: `custom-ev-${Date.now()}`,
      personId: evPersonId,
      type: evType,
      title: evTitle.trim(),
      dateLabel: evDateLabel.trim() || 'Undated',
      year: yr,
      sortDate,
      placeLabel: evPlaceLabel.trim() || undefined,
      description: evDescription.trim(),
      sourceIds: [],
      isCustom: true,
    };
    onAddEvent(newEv);
    onClose();
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '8px 11px',
    borderRadius: 9,
    border: '1px solid var(--border-strong)',
    background: '#FFFFFF',
    fontSize: 13.5,
  };

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Add family record"
    >
      <div
      className="modal-card"
      style={{ maxWidth: 572 }}
      onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: '16px 20px 12px',
            borderBottom: '1px solid var(--border-hairline)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <h2
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize: 23,
                fontWeight: 400,
                margin: 0,
              }}
            >
              Add Family Record
            </h2>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              Saved locally in browser storage and included in GEDCOM &amp; JSON exports
            </div>
          </div>
          <button type="button" className="icon-ghost-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: '14px 20px 20px', maxHeight: '72vh', overflowY: 'auto' }}>
          <div
            className="drawer-tabs-track"
            style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 16 }}
          >
            <button
              type="button"
              className={`drawer-tab-btn ${mode === 'person' ? 'active' : ''}`}
              onClick={() => setMode('person')}
            >
              Add person
            </button>
            <button
              type="button"
              className={`drawer-tab-btn ${mode === 'event' ? 'active' : ''}`}
              onClick={() => setMode('event')}
            >
              Add life event
            </button>
          </div>

          {mode === 'person' ? (
            <form onSubmit={handlePersonSubmit} style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    Given name *
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. Thomas"
                    value={givenName}
                    onChange={(e) => setGivenName(e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    Birth / maiden surname *
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. Orr"
                    value={surname}
                    onChange={(e) => setSurname(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '134px minmax(0, 1fr) auto',
                  gap: 10,
                }}
              >
                <div>
                  <label style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Gender</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as 'M' | 'F' | 'U')}
                    style={inputStyle}
                  >
                    <option value="M">Male</option>
                    <option value="F">Female</option>
                    <option value="U">Unspecified</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Branch</label>
                  <select
                    value={branch}
                    onChange={(e) => setBranch(e.target.value as FamilyBranch)}
                    style={inputStyle}
                  >
                    <option value="paternal-orr">Paternal (Orr/Duprey)</option>
                    <option value="paternal-alice">Paternal (Alice)</option>
                    <option value="maternal-nguyen">Maternal (Nguyen)</option>
                    <option value="collateral">Collateral</option>
                  </select>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: 6 }}>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 7,
                      fontSize: 13,
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={living}
                      onChange={(e) => setLiving(e.target.checked)}
                    />
                    <span>Living person</span>
                  </label>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    Relationship to existing person
                  </label>
                  <select
                    value={relationType}
                    onChange={(e) => setRelationType(e.target.value as any)}
                    style={inputStyle}
                  >
                    <option value="none">Unlinked / Standalone</option>
                    <option value="father">Father of...</option>
                    <option value="mother">Mother of...</option>
                    <option value="spouse">Spouse of...</option>
                    <option value="child">Child of...</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    Related person
                  </label>
                  <select
                    disabled={relationType === 'none'}
                    value={anchorPersonId}
                    onChange={(e) => setAnchorPersonId(e.target.value)}
                    style={inputStyle}
                  >
                    {dataset.people
                      .filter((p) => p.confidence !== 'gap')
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.displayName}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    Birth date / year
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 1848 or 1905-03-22"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    Birth city / county (no street addresses)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Danville, Illinois"
                    value={birthPlaceLabel}
                    onChange={(e) => setBirthPlaceLabel(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>

              {!living && (
                <div>
                  <label style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    Death date / year
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 1924"
                    value={deathDate}
                    onChange={(e) => setDeathDate(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              )}

              <div>
                <label style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  Biographical note &amp; source citation
                </label>
                <textarea
                  rows={3}
                  placeholder="Concise biographical summary and primary record reference..."
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <button type="submit" className="btn-charcoal" style={{ marginTop: 4 }}>
                Add person to archive
              </button>
            </form>
          ) : (
            <form onSubmit={handleEventSubmit} style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Person</label>
                  <select
                    value={evPersonId}
                    onChange={(e) => setEvPersonId(e.target.value)}
                    style={inputStyle}
                  >
                    {dataset.people
                      .filter((p) => p.confidence !== 'gap')
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.displayName}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    Event type
                  </label>
                  <select
                    value={evType}
                    onChange={(e) => setEvType(e.target.value as LifeEventType)}
                    style={inputStyle}
                  >
                    <option value="birth">Birth</option>
                    <option value="marriage">Marriage</option>
                    <option value="census">Census</option>
                    <option value="migration">Migration</option>
                    <option value="education">Education</option>
                    <option value="occupation">Occupation</option>
                    <option value="military">Military</option>
                    <option value="milestone">Milestone</option>
                    <option value="death">Death</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  Event headline *
                </label>
                <input
                  required
                  type="text"
                  placeholder="e.g. Marriage in Vermilion County"
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    Date / Year
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 26 Oct 1901"
                    value={evDateLabel}
                    onChange={(e) => setEvDateLabel(e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    Location (City / County)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Fountain County, Indiana"
                    value={evPlaceLabel}
                    onChange={(e) => setEvPlaceLabel(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  Description
                </label>
                <textarea
                  rows={3}
                  placeholder="Historical details and source note..."
                  value={evDescription}
                  onChange={(e) => setEvDescription(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <button type="submit" className="btn-charcoal">
                Save life event
              </button>
            </form>
          )}

          {customState.addedPeople.length > 0 && (
            <div
              style={{
                marginTop: 18,
                paddingTop: 14,
                borderTop: '1px solid var(--border-hairline)',
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 500,
                  color: 'var(--ink-muted)',
                  marginBottom: 8,
                }}
              >
                Locally added people ({customState.addedPeople.length})
              </div>
              <div style={{ display: 'grid', gap: 6 }}>
                {customState.addedPeople.map((cp) => (
                  <div
                    key={cp.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '6px 10px',
                      background: 'var(--bg-stone-soft)',
                      borderRadius: 8,
                      fontSize: 13,
                    }}
                  >
                    <span>{cp.displayName}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveCustomPerson(cp.id)}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                        color: 'var(--ink-muted)',
                      }}
                      title="Remove custom record"
                    >
                      <Trash2 size={13.5} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
