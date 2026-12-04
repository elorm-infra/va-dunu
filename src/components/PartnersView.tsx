import { useMemo,useState } from 'react';
import { HostingPilot,getHostingPilotConfig } from './hosting/HostingPilot';
import { GLOBAL_HUBS } from '../data/commerce';
import { HOSTING_PLAYBOOKS } from '../data/playbooks';
import type { CartItem, GlobalHub, GlobalHubId, ShoppingItem } from '../types/cookbook';
import { CHEF_STUDIO_CAPABILITIES, HOSTING_SERVICES, hostingBriefSummary, hostingMenu, hostingSampleCities, hostingSamples, type HostingBrief, type HostingService } from '../../packages/core/src/hosting/preview';

export type PartnerStudioTab = 'bookings' | 'wholesale' | 'kits' | 'kitchens' | 'tiers';
interface PartnersViewProps {
  hub: GlobalHub;
  initialAudienceMode?: 'host' | 'studio';
  initialStudioTab?: PartnerStudioTab;
  initialChefId?: string;
  orderRefreshNonce?: number;
  onChangeHub: (hubId: GlobalHubId) => void;
  onSelectRecipe: (id: string) => void;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onAddItemsToMarket: (items: Omit<ShoppingItem, 'id' | 'checked'>[]) => void;
}

