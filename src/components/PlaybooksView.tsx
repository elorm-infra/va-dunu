import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Clock, ShoppingBag, Users } from 'lucide-react';
import { HOSTING_PLAYBOOKS } from '../data/playbooks';
import { ALL_RECIPES, RECIPE_BY_ID } from '../data/recipes';
import type { ShoppingItem } from '../types/cookbook';
import { formatClockFromOffset, formatScaledAmount } from '../utils/formatters';

interface PlaybooksViewProps {
  initialPlaybookId?: string;
  onSelectRecipe: (id: string) => void;
  onAddItemsToMarket: (items: Omit<ShoppingItem, 'id' | 'checked'>[]) => void;
}

export function PlaybooksView({
  initialPlaybookId,
  onSelectRecipe,
  onAddItemsToMarket,
}: PlaybooksViewProps) {
  const [selectedId, setSelectedId] = useState<string>(initialPlaybookId || HOSTING_PLAYBOOKS[0].id);
  const [guests, setGuests] = useState<number>(HOSTING_PLAYBOOKS[0].defaultGuests);
  const [arrivalTime, setArrivalTime] = useState<string>('18:30');
  const [unitSystem, setUnitSystem] = useState<'us' | 'metric'>('us');
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [afterActionNote, setAfterActionNote] = useState<string>('');
  const [stressScore, setStressScore] = useState<number>(2);
  const [reviewSaved, setReviewSaved] = useState(false);

  // Custom Menu Architect state
  const [customAnchor, setCustomAnchor] = useState('VD-009');
  const [customHero, setCustomHero] = useState('VD-031');
  const [customSecondHero, setCustomSecondHero] = useState('');
  const [customBalance, setCustomBalance] = useState('VD-027');
  const [customCondiments, setCustomCondiments] = useState<string[]>(['VD-001', 'VD-004']);
  const [customDrink, setCustomDrink] = useState('VD-035');
  const [customCocktail, setCustomCocktail] = useState('VD-036');
  const [customDessert, setCustomDessert] = useState('VD-046');

  const isArchitect = selectedId === 'ARCHITECT';
  const playbook = useMemo(
    () => HOSTING_PLAYBOOKS.find((p) => p.id === selectedId) || HOSTING_PLAYBOOKS[0],
    [selectedId]
  );

  useEffect(() => {
    if (initialPlaybookId && initialPlaybookId !== 'ARCHITECT') {
      setSelectedId(initialPlaybookId);
    }
  }, [initialPlaybookId]);

  useEffect(() => {
    if (!isArchitect) {
      setGuests(playbook.defaultGuests);
      const hh = String(playbook.defaultArrivalHour).padStart(2, '0');
      const mm = String(playbook.defaultArrivalMinute).padStart(2, '0');
      setArrivalTime(`${hh}:${mm}`);
      try {
        const stored = localStorage.getItem(`vd-aar-${playbook.id}`);
        if (stored) {
          const parsed = JSON.parse(stored);
          setAfterActionNote(parsed.note || '');
          setStressScore(parsed.stressScore || 2);
        } else {
          setAfterActionNote('');
          setStressScore(2);
        }
      } catch {
        setAfterActionNote('');
      }
    }
  }, [playbook, isArchitect]);

  const [arrivalHour, arrivalMinute] = useMemo(() => {
    const [h, m] = arrivalTime.split(':').map(Number);
    return [Number.isFinite(h) ? h : 18, Number.isFinite(m) ? m : 30];
  }, [arrivalTime]);

  const handleBundlePlaybookShopping = () => {
    const items: Omit<ShoppingItem, 'id' | 'checked'>[] = playbook.quantities.map((q) => {
      const amountLabel =
        unitSystem === 'metric' && q.metricPerGuest && q.metricUnit
          ? formatScaledAmount(q.metricPerGuest, q.metricUnit, guests)
          : formatScaledAmount(q.perGuestAmount, q.unit, guests);
      return {
        name: q.item,
        amountLabel,
        marketSection: q.marketSection,
        sourceLabel: `${playbook.title} (${guests} guests)`,
      };
    });
    onAddItemsToMarket(items);
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 2200);
  };

  const handleSaveAfterAction = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem(
        `vd-aar-${playbook.id}`,
        JSON.stringify({ note: afterActionNote, stressScore, date: new Date().toISOString().slice(0, 10) })
      );
      setReviewSaved(true);
      setTimeout(() => setReviewSaved(false), 2200);
    } catch {
      // Ignore storage quota errors
    }
  };

  const toggleWorkback = (key: string) => {
    setCheckedSteps((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Validate Custom Menu Architect against Va Dunu Hosting Principles
  const architectWarnings = useMemo(() => {
    const warnings: string[] = [];
    const chosenIds = [
      customAnchor,
      customHero,
      customSecondHero,
      customBalance,
      ...customCondiments,
      customDrink,
      customCocktail,
      customDessert,
    ].filter(Boolean);
    const liveFireCount = chosenIds.filter((id) => RECIPE_BY_ID[id]?.liveFire).length;
    if (liveFireCount > 1) {
      warnings.push(
        'Principle VD-P004 warning: You selected more than one live-fire hero. Swap one dish to an oven or make-ahead braise so the host stays present.'
      );
    }
    if (customCondiments.length > 3) {
      warnings.push(
        'Principle VD-P007 warning: More than three condiments clutters the table. Keep to two or three deliberate sauces.'
      );
    }
    if (!customDrink) {
      warnings.push('Zero-Proof First warning: Always anchor the welcome bar with a complete nonalcoholic drink.');
    }
    return warnings;
  }, [customAnchor, customHero, customSecondHero, customBalance, customCondiments, customDrink, customCocktail, customDessert]);

  const toggleCustomCondiment = (id: string) => {
    setCustomCondiments((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const doneCount = playbook.workback.filter((_, idx) => checkedSteps[`${playbook.id}-${idx}`]).length;

  return (
    <main className="page-top-offset">
      <div className="container" style={{ paddingBottom: '5rem' }}>
        <header style={{ marginBottom: '2rem' }}>
          <h1 className="section-heading" style={{ fontSize: 'clamp(2.25rem, 4vw, 3.4rem)' }}>
            The Va Dunu hosting command center
          </h1>
          <p className="section-intro">
            Six complete gathering systems engineered so you are eighty percent ready thirty minutes
            before guests arrive. Adjust guest count and arrival time to recalculate quantities and
            clock milestones live.
          </p>
        </header>

        <div className="tab-strip" role="tablist" aria-label="Hosting playbooks">
          {HOSTING_PLAYBOOKS.map((pb) => {
            const shortTab: Record<string, string> = {
              'HP-01': 'Ghana Cookout',
              'HP-02': 'Sunday Table',
              'HP-03': 'Banku & Tilapia',
              'HP-04': 'Fire & Feast',
              'HP-05': 'Holiday Feast',
              'HP-06': 'On the Road',
            };
            return (
              <button
                key={pb.id}
                type="button"
                role="tab"
                aria-selected={selectedId === pb.id}
                className={`tab-item ${selectedId === pb.id ? 'active' : ''}`}
                onClick={() => setSelectedId(pb.id)}
              >
                {shortTab[pb.id] || pb.title}
              </button>
            );
          })}
          <button
            type="button"
            role="tab"
            aria-selected={isArchitect}
            className={`tab-item ${isArchitect ? 'active' : ''}`}
            onClick={() => setSelectedId('ARCHITECT')}
          >
            Menu architect
          </button>
        </div>

        {isArchitect ? (
          <section style={{ maxWidth: '880px', display: 'grid', gap: '2rem' }}>
            <div>
              <h2 className="section-heading" style={{ fontSize: '1.75rem' }}>
                Build your own balanced Ghana table
              </h2>
              <p className="section-intro">
                Enforces the Va Dunu Hosting Architecture: one steady anchor, one hero (at most one
                live-fire grill item), one balancing dish, up to three condiments, zero-proof welcome
                drink first, and one make-ahead dessert.
              </p>
            </div>

            {architectWarnings.length > 0 && (
              <div
                role="alert"
                style={{
                  padding: '1.15rem 1.25rem',
                  borderLeft: '3px solid var(--state-fire)',
                  backgroundColor: 'var(--bg-surface)',
                  display: 'grid',
                  gap: '0.5rem',
                }}
              >
                {architectWarnings.map((w) => (
                  <div key={w} style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start', fontSize: 'var(--text-sm)' }}>
                    <AlertTriangle size={16} className="text-fire" style={{ flexShrink: 0, marginTop: '0.2rem' }} />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
              <label style={{ display: 'grid', gap: '0.4rem', fontSize: 'var(--text-sm)' }}>
                Menu anchor (rice, beans, or swallow)
                <select className="select-control" value={customAnchor} onChange={(e) => setCustomAnchor(e.target.value)}>
                  {ALL_RECIPES.filter((r) => r.hostingRole === 'Anchor').map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} ({r.regionLabel})
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'grid', gap: '0.4rem', fontSize: 'var(--text-sm)' }}>
                Primary hero (protein or soup)
                <select className="select-control" value={customHero} onChange={(e) => setCustomHero(e.target.value)}>
                  {ALL_RECIPES.filter((r) => r.hostingRole === 'Hero').map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} {r.liveFire ? '(Live Fire)' : '(Make-Ahead / Stove)'}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'grid', gap: '0.4rem', fontSize: 'var(--text-sm)' }}>
                Optional second protein / arrival bite
                <select className="select-control" value={customSecondHero} onChange={(e) => setCustomSecondHero(e.target.value)}>
                  <option value="">None (keep menu calm)</option>
                  {ALL_RECIPES.filter((r) => r.hostingRole === 'Arrival Bite' || r.hostingRole === 'Hero').map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} {r.liveFire ? '(Live Fire)' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'grid', gap: '0.4rem', fontSize: 'var(--text-sm)' }}>
                Balancing vegetable or ceremonial side
                <select className="select-control" value={customBalance} onChange={(e) => setCustomBalance(e.target.value)}>
                  {ALL_RECIPES.filter((r) => r.hostingRole === 'Balance' || r.hostingRole === 'Arrival Bite').map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'grid', gap: '0.4rem', fontSize: 'var(--text-sm)' }}>
                Zero-proof welcome drink (required)
                <select className="select-control" value={customDrink} onChange={(e) => setCustomDrink(e.target.value)}>
                  {ALL_RECIPES.filter((r) => r.hostingRole === 'Zero-Proof Drink').map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'grid', gap: '0.4rem', fontSize: 'var(--text-sm)' }}>
                Optional pre-batched cocktail
                <select className="select-control" value={customCocktail} onChange={(e) => setCustomCocktail(e.target.value)}>
                  <option value="">Zero-proof gathering</option>
                  {ALL_RECIPES.filter((r) => r.hostingRole === 'Cocktail').map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'grid', gap: '0.4rem', fontSize: 'var(--text-sm)' }}>
                Make-ahead dessert
                <select className="select-control" value={customDessert} onChange={(e) => setCustomDessert(e.target.value)}>
                  {ALL_RECIPES.filter((r) => r.hostingRole === 'Dessert').map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div>
              <div className="meta-line" style={{ marginBottom: '0.5rem' }}>
                Condiments (choose up to 3):
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
                {ALL_RECIPES.filter((r) => r.hostingRole === 'Condiment' || r.id === 'VD-003').map((c) => (
                  <label key={c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', fontSize: 'var(--text-sm)' }}>
                    <input
                      type="checkbox"
                      checked={customCondiments.includes(c.id)}
                      onChange={() => toggleCustomCondiment(c.id)}
                      style={{ accentColor: 'var(--accent)' }}
                    />
                    {c.title}
                  </label>
                ))}
              </div>
            </div>

            <div
              style={{
                padding: '1.5rem',
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
              }}
            >
              <h3 className="subheading" style={{ marginBottom: '0.75rem', color: 'var(--accent)' }}>
                Your table summary
              </h3>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.55rem' }}>
                {[customDrink, customAnchor, customHero, customSecondHero, customBalance, ...customCondiments, customDessert, customCocktail]
                  .filter(Boolean)
                  .map((id) => {
                    const r = RECIPE_BY_ID[id];
                    if (!r) return null;
                    return (
                      <li key={id} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.45rem', fontSize: 'var(--text-sm)' }}>
                        <span>
                          <strong className="text-muted">{r.hostingRole}:</strong>{' '}
                          <button
                            type="button"
                            onClick={() => onSelectRecipe(r.id)}
                            style={{ border: 0, background: 'transparent', padding: 0, color: 'var(--accent)', textDecoration: 'underline' }}
                          >
                            {r.title}
                          </button>
                        </span>
                        <span className="meta-line">{r.makeAhead}</span>
                      </li>
                    );
                  })}
              </ul>
            </div>
          </section>
        ) : (
          <>
            {/* Host Command Card + Live Controls */}
            <blockquote className="command-quote">
              Host command card: {playbook.commandCard}
            </blockquote>

            <div className="playbook-controls">
              <div>
                <label htmlFor="guest-slider" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-sm)', marginBottom: '0.5rem' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Users size={15} className="text-accent" /> Guest count
                  </span>
                  <strong className="tabular text-accent">{guests} guests</strong>
                </label>
                <input
                  id="guest-slider"
                  type="range"
                  min={playbook.guestRange[0]}
                  max={playbook.guestRange[1]}
                  value={guests}
                  onChange={(e) => setGuests(Number(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--accent)' }}
                />
                <div className="meta-line" style={{ marginTop: '0.3rem' }}>
                  Includes {playbook.leftoverTarget}.
                </div>
              </div>

              <div>
                <label htmlFor="arrival-time-input" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: 'var(--text-sm)', marginBottom: '0.5rem' }}>
                  <Clock size={15} className="text-accent" /> Guest arrival time
                </label>
                <input
                  id="arrival-time-input"
                  type="time"
                  className="search-input"
                  style={{ paddingLeft: '0.85rem' }}
                  value={arrivalTime}
                  onChange={(e) => setArrivalTime(e.target.value)}
                />
                <div className="meta-line" style={{ marginTop: '0.3rem' }}>
                  80% ready target: {formatClockFromOffset(arrivalHour, arrivalMinute, -30)}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="meta-line">Measures</span>
                  <div className="segmented-control">
                    <button
                      type="button"
                      className={`segmented-option ${unitSystem === 'us' ? 'active' : ''}`}
                      onClick={() => setUnitSystem('us')}
                    >
                      U.S.
                    </button>
                    <button
                      type="button"
                      className={`segmented-option ${unitSystem === 'metric' ? 'active' : ''}`}
                      onClick={() => setUnitSystem('metric')}
                    >
                      Metric
                    </button>
                  </div>
                </div>
                <button type="button" className="btn-primary" onClick={handleBundlePlaybookShopping}>
                  {addedFeedback ? <Check size={16} /> : <ShoppingBag size={16} />}
                  {addedFeedback ? 'Added playbook to list' : `Add ${guests}-guest list to market`}
                </button>
              </div>
            </div>

            {/* Menu Architecture & Scaled Quantities */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '3rem', marginBottom: '3.5rem' }}>
              <div>
                <h2 className="section-heading" style={{ fontSize: '1.65rem', marginBottom: '0.5rem' }}>
                  Menu architecture
                </h2>
                <p className="prose-muted" style={{ marginTop: 0, marginBottom: '1.25rem' }}>
                  {playbook.purpose}
                </p>
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Role</th>
                        <th>Dish and reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {playbook.menu.map((item) => (
                        <tr key={item.role}>
                          <td style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>{item.role}</td>
                          <td>
                            {item.recipeId ? (
                              <button
                                type="button"
                                onClick={() => onSelectRecipe(item.recipeId!)}
                                style={{ border: 0, background: 'transparent', padding: 0, color: 'var(--accent)', fontWeight: 600, textDecoration: 'underline', textAlign: 'left' }}
                              >
                                {item.dish}
                              </button>
                            ) : (
                              <strong>{item.dish}</strong>
                            )}
                            <div className="meta-line">{item.reason}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h2 className="section-heading" style={{ fontSize: '1.65rem', marginBottom: '0.5rem' }}>
                  Scaled quantity targets ({guests} guests)
                </h2>
                <p className="meta-line" style={{ marginTop: 0, marginBottom: '1.25rem' }}>
                  Live-scaled from Va Dunu pilot benchmarks.
                </p>
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th style={{ textAlign: 'right' }}>Target</th>
                      </tr>
                    </thead>
                    <tbody>
                      {playbook.quantities.map((q) => {
                        const label =
                          unitSystem === 'metric' && q.metricPerGuest && q.metricUnit
                            ? formatScaledAmount(q.metricPerGuest, q.metricUnit, guests)
                            : formatScaledAmount(q.perGuestAmount, q.unit, guests);
                        return (
                          <tr key={q.item}>
                            <td>
                              {q.recipeId ? (
                                <button
                                  type="button"
                                  onClick={() => onSelectRecipe(q.recipeId!)}
                                  style={{ border: 0, background: 'transparent', padding: 0, color: 'var(--text-primary)', textDecoration: 'underline', textAlign: 'left' }}
                                >
                                  {q.item}
                                </button>
                              ) : (
                                q.item
                              )}
                            </td>
                            <td className="tabular text-accent" style={{ textAlign: 'right', fontWeight: 600, whiteSpace: 'nowrap' }}>
                              {label}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Live Clock Workback Timeline */}
            <section style={{ marginBottom: '3.5rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '1rem', marginBottom: '1rem' }}>
                <h2 className="section-heading" style={{ fontSize: '1.65rem' }}>
                  Interactive workback runway
                </h2>
                <span className="meta-line tabular">
                  {doneCount} of {playbook.workback.length} stop points completed
                </span>
              </div>

              <div>
                {playbook.workback.map((step, idx) => {
                  const key = `${playbook.id}-${idx}`;
                  const isDone = Boolean(checkedSteps[key]);
                  const clockTime =
                    typeof step.offsetMinutesFromArrival === 'number'
                      ? formatClockFromOffset(arrivalHour, arrivalMinute, step.offsetMinutesFromArrival)
                      : step.offsetLabel;
                  return (
                    <div key={key} className={`timeline-row ${isDone ? 'done' : ''}`}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={isDone}
                          onChange={() => toggleWorkback(key)}
                          style={{ accentColor: 'var(--accent)' }}
                        />
                        <span className="timeline-time">{clockTime}</span>
                      </label>
                      <div style={{ fontSize: 'var(--text-body)', textDecoration: isDone ? 'line-through' : 'none' }}>
                        {step.work}
                      </div>
                      <div className="meta-line" style={{ fontWeight: 600 }}>
                        Stop: {step.stopPoint}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Stations, Roles & Food Safety */}
            <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '2.5rem', marginBottom: '3rem' }}>
              <div>
                <h3 className="subheading" style={{ marginBottom: '0.85rem', color: 'var(--accent)' }}>
                  Station plan
                </h3>
                {playbook.stations.map((s) => (
                  <div key={s.station} style={{ paddingBlock: '0.75rem', borderBottom: '1px solid var(--border-subtle)' }}>
                    <strong>{s.station}</strong>
                    <div className="meta-line">{s.contains}</div>
                    <div className="meta-line text-accent">Rule: {s.rule}</div>
                  </div>
                ))}
              </div>

              <div>
                <h3 className="subheading" style={{ marginBottom: '0.85rem', color: 'var(--accent)' }}>
                  Role plan and food-safety card
                </h3>
                {playbook.roles.map((r) => (
                  <div key={r.role} style={{ paddingBlock: '0.65rem', borderBottom: '1px solid var(--border-subtle)' }}>
                    <strong>{r.role}:</strong> <span className="meta-line">{r.duties}</span>
                  </div>
                ))}
                <ul style={{ marginTop: '1.25rem', paddingLeft: '1.2rem', display: 'grid', gap: '0.45rem' }}>
                  {playbook.foodSafety.map((rule) => (
                    <li key={rule} className="meta-line">
                      {rule}
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Persisted After-Action Review */}
            <form
              onSubmit={handleSaveAfterAction}
              style={{
                padding: '1.75rem',
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                maxWidth: '720px',
                display: 'grid',
                gap: '1rem',
              }}
            >
              <h3 className="subheading">After-action review (Principle VD-P019)</h3>
              <label style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
                What ran out first, what lingered, and one improvement for next time?
                <textarea
                  rows={3}
                  className="search-input"
                  style={{ height: 'auto', padding: '0.75rem' }}
                  value={afterActionNote}
                  onChange={(e) => setAfterActionNote(e.target.value)}
                  placeholder="Capture quantities, grill bottlenecks, and crowd favorites..."
                />
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: 'var(--text-sm)' }}>
                  Host stress score at arrival:
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={stressScore}
                    onChange={(e) => setStressScore(Number(e.target.value))}
                    style={{ accentColor: 'var(--accent)' }}
                  />
                  <strong className="tabular text-accent">{stressScore} / 5</strong>
                </label>
                <button type="submit" className="btn-secondary">
                  {reviewSaved ? 'Review saved' : 'Save after-action log'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
