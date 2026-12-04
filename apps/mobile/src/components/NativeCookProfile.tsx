import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { HostingClientError, type HostingClient, type ProfessionalApplication, type ProfessionalApplicationInput } from '@va-dunu/core';
import { AdaptiveButton, AdaptiveField, AdaptiveSectionHeader, AdaptiveStatus } from './NativePrimitives';
import { BRAND_FONTS, designFoundations as f, useVaDunuTheme } from '../theme/tokens';

type Form = { name: string; city: string; capacity: string; specialty: string; livefire: boolean; acknowledged: boolean };
const empty: Form = { name: '', city: '', capacity: '', specialty: '', livefire: false, acknowledged: false };
const copy = {
  submitted: ['Submitted for review', 'Your profile is not published. You can correct it before review.'],
  approved: ['Approved, not published', 'Publication requires a separate decision.'],
  published: ['Business profile published', 'Your listing can receive eligible enquiries.'],
  rejected: ['Application not approved', 'This application is closed. Contact the team about next steps.'],
  revoked: ['Business profile withdrawn', 'This listing cannot receive new enquiries. Existing enquiries are not cancelled.'],
} as const;

function fromApplication(a: ProfessionalApplication): Form {
  return { name: a.displayName, city: a.city, capacity: String(a.capacity), specialty: a.specialty, livefire: a.livefire, acknowledged: true };
}

function Check({ label, checked, disabled, onPress }: { label: string; checked: boolean; disabled: boolean; onPress: () => void }) {
  const t = useVaDunuTheme();
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked, disabled }} aria-checked={checked}
    {...(Platform.OS === 'web' ? {
      // RN Web synthesizes Space activation for buttons but not custom checkboxes.
      onKeyDown: (event: Parameters<NonNullable<ComponentProps<typeof Pressable>['onKeyDown']>>[0]) => {
        if (event.nativeEvent.key !== ' ') return;
        event.preventDefault();
        if (!disabled && !event.nativeEvent.repeat) onPress();
      },
    } : {})}
    disabled={disabled} onPress={onPress} style={{ minHeight: t.minTapHeight, flexDirection: 'row', alignItems: 'center', padding: f.space.sm, gap: f.space.sm, borderRadius: f.radius.md, backgroundColor: t.bgElevated, opacity: disabled ? 0.6 : 1 }}>
    <Text style={{ flexShrink: 0, color: t.textPrimary, fontFamily: BRAND_FONTS.bodySemiBold, fontSize: f.type.small }}>{checked ? '✓' : '□'}</Text>
    <Text style={{ flex: 1, color: t.textPrimary, fontFamily: BRAND_FONTS.bodyRegular, fontSize: f.type.body }}>{label}</Text>
  </Pressable>;
}

