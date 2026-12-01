import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChefHat,
  Flame,
  Printer,
  ShoppingBag,
  Timer,
  Volume2,
} from 'lucide-react';
import { RECIPE_BY_ID } from '../data/recipes';
import type { Recipe, ShoppingItem, TestKitchenEntry } from '../types/cookbook';
import {
  formatMinutesReadable,
  formatScaledAmount,
  speakPronunciation,
} from '../utils/formatters';

interface RecipeDetailViewProps {
  recipe: Recipe;
  onBack: () => void;
  onSelectRecipe: (id: string) => void;
  onLaunchCookMode: (recipe: Recipe, scale: number, unitSystem: 'us' | 'metric') => void;
  onStartTimer: (label: string, recipeTitle: string, minutes: number) => void;
  onAddItemsToMarket: (items: Omit<ShoppingItem, 'id' | 'checked'>[]) => void;
  savedTestRecord?: TestKitchenEntry;
  onSaveTestRecord: (entry: TestKitchenEntry) => void;
}

const SCALES = [0.5, 1, 2, 3];

export function RecipeDetailView({
  recipe,
  onBack,
  onSelectRecipe,
  onLaunchCookMode,
  onStartTimer,
  onAddItemsToMarket,
  savedTestRecord,
  onSaveTestRecord,
}: RecipeDetailViewProps) {
  const [scale, setScale] = useState(1);
  const [unitSystem, setUnitSystem] = useState<'us' | 'metric'>('us');
  const [expandedSubIdx, setExpandedSubIdx] = useState<number | null>(null);
  const [addedToMarket, setAddedToMarket] = useState(false);
  const [activeTab, setActiveTab] = useState<'failures' | 'storage' | 'research' | 'test'>('failures');

  // Test kitchen form state (Appendix A section 4)
  const [cookName, setCookName] = useState(savedTestRecord?.cookName || '');
  const [brandsUsed, setBrandsUsed] = useState(savedTestRecord?.brandsUsed || '');
  const [whatWorked, setWhatWorked] = useState(savedTestRecord?.whatWorked || '');
  const [whatChanged, setWhatChanged] = useState(savedTestRecord?.whatChanged || '');
  const [verdict, setVerdict] = useState<TestKitchenEntry['verdict']>(
    savedTestRecord?.verdict || 'Provisional Pass'
  );
  const [scores, setScores] = useState(
    savedTestRecord?.scores || {
      flavor: 5,
      texture: 5,
      appearance: 5,
      timing: 4,
      clarity: 5,
      hostingFit: 5,
    }
  );
  const [recordSavedToast, setRecordSavedToast] = useState(false);

  const scaledServings = useMemo(
    () => Math.max(1, Math.round(recipe.baseServings * scale)),
    [recipe.baseServings, scale]
  );

  const handleBundleMarketList = () => {
    const items: Omit<ShoppingItem, 'id' | 'checked'>[] = recipe.ingredients.map((ing) => ({
      name: ing.name,
      amountLabel:
        unitSystem === 'us'
          ? formatScaledAmount(ing.usAmount, ing.usUnit, scale)
          : formatScaledAmount(ing.metricAmount, ing.metricUnit, scale),
      marketSection: ing.marketSection,
      sourceLabel: `${recipe.title} (${scale}x)`,
    }));
    onAddItemsToMarket(items);
    setAddedToMarket(true);
    setTimeout(() => setAddedToMarket(false), 2200);
  };

  const handleSaveRecord = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveTestRecord({
      recipeId: recipe.id,
      date: new Date().toISOString().slice(0, 10),
      cookName: cookName.trim() || 'Home cook',
      brandsUsed: brandsUsed.trim(),
      scores,
      whatWorked: whatWorked.trim(),
      whatChanged: whatChanged.trim(),
      verdict,
    });
    setRecordSavedToast(true);
    setTimeout(() => setRecordSavedToast(false), 2500);
  };

  return (
    <main className="page-top-offset">
      <div className="container" style={{ paddingBottom: '5rem' }}>
        <div style={{ marginBottom: '1.5rem' }}>
          <button type="button" className="btn-secondary" onClick={onBack}>
            <ArrowLeft size={15} />
            Back to recipes
          </button>
        </div>

        {/* Editorial Recipe Hero Split */}
        <header className="recipe-detail-hero">
          <div>
            <div className="meta-line tabular" style={{ marginBottom: '0.5rem' }}>
              {recipe.id} · {recipe.family} · {recipe.regionLabel}
            </div>
            <h1
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontSize: 'clamp(2.25rem, 4.2vw, 3.6rem)',
                fontWeight: 500,
                lineHeight: 1.05,
                letterSpacing: '-0.03em',
              }}
            >
              {recipe.title}
            </h1>

            {recipe.localName && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '0.75rem',
                  marginTop: '0.75rem',
                }}
              >
                <span className="meta-line">
                  {recipe.language}: <strong>{recipe.localName}</strong>
                  {recipe.pronunciation ? ` (${recipe.pronunciation})` : ''}
                </span>
                {recipe.pronunciation && (
                  <button
                    type="button"
                    className="icon-control"
                    style={{ height: '32px', padding: '0 0.65rem' }}
                    onClick={() => speakPronunciation(recipe.localName || recipe.title)}
                    aria-label={`Hear pronunciation of ${recipe.localName}`}
                  >
                    <Volume2 size={14} />
                    Listen
                  </button>
                )}
              </div>
            )}

            <p className="prose" style={{ marginTop: '1.15rem', marginBottom: '1.5rem' }}>
              {recipe.promise}
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
              <button
                type="button"
                className="btn-primary"
                onClick={() => onLaunchCookMode(recipe, scale, unitSystem)}
              >
                <ChefHat size={18} />
                Launch cook mode
              </button>

              <button type="button" className="btn-secondary" onClick={handleBundleMarketList}>
                {addedToMarket ? <Check size={15} /> : <ShoppingBag size={15} />}
                {addedToMarket ? 'Added to market list' : 'Add ingredients to list'}
              </button>

              <button type="button" className="btn-secondary" onClick={() => window.print()}>
                <Printer size={15} />
                Print sheet
              </button>
            </div>
          </div>

          {recipe.featuredImage && (
            <div className="recipe-detail-media">
              <img src={recipe.featuredImage} alt={recipe.title} />
            </div>
          )}
        </header>

        {/* Practical Block */}
        <section className="recipe-specs-grid" aria-label="Recipe specifications">
          <div>
            <div className="spec-label">Yield ({scale}x)</div>
            <div className="spec-value">
              {scale === 1 ? recipe.yieldText : `${scaledServings} servings`}
            </div>
          </div>
          <div>
            <div className="spec-label">Active / total time</div>
            <div className="spec-value">
              {formatMinutesReadable(recipe.activeMinutes)} / {formatMinutesReadable(recipe.totalMinutes)}
            </div>
          </div>
          <div>
            <div className="spec-label">Heat and allergens</div>
            <div className="spec-value">
              {recipe.heat} · {recipe.allergens}
            </div>
          </div>
          <div>
            <div className="spec-label">Make ahead and status</div>
            <div className="spec-value">
              {savedTestRecord ? savedTestRecord.verdict : recipe.status}
            </div>
          </div>
        </section>

        {/* Identity Note */}
        <section style={{ paddingBlock: '1.75rem', borderBottom: '1px solid var(--border-subtle)' }}>
          <h2 className="subheading" style={{ marginBottom: '0.45rem' }}>
            Identity note
          </h2>
          <p className="prose-muted" style={{ margin: 0 }}>
            {recipe.identityNote}
          </p>
          {recipe.dependencies && recipe.dependencies.length > 0 && (
            <div className="meta-line" style={{ marginTop: '0.85rem' }}>
              Built with reusable Va Dunu foundations:{' '}
              {recipe.dependencies.map((depId, idx) => {
                const dep = RECIPE_BY_ID[depId];
                if (!dep) return null;
                return (
                  <span key={depId}>
                    {idx > 0 ? ', ' : ''}
                    <button
                      type="button"
                      onClick={() => onSelectRecipe(dep.id)}
                      style={{
                        border: 0,
                        background: 'transparent',
                        padding: 0,
                        color: 'var(--accent)',
                        textDecoration: 'underline',
                        fontSize: 'var(--text-sm)',
                      }}
                    >
                      {dep.id} {dep.title}
                    </button>
                  </span>
                );
              })}
            </div>
          )}
        </section>

        {/* Main Workbench: Ingredients + Timed Method */}
        <section className="recipe-workbench">
          {/* Ingredients Ledger */}
          <div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                marginBottom: '1rem',
              }}
            >
              <h2 className="section-heading" style={{ fontSize: '1.65rem' }}>
                Ingredients
              </h2>
              <div className="segmented-control" role="group" aria-label="Unit system">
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

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
              <span className="meta-line">Scale batch:</span>
              <div className="segmented-control" role="group" aria-label="Recipe batch multiplier">
                {SCALES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`segmented-option tabular ${scale === s ? 'active' : ''}`}
                    onClick={() => setScale(s)}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            </div>

            <ul className="ingredient-list">
              {recipe.ingredients.map((ing, idx) => {
                const qty =
                  unitSystem === 'us'
                    ? formatScaledAmount(ing.usAmount, ing.usUnit, scale)
                    : formatScaledAmount(ing.metricAmount, ing.metricUnit, scale);
                const isSubOpen = expandedSubIdx === idx;
                return (
                  <li key={ing.name} className="ingredient-row">
                    <div className="ingredient-main">
                      <span>
                        {ing.dependencyRecipeId && RECIPE_BY_ID[ing.dependencyRecipeId] ? (
                          <button
                            type="button"
                            onClick={() => onSelectRecipe(ing.dependencyRecipeId!)}
                            style={{
                              border: 0,
                              background: 'transparent',
                              padding: 0,
                              color: 'var(--accent)',
                              textDecoration: 'underline',
                              textAlign: 'left',
                            }}
                          >
                            {ing.name}
                          </button>
                        ) : (
                          ing.name
                        )}
                        {ing.optional ? ' (optional)' : ''}
                      </span>
                      <span className="ingredient-qty">{qty}</span>
                    </div>

                    {ing.prep && <div className="meta-line">{ing.prep}</div>}

                    {ing.substitution && (
                      <div>
                        <button
                          type="button"
                          onClick={() => setExpandedSubIdx(isSubOpen ? null : idx)}
                          style={{
                            border: 0,
                            background: 'transparent',
                            padding: '0.2rem 0',
                            color: 'var(--accent)',
                            fontSize: 'var(--text-sm)',
                            fontWeight: 500,
                          }}
                        >
                          {isSubOpen ? 'Hide diaspora substitutions' : 'View diaspora substitutions'}
                        </button>
                        {isSubOpen && (
                          <div
                            style={{
                              marginTop: '0.45rem',
                              paddingLeft: '0.85rem',
                              borderLeft: '2px solid var(--border-strong)',
                              fontSize: 'var(--text-sm)',
                              color: 'var(--text-muted)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '0.3rem',
                            }}
                          >
                            <div>
                              <strong>Preferred:</strong> {ing.substitution.preferred}
                            </div>
                            <div>
                              <strong>Acceptable:</strong> {ing.substitution.acceptable}
                            </div>
                            <div>
                              <strong>Emergency:</strong> {ing.substitution.emergency}
                            </div>
                            <div>
                              <strong>Consequence:</strong> {ing.substitution.impact}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            {recipe.downstreamUses && recipe.downstreamUses.length > 0 && (
              <div style={{ marginTop: '2.25rem' }}>
                <h3 className="subheading" style={{ marginBottom: '0.75rem' }}>
                  Starting downstream uses
                </h3>
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Dish</th>
                        <th>Starting amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recipe.downstreamUses.map((use) => (
                        <tr key={use.dish}>
                          <td>
                            <strong>{use.dish}</strong>
                            <div className="meta-line">{use.finish}</div>
                          </td>
                          <td className="tabular">{use.amount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Numbered Method + Sensory Checkpoints */}
          <div>
            <h2 className="section-heading" style={{ fontSize: '1.65rem', marginBottom: '0.4rem' }}>
              Method and sensory checkpoints
            </h2>
            <p className="meta-line" style={{ marginTop: 0 }}>
              Time is guidance; color, aroma, texture, and sound determine readiness.
            </p>

            <ol className="method-list">
              {recipe.method.map((step, idx) => (
                <li key={step.title} className="method-step">
                  <div className="step-header">
                    <h3 className="step-title">
                      {idx + 1}. {step.title}
                    </h3>
                    {step.timerMinutes && (
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ padding: '0.4rem 0.75rem' }}
                        onClick={() =>
                          onStartTimer(
                            step.timerLabel || step.title,
                            recipe.title,
                            step.timerMinutes!
                          )
                        }
                      >
                        <Timer size={14} />
                        Start {step.timerMinutes} min timer
                      </button>
                    )}
                  </div>
                  <p className="prose" style={{ margin: 0 }}>
                    {step.instruction}
                  </p>
                  {step.checkpoint && (
                    <div className="step-checkpoint">
                      <strong>Checkpoint:</strong> {step.checkpoint}
                    </div>
                  )}
                </li>
              ))}
            </ol>

            {/* Overall Success Checkpoints */}
            <div
              style={{
                marginTop: '2rem',
                padding: '1.5rem',
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
              }}
            >
              <h3 className="subheading" style={{ marginBottom: '0.75rem', color: 'var(--accent)' }}>
                Success checkpoints
              </h3>
              <ul style={{ margin: 0, paddingLeft: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {recipe.checkpoints.map((cp) => (
                  <li key={cp} className="prose">
                    {cp}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Operations, Rescue, Attribution & Live Test Kitchen Record */}
        <section style={{ marginTop: '3.5rem', paddingTop: '2rem', borderTop: '1px solid var(--border-subtle)' }}>
          <div className="tab-strip" role="tablist" aria-label="Recipe operations and records">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'failures'}
              className={`tab-item ${activeTab === 'failures' ? 'active' : ''}`}
              onClick={() => setActiveTab('failures')}
            >
              Failure modes and rescue
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'storage'}
              className={`tab-item ${activeTab === 'storage' ? 'active' : ''}`}
              onClick={() => setActiveTab('storage')}
            >
              Safety, holding, and pairings
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'research'}
              className={`tab-item ${activeTab === 'research' ? 'active' : ''}`}
              onClick={() => setActiveTab('research')}
            >
              Research and attribution
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'test'}
              className={`tab-item ${activeTab === 'test' ? 'active' : ''}`}
              onClick={() => setActiveTab('test')}
            >
              Test kitchen log
            </button>
          </div>

          {activeTab === 'failures' && (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>If this happens</th>
                    <th>Likely cause</th>
                    <th>How to rescue</th>
                  </tr>
                </thead>
                <tbody>
                  {recipe.failureModes.map((fm) => (
                    <tr key={fm.failure}>
                      <td>
                        <strong>{fm.failure}</strong>
                      </td>
                      <td>{fm.cause}</td>
                      <td>{fm.countermeasure}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'storage' && (
            <div style={{ display: 'grid', gap: '1.75rem', maxWidth: '780px' }}>
              <div>
                <h3 className="subheading" style={{ marginBottom: '0.45rem' }}>
                  Make-ahead and conservative food safety
                </h3>
                <p className="prose" style={{ margin: 0 }}>
                  {recipe.holdingAndStorage}
                </p>
                <p className="meta-line" style={{ marginTop: '0.65rem' }}>
                  Make-ahead window: {recipe.makeAhead}
                  {recipe.liveFire ? ' · Live-fire protocol active (one fire hero per gathering).' : ''}
                </p>
              </div>

              {recipe.pairings && recipe.pairings.length > 0 && (
                <div>
                  <h3 className="subheading" style={{ marginBottom: '0.6rem' }}>
                    Recommended Ghana table pairings
                  </h3>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                    {recipe.pairings.map((pairId) => {
                      const paired = RECIPE_BY_ID[pairId];
                      if (!paired) return null;
                      return (
                        <button
                          key={pairId}
                          type="button"
                          className="btn-secondary"
                          onClick={() => onSelectRecipe(paired.id)}
                        >
                          {paired.liveFire && <Flame size={14} className="text-fire" />}
                          {paired.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'research' && (
            <div style={{ display: 'grid', gap: '1.25rem', maxWidth: '780px' }}>
              <div>
                <h3 className="subheading">Areas of agreement</h3>
                <p className="prose-muted" style={{ marginTop: '0.3rem' }}>
                  {recipe.research.agreement}
                </p>
              </div>
              <div>
                <h3 className="subheading">Areas of legitimate household variation</h3>
                <p className="prose-muted" style={{ marginTop: '0.3rem' }}>
                  {recipe.research.variations}
                </p>
              </div>
              <div>
                <h3 className="subheading">Va Dunu choice and rationale</h3>
                <p className="prose-muted" style={{ marginTop: '0.3rem' }}>
                  {recipe.research.vaDunuChoice}
                </p>
              </div>
              <div className="meta-line">
                Sources reviewed: {recipe.research.sources.join(', ')}
              </div>
            </div>
          )}

          {activeTab === 'test' && (
            <form onSubmit={handleSaveRecord} style={{ maxWidth: '720px', display: 'grid', gap: '1.25rem' }}>
              <p className="prose-muted" style={{ margin: 0 }}>
                Record what worked, ingredient brands, and adjustments from your kitchen. Saved
                privately in your browser so your household builds its own locked edition.
              </p>

              {recipe.testQuestions && recipe.testQuestions.length > 0 && (
                <div
                  style={{
                    padding: '1.15rem 1.25rem',
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-sm)',
                  }}
                >
                  <div className="subheading" style={{ marginBottom: '0.45rem' }}>
                    Manuscript Test 1 questions
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                    {recipe.testQuestions.map((q) => (
                      <li key={q} className="meta-line" style={{ marginBottom: '0.25rem' }}>
                        {q}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                <label style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
                  Cook name
                  <input
                    type="text"
                    className="search-input"
                    style={{ paddingLeft: '0.85rem' }}
                    value={cookName}
                    onChange={(e) => setCookName(e.target.value)}
                    placeholder="e.g., Selasi or Family Test 1"
                  />
                </label>
                <label style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
                  Ingredient brands / rice variety
                  <input
                    type="text"
                    className="search-input"
                    style={{ paddingLeft: '0.85rem' }}
                    value={brandsUsed}
                    onChange={(e) => setBrandsUsed(e.target.value)}
                    placeholder="e.g., Royal Golden Sella, Nkulenu"
                  />
                </label>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem' }}>
                {(
                  [
                    ['flavor', 'Flavor'],
                    ['texture', 'Texture'],
                    ['appearance', 'Appearance'],
                    ['timing', 'Timing'],
                    ['clarity', 'Clarity'],
                    ['hostingFit', 'Hosting fit'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
                    <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>{label}</span>
                      <strong className="tabular text-accent">{scores[key]} / 5</strong>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      value={scores[key]}
                      onChange={(e) =>
                        setScores((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                      }
                      style={{ accentColor: 'var(--accent)' }}
                    />
                  </label>
                ))}
              </div>

              <label style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
                What worked as written?
                <textarea
                  rows={2}
                  className="search-input"
                  style={{ height: 'auto', padding: '0.75rem' }}
                  value={whatWorked}
                  onChange={(e) => setWhatWorked(e.target.value)}
                />
              </label>

              <label style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
                What changed for your household?
                <textarea
                  rows={2}
                  className="search-input"
                  style={{ height: 'auto', padding: '0.75rem' }}
                  value={whatChanged}
                  onChange={(e) => setWhatChanged(e.target.value)}
                />
              </label>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
                <div className="segmented-control" role="group" aria-label="Test verdict">
                  {(['Retest', 'Provisional Pass', 'Family Locked'] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      className={`segmented-option ${verdict === v ? 'active' : ''}`}
                      onClick={() => setVerdict(v)}
                    >
                      {v}
                    </button>
                  ))}
                </div>

                <button type="submit" className="btn-primary">
                  {recordSavedToast ? 'Record saved' : 'Save test kitchen record'}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