export function PartnersView({ hub, initialAudienceMode = 'host', onChangeHub, onSelectRecipe }: PartnersViewProps) {
  const pilotConfig=useMemo(getHostingPilotConfig,[]);
  const [pilotRole,setPilotRole]=useState<'host'|'cook'|'applicant'|null>(null);
  const [city, setCity] = useState('');
  const [guests, setGuests] = useState(12);
  const [date, setDate] = useState('');
  const [menuId, setMenuId] = useState(HOSTING_PLAYBOOKS[0].id);
  const [service, setService] = useState<HostingService>('dropoff');
  const [plantForward, setPlantForward] = useState(false);
  const [showPlan, setShowPlan] = useState(false);
  const brief: HostingBrief = { hubId: hub.id, city, guests, date, menuId, service, plantForward };
  const carryPlan = import.meta.env.VITE_VA_DUNU_STAGING_PLANNING_MENU === 'true' && service !== 'cook';
  const menu = hostingMenu(menuId);
  const matches = hostingSamples(brief);
  const card = { border: '1px solid var(--border-subtle, #d5dbd3)', borderRadius: '16px', padding: '1.25rem', minWidth: 0 };
  const columns = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: '1rem' };
  if (pilotRole&&pilotConfig) return <HostingPilot key={pilotRole} config={pilotConfig} role={pilotRole} initialBrief={pilotRole === 'host' && carryPlan ? brief : undefined} onClose={()=>setPilotRole(null)}/>;
  if (initialAudienceMode === 'studio') return (
    <main className="page-top-offset"><div className="container" style={{ paddingBottom: '4rem' }}>
      <a href="#/partners">← Back to Hosting</a>
      <h1 className="section-heading">Chef Studio</h1>
      <p className="section-intro">Build a thriving culinary business with Va Dunu.</p>
      <p role="status">Professional access requires an invitation and verified business account.</p>
      {pilotConfig&&<div style={{display:"flex",gap:12,flexWrap:"wrap"}}><button className="btn-primary" onClick={()=>setPilotRole("cook")}>Invited cook sign in</button><button className="btn-secondary" onClick={()=>setPilotRole("applicant")}>Invited applicant sign in</button></div>}
      <div style={columns}>{CHEF_STUDIO_CAPABILITIES.map(item => <article key={item.title} style={card}><h2 style={{fontSize:'1.15rem'}}>{item.title}</h2><p>{item.description}</p></article>)}</div>
    </div></main>
  );
  return (
    <main className="page-top-offset">
      <div className="container" style={{ paddingBottom: '4rem', display: 'grid', gap: '1.5rem' }}>
        <header style={{ background: '#0D241C', color: '#F6F6F2', padding: 'clamp(1.5rem, 4vw, 3rem)', borderRadius: 22 }}>
          <p style={{ color: '#F39A82', fontWeight: 700, letterSpacing: '0.08em' }}>VA DUNU HOSTING</p>
          <h1 style={{ fontSize: 'clamp(2rem, 5vw, 3.5rem)', margin: '0.4rem 0' }}>Good food. Great company.</h1>
          <p style={{ maxWidth: 560 }}>From a family celebration to a backyard feast, plan a Ghanaian gathering that feels like home.</p>
          <p style={{ fontSize: '0.9rem', color: '#D5DFD5' }}>Planning preview · Example menus and cooks. Bookings are not open yet.</p>
          {pilotConfig&&<button type="button" className="btn-primary" onClick={()=>setPilotRole("host")}>Invited host sign in</button>}
        </header>
        <section style={card} aria-labelledby="hosting-plan"><h2 id="hosting-plan">1. Tell us about your gathering</h2>
          <div style={columns}>
            <label className="planner-field">Region<select className="input-control" value={hub.id} onChange={e => {onChangeHub(e.target.value as GlobalHubId); setCity('');}}>{GLOBAL_HUBS.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
            <label className="planner-field">City<select className="input-control" value={city} onChange={e => setCity(e.target.value)}><option value="">Choose a city</option>{hostingSampleCities(hub.id).map(c => <option key={c}>{c}</option>)}</select></label>
            <label className="planner-field">Guests<input className="input-control" type="number" min={1} max={500} value={guests} onChange={e => setGuests(Math.max(1, Math.min(500, Math.trunc(Number(e.target.value) || 1))))}/></label>
            <label className="planner-field">Date (optional)<input className="input-control" type="date" value={date} onChange={e => setDate(e.target.value)}/></label>
          </div>
          <h3>How would you like to host?</h3>
          <div style={columns}>{HOSTING_SERVICES.map(s => <button type="button" key={s.id} aria-pressed={service === s.id} onClick={() => setService(s.id)} className={service === s.id ? 'btn-primary' : 'btn-secondary'} style={{ display: 'grid', gap: 6, textAlign: 'left', padding: 14 }}><strong>{s.label}</strong><span>{s.description}</span></button>)}</div>
          <label style={{display:'flex',gap:8,marginTop:16}}><input type="checkbox" checked={plantForward} onChange={e => setPlantForward(e.target.checked)}/> Include plant-forward options</label>
        </section>
        <section style={card}><h2>2. Set your table</h2><div style={columns}>{HOSTING_PLAYBOOKS.map(p => <button type="button" key={p.id} aria-pressed={menuId === p.id} onClick={() => setMenuId(p.id)} className={menuId === p.id ? 'btn-primary' : 'btn-secondary'} style={{display:'grid',gap:8,textAlign:'left',overflow:'hidden',padding:8}}><img src={p.image} alt="" loading="lazy" style={{width:'100%',height:118,objectFit:'cover',borderRadius:9}}/><strong>{p.title}</strong><span>{p.guestRange.join('–')} guests suggested</span></button>)}</div>
          {menu && <div style={{marginTop:16}}><h3>{menu.title}</h3>{(guests < menu.guestRange[0] || guests > menu.guestRange[1]) && <p>Adjust this menu for your guest count before cooking.</p>}<ul>{menu.dishes.map((d,i) => <li key={i}>{d.recipeId ? <button type="button" className="nav-link" onClick={() => onSelectRecipe(d.recipeId!)}>{d.name}</button> : d.name}</li>)}</ul></div>}
        </section>
        {service !== 'cook' && <section style={card}><h2>3. Explore what a cook could offer</h2><p>Illustrative profiles only. Availability, pricing and credentials are not verified.</p><div style={columns}>{matches.map(p => <article key={p.id} style={card}><img src={p.image} alt="" loading="lazy" style={{width:'100%',height:140,objectFit:'cover',borderRadius:10}}/><p>Example profile · {p.city}</p><h3>{p.kitchenName}</h3><p>{p.dishes.join(' · ')}</p><p>Example capacity: {p.capacity} guests</p></article>)}</div>{matches.length === 0 && <p>{city ? 'No example profiles match these preferences. Change your service, city or guest count to explore.' : 'Choose a city to explore example profiles.'}</p>}</section>}
        <section style={card}><h2>Your gathering plan</h2><p>Keep a planning brief for your own use. Nothing is sent to a cook and no booking is made.</p><button className="btn-primary" type="button" onClick={() => setShowPlan(v => !v)}>{showPlan ? 'Hide plan' : 'View my plan'}</button>{showPlan && <textarea aria-label="Gathering plan" readOnly rows={12} className="input-control" style={{width:'100%',marginTop:12}} value={hostingBriefSummary(brief)}/>}
          {pilotConfig && carryPlan && <p><button type="button" className="btn-secondary" onClick={()=>setPilotRole('host')}>Review this plan in invited Hosting</button></p>}
        </section>
        <aside style={card}><h2>Cook professionally?</h2><p>Discover how Chef Studio will help independent cooks grow their business.</p><a href="#/partners/studio" className="btn-secondary">Explore Chef Studio</a></aside>
      </div>
    </main>
  );
}