export function NativeCookProfile({ client }: { client: HostingClient }) {
  const t = useVaDunuTheme();
  const [application, setApplication] = useState<ProfessionalApplication | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [form, setForm] = useState<Form>(empty);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ payload: ProfessionalApplicationInput; version?: number } | null>(null);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(false);
  const lock = useRef(false);
  const change = <K extends keyof Form>(key: K, value: Form[K]) => setForm(previous => ({ ...previous, [key]: value }));

  // Keep private state mounted only within the live session. Ignore late
  // responses after sign-out/unmount; the client owns session invalidation.
  useEffect(() => {
    active.current = true;
    void refresh();
    return () => { active.current = false; };
  }, [client]);

  async function refresh() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try {
      const latest = await client.getApplication();
      if (!active.current) return;
      setApplication(latest); setLoaded(true);
      if (latest || needsRefresh) {
        setForm(latest ? fromApplication(latest) : empty);
        setEditing(false); setPending(null); setNeedsRefresh(false);
      }
      // If an uncertain submission is still absent, retain the exact payload.
    } catch {
      if (active.current) setError('Could not check your application. Try refreshing again.');
    } finally {
      lock.current = false;
      if (active.current) setBusy(false);
    }
  }

  async function save() {
    if (lock.current || !loaded || needsRefresh || (application && (!editing || application.status !== 'submitted'))) return;
    const capacity = /^\d{1,3}$/.test(form.capacity) ? Number(form.capacity) : NaN;
    if (!pending && (!form.name.trim() || !form.city.trim() || !form.specialty.trim() || !form.acknowledged || !(capacity >= 1 && capacity <= 500))) {
      setError('Enter your business name, city, specialty, and a capacity from 1 to 500. Confirm the review requirement.');
      return;
    }
    const mutation = pending ?? { version: application?.version, payload: {
      displayName: form.name.trim(), city: form.city.trim(), capacity, specialty: form.specialty.trim(),
      livefire: form.livefire, acknowledgesReview: true as const,
    } };
    lock.current = true; setBusy(true); setError('');
    try {
      const saved = mutation.version === undefined
        ? await client.applyProfessional(mutation.payload)
        : await client.editProfessional(mutation.version, mutation.payload);
      if (!active.current) return;
      setApplication(saved); setForm(fromApplication(saved)); setEditing(false); setPending(null);
    } catch (err) {
      if (!active.current) return;
      const status = err instanceof HostingClientError ? err.status : 0;
      if (status === 0 || status >= 500) {
        setPending(mutation);
        setError('The result is uncertain. Check the current status before changing or retrying your application.');
      } else {
        setPending(null);
        if (status === 409) {
          setNeedsRefresh(true);
          setError('The application changed. Refresh to see the latest version; this will discard any unsaved edits.');
        } else {
          setError(status === 400 ? 'Check your application details and try again.' : 'This application is unavailable.');
        }
      }
    } finally {
      lock.current = false;
      if (active.current) setBusy(false);
    }
  }

  const editable = !busy && !pending && !needsRefresh;
  const showingForm = loaded && (!application || editing);
  const state = application && copy[application.status];
  const ackLabel = 'I understand that identity, business, food safety, insurance, and service area must be reviewed.';

  return <View style={{ gap: f.space.md }}>
    <AdaptiveSectionHeader title="Business profile" description="Send your business details for review. Do not add identity numbers or documents. Nothing is published automatically." />
    {error ? <AdaptiveStatus title="Application needs attention" detail={error} tone="error" /> : null}
    <AdaptiveButton label={pending ? 'Check application status' : 'Refresh application status'} variant="secondary" disabled={busy} onPress={() => void refresh()} />
    {!loaded && busy ? <Text accessibilityLiveRegion="polite" style={{ color: t.textMuted, fontFamily: BRAND_FONTS.bodyRegular, fontSize: f.type.small }}>Loading application…</Text> : null}
    {application && !editing && state ? <>
      <AdaptiveStatus title={state[0]} detail={state[1]} />
      <Text style={{ color: t.textPrimary, fontFamily: BRAND_FONTS.bodySemiBold, fontSize: f.type.small }}>{application.displayName}</Text>
      <Text style={{ color: t.textPrimary, fontFamily: BRAND_FONTS.bodyRegular, fontSize: f.type.body }}>{application.city + ' · Up to ' + application.capacity + ' guests'}</Text>
      {application.status === 'submitted' ? <AdaptiveButton label="Edit application" variant="secondary" disabled={!editable}
        onPress={() => { setForm(fromApplication(application)); setEditing(true); setError(''); }} /> : null}
    </> : null}
    {showingForm ? <>
      <AdaptiveField label="Business / kitchen name" value={form.name} editable={editable} maxLength={100} onChangeText={x => change('name', x)} />
      <AdaptiveField label="Service city" value={form.city} editable={editable} maxLength={128} onChangeText={x => change('city', x)} />
      <AdaptiveField label="Maximum guests" value={form.capacity} editable={editable} maxLength={3} keyboardType="number-pad" onChangeText={x => change('capacity', x)} />
      <AdaptiveField label="Culinary specialty" value={form.specialty} editable={editable} maxLength={500} multiline onChangeText={x => change('specialty', x)} />
      <Check label="I offer live-fire or on-site cooking." checked={form.livefire} disabled={!editable} onPress={() => change('livefire', !form.livefire)} />
      <Check label={ackLabel} checked={form.acknowledged} disabled={!editable} onPress={() => change('acknowledged', !form.acknowledged)} />
      {!pending ? <AdaptiveButton label={editing ? 'Save changes for review' : 'Submit for review'} fullWidth loading={busy} disabled={needsRefresh} onPress={() => void save()} /> : null}
      {pending && pending.version === undefined ? <AdaptiveButton label="Retry same application" fullWidth loading={busy} onPress={() => void save()} /> : null}
      {editing ? <AdaptiveButton label="Back to application" variant="secondary" disabled={!editable}
        onPress={() => { setEditing(false); setError(''); }} /> : null}
    </> : null}
  </View>;
}
