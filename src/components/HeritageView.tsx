import {
  KIDS_KITCHEN_ROLES,
  VA_DUNU_COMPASS,
  VA_DUNU_PRINCIPLES,
} from '../data/principles';

interface HeritageViewProps {
  onExploreRecipes: () => void;
}

export function HeritageView({ onExploreRecipes }: HeritageViewProps) {
  return (
    <main className="page-top-offset">
      <div className="container" style={{ paddingBottom: '5rem' }}>
        <section className="heritage-split" aria-labelledby="heritage-heading">
          <div className="cover-frame">
            <img
              src="./images/va-dunu-cover.png"
              alt="Va Dunu: The Ghana Table Edition One cover by the Addae-Nuku Family"
            />
          </div>

          <div style={{ display: 'grid', gap: '1.5rem' }}>
            <div>
              <h1
                id="heritage-heading"
                className="section-heading"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.3rem)' }}
              >
                For Selasi and Seyram, and every table that gathers
              </h1>
              <p className="prose" style={{ marginTop: '1.25rem' }}>
                May these pages help you remember the tastes, aromas, and rhythms of home. More
                importantly, may they teach you that feeding people is one of the simplest ways to
                practice love, service, and belonging.
              </p>
              <p className="prose-muted">
                This book is not a museum. It is meant to live in the kitchen: marked, corrected,
                splashed, shared, and carried forward. In many Ghanaian homes, the meaningful
                question is not whether a visitor is hungry; it is whether the visitor has eaten. A
                pot is made a little larger because another person may arrive. The best piece of
                fish is quietly offered to a guest. Conversation continues after the plates are
                empty.
              </p>
              <p className="prose-muted">
                Va Dunu is the Addae-Nuku family’s contribution to that living tradition, shaped in
                a Maryland kitchen with international market staples, honest substitutions, a
                pressure cooker, an oven, and a backyard grill, now opened as an interactive cooking
                system for kitchens across the world.
              </p>
            </div>

            <blockquote className="command-quote" style={{ margin: 0 }}>
              Cook with intention. Serve with generosity. Gather often.
            </blockquote>

            {/* The Va Dunu Compass */}
            <div style={{ paddingTop: '0.5rem' }}>
              <h2 className="subheading" style={{ fontSize: '1.2rem', marginBottom: '0.85rem', color: 'var(--accent)' }}>
                The Va Dunu compass
              </h2>
              <div className="principles-grid" style={{ gap: '1.25rem 2rem' }}>
                {VA_DUNU_COMPASS.map((item) => (
                  <div key={item.question} className="principle-item">
                    <div className="subheading">{item.question}</div>
                    <p className="meta-line" style={{ marginTop: '0.25rem', marginBottom: 0 }}>
                      {item.answer}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Twenty Va Dunu Principles */}
        <section style={{ marginTop: '5rem', paddingTop: '3rem', borderTop: '1px solid var(--border-subtle)' }}>
          <div className="section-header">
            <div>
              <h2 className="section-heading">Twenty Va Dunu principles</h2>
              <p className="section-intro">
                The operating discipline behind generous, repeatable Ghanaian hospitality.
              </p>
            </div>
          </div>

          <div className="principles-grid">
            {VA_DUNU_PRINCIPLES.map((p) => (
              <div key={p.id} className="principle-item">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '1rem' }}>
                  <h3 className="subheading">{p.title}</h3>
                  <span className="recipe-row-id">{p.id}</span>
                </div>
                <p className="meta-line" style={{ marginTop: '0.35rem', marginBottom: 0 }}>
                  {p.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Pass It On: Cooking With Children & Note to the Next Cook */}
        <section
          style={{
            marginTop: '4.5rem',
            paddingTop: '3rem',
            borderTop: '1px solid var(--border-subtle)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: '3rem',
          }}
        >
          <div>
            <h2 className="section-heading" style={{ fontSize: '1.75rem', marginBottom: '0.75rem' }}>
              Cooking with children
            </h2>
            <p className="prose-muted">
              Children do not need to wait until they can manage the entire meal. Give younger cooks
              defined, real ownership so competence grows without anxiety.
            </p>
            <div style={{ display: 'grid', gap: '1rem', marginTop: '1.25rem' }}>
              {KIDS_KITCHEN_ROLES.map((item) => (
                <div key={item.stage} style={{ paddingTop: '0.85rem', borderTop: '1px solid var(--border-subtle)' }}>
                  <div className="subheading text-accent">{item.stage}</div>
                  <p className="meta-line" style={{ marginTop: '0.25rem', marginBottom: 0 }}>
                    {item.roles}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2 className="section-heading" style={{ fontSize: '1.75rem', marginBottom: '0.75rem' }}>
              A note to the next cook
            </h2>
            <p className="prose">
              Family recipes often arrive as gestures rather than numbers: a handful, enough water,
              fry until ready. Preserve the gesture, then record the measured starting point, the
              visual cue, and the adjustment range. Do not erase disagreement between cooks; label
              the versions honestly.
            </p>
            <p className="prose-muted">
              Keep what works. Record what changes inside the Test Kitchen Log. Protect the defining
              character of the food. Add your own table to the story.
            </p>
            <div style={{ marginTop: '1.5rem' }}>
              <button type="button" className="btn-primary" onClick={onExploreRecipes}>
                Return to the kitchen
              </button>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
