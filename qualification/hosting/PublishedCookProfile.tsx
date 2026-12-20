import { useCallback, useEffect, useRef, useState } from 'react';

type Fields = { displayName: string; city: string; capacity: number; livefire: boolean };
type Record = { listing: (Fields & { id: string }) | null; revision: number; amendment: { proposed: Fields; status: 'submitted' | 'approved' | 'rejected' | 'withdrawn' | 'published' } | null };
type AmendmentMutation = { type: 'submit'; expectedRevision: number; fields: Fields } | { type: 'withdraw'; expectedRevision: number };
const statusLabel = { submitted: 'Change submitted for review', approved: 'Change approved, not published', rejected: 'Change not approved', withdrawn: 'Proposed change withdrawn', published: 'Published profile updated' };
const empty = { displayName: '', city: '', capacity: 20, livefire: false };

export function PublishedCookProfile() {
  const [record, setRecord] = useState<Record | null>(null);
  const [form, setForm] = useState<Fields>(empty);
  const [busy, setBusy] = useState(false);
  const [refreshRequired, requireRefresh] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const live = useRef(false);
  const run = useCallback(async (mutation?: AmendmentMutation) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try {
      const reply = await fetch('/api/hosting/v1/professional/amendment', {
        method: mutation ? 'POST' : 'GET', cache: 'no-store', redirect: 'error',
        headers: { Authorization: 'Bearer fixture-cook', ...(mutation ? { 'Content-Type': 'application/json' } : {}) },
        ...(mutation ? { body: JSON.stringify(mutation) } : {}),
      });
      if (!live.current) return;
      if (!reply.ok) {
        if (reply.status === 401 || reply.status === 403) { setRecord(null); setForm(empty); }
        if (mutation) requireRefresh(true);
        throw new Error(mutation ? 'Change not confirmed. Refresh status before trying again.' : 'Could not load the synthetic profile.');
      }
      const next: Record = await reply.json();
      if (!live.current) return;
      setRecord(next); requireRefresh(false);
      if (next.listing) {
        const { displayName, city, capacity, livefire } = next.listing;
        setForm({ displayName, city, capacity, livefire });
      }
    } catch (err) {
      if (!live.current) return;
      if (mutation) requireRefresh(true);
      setError(err instanceof Error ? err.message : 'Profile unavailable.');
    } finally {
      lock.current = false;
      if (live.current) setBusy(false);
    }
  }, []);
  useEffect(() => {
    live.current = true;
    queueMicrotask(() => { if (live.current) void run(); });
    return () => { live.current = false; };
  }, [run]);
  const mutate = (type: 'submit' | 'withdraw') => {
    if (!record || refreshRequired) return;
    void run(type === 'submit' ? { type, expectedRevision: record.revision, fields: form } : { type, expectedRevision: record.revision });
  };
  const pending = record?.amendment?.status === 'submitted' || record?.amendment?.status === 'approved';
  return <section style={{maxWidth:680,margin:'auto',display:'grid',gap:16}}>
    <h1>Update a published cook profile</h1>
    <p>Changes are reviewed separately. Your current listing stays visible until an operator publishes the approved change.</p>
    {error && <p role="alert">{error}</p>}
    <button type="button" disabled={busy} onClick={()=>void run()}>Refresh change status</button>
    {busy && <p role="status">Checking profile…</p>}
    {record?.listing ? <section aria-label="What hosts see">
      <h2>What hosts see</h2>
      <p>{record.listing.displayName}</p><p>{record.listing.city} · Up to {record.listing.capacity} guests</p>
    </section> : record && <p>This profile is not publicly listed.</p>}
    {record?.amendment && <section aria-label="Change status">
      <h2>{statusLabel[record.amendment.status]}</h2>
      <p>{record.amendment.proposed.displayName} · {record.amendment.proposed.city} · Up to {record.amendment.proposed.capacity} guests</p>
      {pending && record.listing && <button type="button" disabled={busy||refreshRequired} onClick={()=>mutate('withdraw')}>Withdraw proposed change</button>}
    </section>}
    {record?.listing && !pending && <form onSubmit={e=>{e.preventDefault();mutate('submit');}} style={{display:'grid',gap:12}}>
      <label>Business / kitchen name <input required maxLength={100} disabled={busy||refreshRequired} value={form.displayName} onChange={e=>setForm({...form,displayName:e.target.value})}/></label>
      <label>Service city <input required maxLength={128} disabled={busy||refreshRequired} value={form.city} onChange={e=>setForm({...form,city:e.target.value})}/></label>
      <label>Maximum guests <input required type="number" min={1} max={500} disabled={busy||refreshRequired} value={form.capacity} onChange={e=>setForm({...form,capacity:Number(e.target.value)})}/></label>
      <label><input type="checkbox" disabled={busy||refreshRequired} checked={form.livefire} onChange={e=>setForm({...form,livefire:e.target.checked})}/> Live-fire or on-site cooking</label>
      <button disabled={busy||refreshRequired}>Send change for review</button>
    </form>}
  </section>;
}
