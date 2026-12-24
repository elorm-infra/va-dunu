import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps } from 'react';
import { Platform, Pressable, View } from 'react-native';
import {
  classifyOnboardingStatusError,
  createOnboardingController,
  type HostingClient,
  type ProfessionalApplication,
} from '@va-dunu/core';
import { AdaptiveButton, AdaptiveField, AdaptiveSectionHeader, AdaptiveStatus, VaText } from './NativePrimitives';
import { designFoundations as f, useVaDunuTheme } from '../theme/tokens';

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
  const webProps: Record<string, unknown> = Platform.OS === 'web' ? {
    // RN Web ~0.21 omits DOM aria-checked from accessibilityState and does not synthesize Space activation for custom checkboxes.
    accessibilityChecked: checked,
    onKeyDown: (event: Parameters<NonNullable<ComponentProps<typeof Pressable>['onKeyDown']>>[0]) => {
      if (event.nativeEvent.key !== ' ') return;
      event.preventDefault();
      if (!disabled && !event.nativeEvent.repeat) onPress();
    },
  } : {};
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked, disabled }}
    {...webProps}
    disabled={disabled} onPress={onPress} style={{ minHeight: t.minTapHeight, flexDirection: 'row', alignItems: 'center', padding: f.space.sm, gap: f.space.sm, borderRadius: f.radius.md, backgroundColor: t.surfaceTinted, opacity: disabled ? 0.6 : 1 }}>
    <VaText role="label" tone="primary" style={{ flexShrink: 0 }}>{checked ? '✓' : '□'}</VaText>
    <VaText role="body" tone="primary" style={{ flex: 1 }}>{label}</VaText>
  </Pressable>;
}

export function NativeCookProfile({ client }: { client: HostingClient }) {
  const [form, setForm] = useState<Form>(empty);
  const onSyncRef = useRef((latest: ProfessionalApplication | null) => {
    setForm(latest ? fromApplication(latest) : empty);
  });
  onSyncRef.current = (latest: ProfessionalApplication | null) => {
    setForm(latest ? fromApplication(latest) : empty);
  };
  const controller = useMemo(
    () =>
      createOnboardingController({
        client,
        classifySubmitError: classifyOnboardingStatusError,
        refreshErrorMessage: 'Could not check your application. Try refreshing again.',
        onApplicationSync: latest => onSyncRef.current(latest),
      }),
    [client],
  );
  const { application, loaded, editing, busy, pending, needsRefresh, error } = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
  );
  const change = <K extends keyof Form>(key: K, value: Form[K]) => setForm(previous => ({ ...previous, [key]: value }));

  // Keep private state mounted only within the live session. Ignore late
  // responses after sign-out/unmount; the client owns session invalidation.
  useEffect(() => {
    controller.activate();
    void controller.refresh();
    return () => controller.dispose();
  }, [controller]);

  function save() {
    if (busy || !loaded || needsRefresh || (application && (!editing || application.status !== 'submitted'))) return;
    if (pending) {
      void controller.submit(pending.payload);
      return;
    }
    const capacity = /^\d{1,3}$/.test(form.capacity) ? Number(form.capacity) : NaN;
    if (!form.name.trim() || !form.city.trim() || !form.specialty.trim() || !form.acknowledged || !(capacity >= 1 && capacity <= 500)) {
      controller.setError('Enter your business name, city, specialty, and a capacity from 1 to 500. Confirm the review requirement.');
      return;
    }
    void controller.submit({
      displayName: form.name.trim(),
      city: form.city.trim(),
      capacity,
      specialty: form.specialty.trim(),
      livefire: form.livefire,
      acknowledgesReview: true,
    });
  }

  const editable = !busy && !pending && !needsRefresh;
  const showingForm = loaded && (!application || editing);
  const state = application && copy[application.status];
  const ackLabel = 'I understand that identity, business, food safety, insurance, and service area must be reviewed.';

  return <View style={{ gap: f.space.md }}>
    <AdaptiveSectionHeader title="Business profile" description="Send your business details for review. Do not add identity numbers or documents. Nothing is published automatically." />
    {error ? <AdaptiveStatus title="Application needs attention" detail={error} tone="error" /> : null}
    <AdaptiveButton label={pending ? 'Check application status' : 'Refresh application status'} variant="secondary" disabled={busy} onPress={() => void controller.refresh()} />
    {!loaded && busy ? <VaText role="small" accessibilityLiveRegion="polite">Loading application…</VaText> : null}
    {application && !editing && state ? <>
      <AdaptiveStatus title={state[0]} detail={state[1]} />
      <VaText role="label">{application.displayName}</VaText>
      <VaText role="body">{application.city + ' · Up to ' + application.capacity + ' guests'}</VaText>
      {application.status === 'submitted' ? <AdaptiveButton label="Edit application" variant="secondary" disabled={!editable}
        onPress={() => { const current = controller.startEdit(); if (current) setForm(fromApplication(current)); }} /> : null}
    </> : null}
    {showingForm ? <>
      <AdaptiveField label="Business / kitchen name" value={form.name} editable={editable} maxLength={100} onChangeText={x => change('name', x)} />
      <AdaptiveField label="Service city" value={form.city} editable={editable} maxLength={128} onChangeText={x => change('city', x)} />
      <AdaptiveField label="Maximum guests" value={form.capacity} editable={editable} maxLength={3} keyboardType="number-pad" onChangeText={x => change('capacity', x)} />
      <AdaptiveField label="Culinary specialty" value={form.specialty} editable={editable} maxLength={500} multiline onChangeText={x => change('specialty', x)} />
      <Check label="I offer live-fire or on-site cooking." checked={form.livefire} disabled={!editable} onPress={() => change('livefire', !form.livefire)} />
      <Check label={ackLabel} checked={form.acknowledged} disabled={!editable} onPress={() => change('acknowledged', !form.acknowledged)} />
      {!pending ? <AdaptiveButton label={editing ? 'Save changes for review' : 'Submit for review'} fullWidth loading={busy} disabled={needsRefresh} onPress={save} /> : null}
      {pending && pending.version === undefined ? <AdaptiveButton label="Retry same application" fullWidth loading={busy} onPress={save} /> : null}
      {editing ? <AdaptiveButton label="Back to application" variant="secondary" disabled={!editable}
        onPress={() => controller.cancelEdit()} /> : null}
    </> : null}
  </View>;
}
