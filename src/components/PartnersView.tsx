import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Globe,
  Heart,
  Leaf,
  MapPin,
  Package,
  QrCode,
  Repeat,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Thermometer,
  Truck,
  Users,
} from 'lucide-react';
import { formatHubPrice, GLOBAL_HUBS } from '../data/commerce';
import {
  BRANDED_FRESHNESS_KITS,
  CERTIFIED_PARTNERS,
  COMMISSARY_KITCHENS,
  LIVE_DISPATCH_ORDERS,
  PARTNER_TIERS,
  WHOLESALE_BULK_CATALOG,
} from '../data/partners';
import { HOSTING_PLAYBOOKS } from '../data/playbooks';
import { ALL_RECIPES, RECIPE_BY_ID } from '../data/recipes';
import {
  advanceDispatchOrderStage,
  fetchDispatchQueue,
  loadLocalChefReviews,
  submitChefReview,
  submitCommissaryReservation,
  submitHostBooking,
  submitPartnerApplication,
  type CommissaryReservationConfirmation,
  type HostBookingConfirmation,
  type SubmittedChefReview,
} from '../services/api';
import type {
  BrandedFreshnessKit,
  CartItem,
  CertifiedPartner,
  CommissaryKitchen,
  GlobalHub,
  GlobalHubId,
  PartnerDispatchOrder,
  ShoppingItem,
  WholesaleBulkItem,
} from '../types/cookbook';
import { formatClockFromOffset, formatScaledAmount } from '../utils/formatters';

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

const SAVED_CHEFS_KEY = 'va-dunu-v8-saved-chefs';

function getDefaultEventDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 14);
  return date.toISOString().slice(0, 10);
}

function loadSavedChefIds(): string[] {
  try {
    const raw = localStorage.getItem(SAVED_CHEFS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function PartnersView({
  hub,
  initialAudienceMode = 'host',
  initialStudioTab = 'bookings',
  initialChefId,
  orderRefreshNonce = 0,
  onChangeHub,
  onSelectRecipe,
  onAddToCart,
  onAddItemsToMarket,
}: PartnersViewProps) {
  const initialChefMatch = initialChefId
    ? CERTIFIED_PARTNERS.find((p) => p.id === initialChefId)
    : undefined;

  // Primary audience separation: Consumer ("host") vs Partner OS ("studio")
  const [audienceMode, setAudienceMode] = useState<'host' | 'studio'>(initialAudienceMode);

  // ========================================================
  // SURFACE 1: HOST A GATHERING (CONSUMER) STATE
  // ========================================================
  const [hostSubTab, setHostSubTab] = useState<'plan' | 'customize' | 'runbook'>('plan');
  const [playbookId, setPlaybookId] = useState(HOSTING_PLAYBOOKS[0].id);
  const [guests, setGuests] = useState(24);
  const [eventDate, setEventDate] = useState(getDefaultEventDate);
  const [arrivalTime, setArrivalTime] = useState('18:30');
  const [serviceMode, setServiceMode] = useState<'partner-dropoff' | 'partner-livefire' | 'diy-bulk'>(
    'partner-dropoff'
  );
  const [paymentMode, setPaymentMode] = useState<'deposit' | 'full'>('deposit');

  // Verified local chefs marketplace filters, favorites & profile review panel
  const [chefFilter, setChefFilter] = useState<'all' | 'livefire' | 'large' | 'plant' | 'saved'>('all');
  const [showAllHubChefs, setShowAllHubChefs] = useState<boolean>(
    Boolean(initialChefMatch && initialChefMatch.hubId !== hub.id)
  );
  const [selectedChefId, setSelectedChefId] = useState<string>(
    () =>
      initialChefMatch?.id ||
      CERTIFIED_PARTNERS.find((p) => p.hubId === hub.id)?.id ||
      CERTIFIED_PARTNERS[0].id
  );
  const [savedChefIds, setSavedChefIds] = useState<string[]>(loadSavedChefIds);
  const [profileOpen, setProfileOpen] = useState(true);

  // Reviews state (persisted per chef in localStorage + backend when available)
  const [extraReviewsByChef, setExtraReviewsByChef] = useState<Record<string, SubmittedChefReview[]>>(() => {
    const map: Record<string, SubmittedChefReview[]> = {};
    for (const p of CERTIFIED_PARTNERS) {
      map[p.id] = loadLocalChefReviews(p.id);
    }
    return map;
  });
  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [reviewHostName, setReviewHostName] = useState('');
  const [reviewOccasion, setReviewOccasion] = useState('Milestone Celebration');
  const [reviewGuests, setReviewGuests] = useState(24);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewQuote, setReviewQuote] = useState('');
  const [reviewRepeat, setReviewRepeat] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);

  // Guest booking form state
  const [hostName, setHostName] = useState('');
  const [hostEmail, setHostEmail] = useState('');
  const [dietaryNotes, setDietaryNotes] = useState('');
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [bookingReceipt, setBookingReceipt] = useState<HostBookingConfirmation | null>(null);
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);

  // DIY Runbook checkable steps
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [marketAddedFeedback, setMarketAddedFeedback] = useState(false);

  // Custom Menu Architect state
  const [customAnchor, setCustomAnchor] = useState('VD-009');
  const [customHero, setCustomHero] = useState('VD-031');
  const [customSecondHero, setCustomSecondHero] = useState('');
  const [customBalance, setCustomBalance] = useState('VD-027');
  const [customCondiments, setCustomCondiments] = useState<string[]>(['VD-001', 'VD-004']);
  const [customDrink, setCustomDrink] = useState('VD-035');
  const [customDessert, setCustomDessert] = useState('VD-046');

  // ========================================================
  // SURFACE 2: CHEF STUDIO (B2B PARTNER OS) STATE
  // ========================================================
  const [studioTab, setStudioTab] = useState<PartnerStudioTab>(initialStudioTab);
  const [studioChefId, setStudioChefId] = useState<string>(
    () =>
      initialChefMatch?.id ||
      CERTIFIED_PARTNERS.find((p) => p.hubId === hub.id)?.id ||
      CERTIFIED_PARTNERS[0].id
  );
  const [orders, setOrders] = useState<PartnerDispatchOrder[]>(LIVE_DISPATCH_ORDERS);
  const [ordersScope, setOrdersScope] = useState<'hub' | 'all'>('all');

  // Wholesale discovery state
  const [wholesaleCategory, setWholesaleCategory] = useState<'All' | WholesaleBulkItem['category']>('All');
  const [autoSizeGuests, setAutoSizeGuests] = useState(30);

  // Freshness kits buy vs rent toggle per kit ID
  const [kitPlanById, setKitPlanById] = useState<Record<string, 'buy' | 'rent'>>({
    'FKIT-THERMAL-PRO': 'rent',
    'FKIT-FIRE-TRANS': 'rent',
  });

  // Commercial commissary kitchens state
  const [commissaryScope, setCommissaryScope] = useState<'hub' | 'all'>('hub');
  const [commissaryPlan, setCommissaryPlan] = useState<'shift' | 'monthly-pass'>('shift');
  const [shiftByKitchen, setShiftByKitchen] = useState<Record<string, 'morning' | 'afternoon' | 'fullday'>>({});
  const [commissaryDate, setCommissaryDate] = useState(getDefaultEventDate);
  const [walkInDropByKitchen, setWalkInDropByKitchen] = useState<Record<string, boolean>>({});
  const [commissaryReceipt, setCommissaryReceipt] = useState<CommissaryReservationConfirmation | null>(null);
  const [reservingKitchenId, setReservingKitchenId] = useState<string | null>(null);

  // Partner onboarding application state
  const [partnerAppName, setPartnerAppName] = useState('');
  const [partnerAppCity, setPartnerAppCity] = useState(hub.cities[0] || '');
  const [partnerAppEmail, setPartnerAppEmail] = useState('');
  const [partnerAppSubmitted, setPartnerAppSubmitted] = useState<string | null>(null);

  useEffect(() => {
    void fetchDispatchQueue().then((liveOrders) => setOrders(liveOrders));
  }, [orderRefreshNonce]);

  const flashFeedback = (msg: string) => {
    setAddedFeedback(msg);
    window.setTimeout(() => setAddedFeedback(null), 2600);
  };

  const toggleSaveChef = (chefId: string) => {
    setSavedChefIds((prev) => {
      const next = prev.includes(chefId) ? prev.filter((id) => id !== chefId) : [...prev, chefId];
      try {
        localStorage.setItem(SAVED_CHEFS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const playbook = useMemo(
    () => HOSTING_PLAYBOOKS.find((p) => p.id === playbookId) || HOSTING_PLAYBOOKS[0],
    [playbookId]
  );

  // Chefs matching current hub (or all hubs if expanded) + consumer filter chips
  const hubChefs = useMemo(
    () => CERTIFIED_PARTNERS.filter((p) => p.hubId === hub.id),
    [hub.id]
  );

  const visibleChefs = useMemo(() => {
    const pool = showAllHubChefs ? CERTIFIED_PARTNERS : hubChefs;
    return pool.filter((chef) => {
      if (chefFilter === 'livefire') return chef.liveFireCertified;
      if (chefFilter === 'large') return chef.maxGuests >= 50;
      if (chefFilter === 'plant') return chef.plantForwardOptions;
      if (chefFilter === 'saved') return savedChefIds.includes(chef.id);
      return true;
    });
  }, [showAllHubChefs, hubChefs, chefFilter, savedChefIds]);

  const activeChef: CertifiedPartner = useMemo(() => {
    const foundInVisible = visibleChefs.find((c) => c.id === selectedChefId);
    if (foundInVisible) return foundInVisible;
    const foundInHub = hubChefs.find((c) => c.id === selectedChefId);
    if (foundInHub) return foundInHub;
    return hubChefs[0] || CERTIFIED_PARTNERS[0];
  }, [visibleChefs, hubChefs, selectedChefId]);

  const activeChefReviews = useMemo(() => {
    const submitted = extraReviewsByChef[activeChef.id] || [];
    return [...submitted, ...activeChef.reviews];
  }, [activeChef, extraReviewsByChef]);

  const activeStudioChef: CertifiedPartner = useMemo(
    () => CERTIFIED_PARTNERS.find((p) => p.id === studioChefId) || hubChefs[0] || CERTIFIED_PARTNERS[0],
    [studioChefId, hubChefs]
  );

  const [arrivalHour, arrivalMinute] = useMemo(() => {
    const [h, m] = arrivalTime.split(':').map(Number);
    return [Number.isFinite(h) ? h : 18, Number.isFinite(m) ? m : 30];
  }, [arrivalTime]);

  // Consumer-facing transparent pricing calculation (NO backend revenue splits!)
  const menuPerGuestUsd =
    serviceMode === 'diy-bulk'
      ? playbook.bulkKitPricePerGuestUsd
      : serviceMode === 'partner-dropoff'
        ? Math.max(playbook.partnerDropOffPerGuestUsd, activeChef.baseFeePerGuestUsd)
        : Math.max(playbook.partnerLiveFirePerGuestUsd, activeChef.baseFeePerGuestUsd + 8);

  const menuPrepSubtotalUsd = Math.round(
    (serviceMode === 'partner-livefire' ? menuPerGuestUsd - 6 : menuPerGuestUsd) * guests
  );
  const liveFireStationFeeUsd = serviceMode === 'partner-livefire' ? 6 * guests : 0;
  const totalGuestUsd = menuPrepSubtotalUsd + liveFireStationFeeUsd;
  const depositDueUsd = Math.round(totalGuestUsd * 0.25);
  const chargeTodayUsd = paymentMode === 'deposit' && serviceMode !== 'diy-bulk' ? depositDueUsd : totalGuestUsd;

  const handleRequestHostBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bookingSubmitting) return;
    setBookingSubmitting(true);
    try {
      const receipt = await submitHostBooking({
        partnerId: serviceMode === 'diy-bulk' ? 'VA-DUNU-DIY' : activeChef.id,
        partnerName: serviceMode === 'diy-bulk' ? 'Va Dunu Bulk Supply' : `${activeChef.name} · ${activeChef.kitchenName}`,
        hubId: hub.id,
        city: serviceMode === 'diy-bulk' ? hub.cities[0] || hub.name : activeChef.city,
        occasion: playbook.title,
        serviceMode,
        guests,
        eventDate,
        serveTime: arrivalTime,
        hostName: hostName.trim() || 'Guest Host',
        hostEmail: hostEmail.trim() || 'host@example.com',
        totalUsd: totalGuestUsd,
        depositUsd: chargeTodayUsd,
      });
      setBookingReceipt(receipt);
      if (serviceMode !== 'diy-bulk') {
        if (receipt.persistedToBackend) {
          void fetchDispatchQueue().then((liveOrders) => setOrders(liveOrders));
        } else {
          const bulkSlice = Math.round(totalGuestUsd * 0.30);
          const opsSlice = Math.round(totalGuestUsd * 0.12);
          setOrders((prev) => [
            {
              id: receipt.id,
              eventName: `${hostName.trim() || 'Guest Host'} ${guests}-Guest ${playbook.title}`,
              hubId: hub.id,
              city: activeChef.city,
              partnerName: activeChef.kitchenName,
              guests,
              playbookTitle: playbook.title,
              eventDateLabel: `${eventDate} · ${arrivalTime}`,
              stage: 'Bulk kit shipped',
              orderTotalUsd: totalGuestUsd,
              bulkSupplyRevenueUsd: bulkSlice,
              platformFeeUsd: opsSlice,
              partnerPayoutUsd: Math.max(0, totalGuestUsd - bulkSlice - opsSlice),
            },
            ...prev,
          ]);
        }
      }
    } catch {
      window.alert('Va Dunu is in preview. This action is not available yet; nothing was submitted or charged.');
    } finally {
      setBookingSubmitting(false);
    }
  };

  const handleAddEventToBag = () => {
    const modeLabel =
      serviceMode === 'diy-bulk'
        ? 'DIY Bulk Supply Pack'
        : serviceMode === 'partner-dropoff'
          ? `Chef Drop-Off · ${activeChef.kitchenName}`
          : `Live-Fire On-Site Chef · ${activeChef.kitchenName}`;
    const planLabel =
      paymentMode === 'deposit' && serviceMode !== 'diy-bulk' ? '25% Date Deposit' : 'Full Event Total';

    onAddToCart({
      productId: `${playbook.id}-${serviceMode}-${activeChef.id}-${paymentMode}`,
      name: `${playbook.title} (${guests} guests)`,
      category: 'Event Fulfillment',
      variantLabel: `${modeLabel} · ${eventDate} · ${planLabel}`,
      unitPriceUsd: chargeTodayUsd,
      quantity: 1,
      image: serviceMode === 'diy-bulk' ? playbook.image : activeChef.image,
    });
    flashFeedback(`Added ${playbook.title} (${planLabel}) to your bag`);
  };

  const handleSubmitChefReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewQuote.trim() || reviewSubmitting) return;
    setReviewSubmitting(true);
    try {
      const created = await submitChefReview(activeChef.id, {
        hostName: reviewHostName.trim() || 'Verified Host',
        city: activeChef.city,
        occasion: reviewOccasion,
        guests: reviewGuests,
        rating: reviewRating,
        quote: reviewQuote.trim(),
        repeatHost: reviewRepeat,
      });
      setExtraReviewsByChef((prev) => ({
        ...prev,
        [activeChef.id]: [created, ...(prev[activeChef.id] || [])],
      }));
      setReviewHostName('');
      setReviewQuote('');
      setReviewRepeat(false);
      setReviewFormOpen(false);
      setReviewNotice(`Thank you, your ${reviewRating}-star review for ${activeChef.name} is live.`);
      window.setTimeout(() => setReviewNotice(null), 4000);
    } catch {
      window.alert('Va Dunu is in preview. This action is not available yet; nothing was submitted or charged.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleExportBulkGroceryList = () => {
    const items: Omit<ShoppingItem, 'id' | 'checked'>[] = playbook.quantities.map((q) => ({
      name: q.item,
      amountLabel:
        hub.defaultUnit === 'metric' && q.metricPerGuest && q.metricUnit
          ? formatScaledAmount(q.metricPerGuest, q.metricUnit, guests)
          : formatScaledAmount(q.perGuestAmount, q.unit, guests),
      marketSection: q.marketSection,
      sourceLabel: `${playbook.title} (${guests} guests)`,
    }));
    onAddItemsToMarket(items);
    setMarketAddedFeedback(true);
    window.setTimeout(() => setMarketAddedFeedback(false), 2600);
  };

  // Chef Studio helpers
  const studioOrders = useMemo(() => {
    const sorted = [...orders].sort((a, b) => {
      const aMatch = a.partnerId === activeStudioChef.id || a.hubId === hub.id ? 0 : 1;
      const bMatch = b.partnerId === activeStudioChef.id || b.hubId === hub.id ? 0 : 1;
      return aMatch - bMatch;
    });
    if (ordersScope === 'hub') {
      const scoped = sorted.filter((o) => o.hubId === hub.id);
      return scoped.length > 0 ? scoped : sorted;
    }
    return sorted;
  }, [orders, ordersScope, hub.id, activeStudioChef.id]);

  const upcomingChefPayoutUsd = useMemo(
    () => studioOrders.reduce((sum, o) => sum + o.partnerPayoutUsd, 0),
    [studioOrders]
  );

  const handleAdvanceOrder = async (orderId: string) => {
    try {
      const updated = await advanceDispatchOrderStage(orderId, orders);
      setOrders(updated);
    } catch {
      window.alert('Va Dunu is in preview. This action is not available yet; nothing was submitted or charged.');
    }
  };

  const handleAutoLoadBulkForOrder = (ord: PartnerDispatchOrder) => {
    const casesNeeded = Math.max(1, Math.ceil(ord.guests / 20));
    const jollofCase = WHOLESALE_BULK_CATALOG.find((i) => i.id === 'BULK-JOLLOF-CASE') || WHOLESALE_BULK_CATALOG[0];
    const stewGallon = WHOLESALE_BULK_CATALOG.find((i) => i.id === 'BULK-STEW-GAL') || WHOLESALE_BULK_CATALOG[0];

    onAddToCart({
      productId: `${jollofCase.id}-${ord.id}`,
      name: jollofCase.name,
      category: 'Wholesale Supply',
      variantLabel: `Auto-sized for ${ord.eventName} (${ord.guests} guests)`,
      unitPriceUsd: jollofCase.wholesalePriceUsd,
      quantity: casesNeeded,
      image: jollofCase.image,
    });
    onAddToCart({
      productId: `${stewGallon.id}-${ord.id}`,
      name: stewGallon.name,
      category: 'Wholesale Supply',
      variantLabel: `Chef wholesale base · ${ord.city}`,
      unitPriceUsd: stewGallon.wholesalePriceUsd,
      quantity: Math.max(1, Math.ceil(ord.guests / 30)),
      image: stewGallon.image,
    });
    flashFeedback(`Auto-loaded wholesale bases for ${ord.guests} guests into your Chef bag`);
  };

  const filteredWholesale = useMemo(
    () =>
      wholesaleCategory === 'All'
        ? WHOLESALE_BULK_CATALOG
        : WHOLESALE_BULK_CATALOG.filter((item) => item.category === wholesaleCategory),
    [wholesaleCategory]
  );

  const handleAddWholesaleItem = (item: WholesaleBulkItem, qty: number) => {
    onAddToCart({
      productId: item.id,
      name: item.name,
      category: 'Wholesale Supply',
      variantLabel: `${item.packSize} · Partner Wholesale (${hub.name})`,
      unitPriceUsd: item.wholesalePriceUsd,
      quantity: Math.max(1, qty),
      image: item.image,
    });
    flashFeedback(`Added ${qty}× ${item.name} to your Chef bag`);
  };

  const handleAddFreshnessKit = (kit: BrandedFreshnessKit) => {
    const mode = kit.rentPerEventUsd ? kitPlanById[kit.id] || 'rent' : 'buy';
    const priceUsd = mode === 'rent' && kit.rentPerEventUsd ? kit.rentPerEventUsd : kit.buyPriceUsd;
    const planLabel = mode === 'rent' ? 'Per-Event Rental' : 'Buy Outright';
    onAddToCart({
      productId: `${kit.id}-${mode}`,
      name: kit.name,
      category: 'Freshness Kits',
      variantLabel: `${planLabel} · ${kit.unitSummary}`,
      unitPriceUsd: priceUsd,
      quantity: 1,
      image: kit.image,
    });
    flashFeedback(`Added ${kit.name} (${planLabel}) to your Chef bag`);
  };

  const visibleCommissaries = useMemo(() => {
    if (commissaryScope === 'all') return COMMISSARY_KITCHENS;
    const inHub = COMMISSARY_KITCHENS.filter((k) => k.hubId === hub.id);
    return inHub.length > 0 ? inHub : COMMISSARY_KITCHENS;
  }, [commissaryScope, hub.id]);

  const handleReserveCommissary = async (kitchen: CommissaryKitchen) => {
    if (reservingKitchenId) return;
    setReservingKitchenId(kitchen.id);
    const chosenShiftId = shiftByKitchen[kitchen.id] || 'morning';
    const shift = kitchen.shifts.find((s) => s.id === chosenShiftId) || kitchen.shifts[0];
    const walkInDrop = walkInDropByKitchen[kitchen.id] ?? true;
    const totalUsd =
      commissaryPlan === 'monthly-pass'
        ? kitchen.monthlyPassUsd
        : kitchen.hourlyPartnerUsd * shift.hours;
    const shiftLabel =
      commissaryPlan === 'monthly-pass'
        ? `Monthly Pro Prep Pass (${kitchen.monthlyPassHours} hrs/mo)`
        : shift.label;

    try {
      const confirmation = await submitCommissaryReservation({
        kitchenId: kitchen.id,
        kitchenName: kitchen.name,
        hubId: kitchen.hubId,
        partnerName: `${activeStudioChef.name} (${activeStudioChef.kitchenName})`,
        planType: commissaryPlan,
        shiftLabel,
        shiftDate: commissaryDate,
        walkInBulkDrop: walkInDrop,
        totalUsd,
      });
      setCommissaryReceipt(confirmation);
      onAddToCart({
        productId: `${kitchen.id}-${commissaryPlan}-${chosenShiftId}`,
        name: kitchen.name,
        category: 'Commissary Kitchen',
        variantLabel: `${shiftLabel} · ${commissaryDate}${walkInDrop ? ' · Walk-In Bulk Drop' : ''}`,
        unitPriceUsd: totalUsd,
        quantity: 1,
        image: kitchen.image,
      });
      flashFeedback(`Reserved ${kitchen.name} (${shiftLabel})`);
    } catch {
      window.alert('Va Dunu is in preview. This action is not available yet; nothing was submitted or charged.');
    } finally {
      setReservingKitchenId(null);
    }
  };

  const architectWarnings = useMemo(() => {
    const w: string[] = [];
    const chosen = [
      customAnchor,
      customHero,
      customSecondHero,
      customBalance,
      ...customCondiments,
      customDrink,
      customDessert,
    ].filter(Boolean);
    const liveFireCount = chosen.filter((id) => RECIPE_BY_ID[id]?.liveFire).length;
    if (liveFireCount > 1) {
      w.push(
        'Kitchen pacing tip: More than one live-fire dish creates a grill bottleneck. Pair one live-fire hero with a make-ahead braise or oven finish.'
      );
    }
    if (customCondiments.length > 3) {
      w.push('Table balance tip: Keep table condiments to two or three distinct flavors so every sauce shines.');
    }
    return w;
  }, [
    customAnchor,
    customHero,
    customSecondHero,
    customBalance,
    customCondiments,
    customDrink,
    customDessert,
  ]);

  const activeTierMeta = useMemo(
    () => PARTNER_TIERS.find((t) => t.tier === activeStudioChef.tier) || PARTNER_TIERS[0],
    [activeStudioChef.tier]
  );

  return (
    <main className="page-top-offset">
      <div className="container" style={{ paddingBottom: '5rem' }}>
        {/* AUDIENCE ROLE SWITCHER HEADER */}
        <header className="partners-hero-bar">
          <div style={{ maxWidth: '680px' }}>
            <h1 className="section-heading" style={{ fontSize: 'clamp(2.15rem, 4vw, 3.35rem)' }}>
              {audienceMode === 'host'
                ? 'Host a Ghanaian gathering without the guesswork'
                : 'Run and scale your Ghanaian catering kitchen'}
            </h1>
            <p className="section-intro" style={{ marginTop: '0.65rem' }}>
              {audienceMode === 'host'
                ? `Book rated local Ghanaian chefs across ${hub.partnerCount} verified kitchens in ${hub.name} for hot drop-off spreads or live-fire grilling, or order small-batch kitchen bases with a step-by-step prep timeline to cook yourself.`
                : 'Manage repeat hosts, order wholesale stew bases and event cases, buy or rent Va Dunu freshness transport kits, and reserve licensed commercial commissary kitchens.'}
            </p>
          </div>

          <div
            className="audience-role-switcher"
            role="tablist"
            aria-label="Choose Host or Chef Studio experience"
          >
            <button
              type="button"
              role="tab"
              aria-selected={audienceMode === 'host'}
              className={`role-pill ${audienceMode === 'host' ? 'active' : ''}`}
              onClick={() => setAudienceMode('host')}
            >
              <Users size={15} />
              <span>Host a Gathering</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={audienceMode === 'studio'}
              className={`role-pill ${audienceMode === 'studio' ? 'active' : ''}`}
              onClick={() => setAudienceMode('studio')}
            >
              <ChefHat size={15} />
              <span>Chef Studio</span>
            </button>
          </div>
        </header>

        {addedFeedback && (
          <div className="inline-toast-banner" role="status">
            <CheckCircle2 size={16} />
            <span>{addedFeedback}</span>
          </div>
        )}

        {/* ================================================================
            SURFACE 1: HOST A GATHERING (CONSUMER MARKETPLACE — ZERO B2B LEAKS)
            ================================================================ */}
        {audienceMode === 'host' && (
          <>
            <div className="tab-strip" role="tablist" aria-label="Host planning sections">
              <button
                type="button"
                role="tab"
                aria-selected={hostSubTab === 'plan'}
                className={`tab-item ${hostSubTab === 'plan' ? 'active' : ''}`}
                onClick={() => setHostSubTab('plan')}
              >
                Plan &amp; book a chef
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={hostSubTab === 'customize'}
                className={`tab-item ${hostSubTab === 'customize' ? 'active' : ''}`}
                onClick={() => setHostSubTab('customize')}
              >
                Customize menu
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={hostSubTab === 'runbook'}
                className={`tab-item ${hostSubTab === 'runbook' ? 'active' : ''}`}
                onClick={() => setHostSubTab('runbook')}
              >
                DIY prep timeline ({guests} guests)
              </button>
            </div>

            {hostSubTab === 'plan' && (
              <div style={{ display: 'grid', gap: '2rem' }}>
                {/* A. EVENT PLANNER BAR */}
                <section className="host-planner-card" aria-label="Event planning controls">
                  <div className="host-planner-grid">
                    <label className="planner-field">
                      <span className="planner-label">
                        <Globe size={14} className="text-accent" /> City &amp; hub
                      </span>
                      <select
                        className="select-control"
                        value={hub.id}
                        onChange={(e) => {
                          const nextHub = e.target.value as GlobalHubId;
                          onChangeHub(nextHub);
                          const firstInHub = CERTIFIED_PARTNERS.find((p) => p.hubId === nextHub);
                          if (firstInHub) setSelectedChefId(firstInHub.id);
                          setBookingReceipt(null);
                        }}
                      >
                        {GLOBAL_HUBS.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name} ({h.cities.slice(0, 2).join(', ')})
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="planner-field">
                      <span className="planner-label">
                        <Sparkles size={14} className="text-accent" /> Occasion &amp; menu
                      </span>
                      <select
                        className="select-control"
                        value={playbookId}
                        onChange={(e) => {
                          setPlaybookId(e.target.value);
                          setBookingReceipt(null);
                        }}
                      >
                        {HOSTING_PLAYBOOKS.map((pb) => (
                          <option key={pb.id} value={pb.id}>
                            {pb.title} ({pb.hostingMode})
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="planner-field">
                      <label htmlFor="host-guest-slider" className="planner-label" style={{ justifyContent: 'space-between' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                          <Users size={14} className="text-accent" /> Guests
                        </span>
                        <strong className="tabular text-accent">{guests} guests</strong>
                      </label>
                      <input
                        id="host-guest-slider"
                        type="range"
                        min={8}
                        max={120}
                        step={2}
                        value={guests}
                        onChange={(e) => setGuests(Number(e.target.value))}
                        style={{ accentColor: 'var(--accent)', width: '100%' }}
                      />
                    </div>

                    <div className="planner-date-time">
                      <label className="planner-field">
                        <span className="planner-label">
                          <Calendar size={14} className="text-accent" /> Event date
                        </span>
                        <input
                          type="date"
                          className="input-control tabular"
                          value={eventDate}
                          onChange={(e) => setEventDate(e.target.value)}
                        />
                      </label>
                      <label className="planner-field">
                        <span className="planner-label">
                          <Clock size={14} className="text-accent" /> Serve time
                        </span>
                        <input
                          type="time"
                          className="input-control tabular"
                          value={arrivalTime}
                          onChange={(e) => setArrivalTime(e.target.value)}
                        />
                      </label>
                    </div>
                  </div>

                  {/* 3 SERVICE MODE SELECTOR CARDS */}
                  <div className="service-mode-grid" role="radiogroup" aria-label="Service style">
                    <button
                      type="button"
                      className={`service-mode-tile ${serviceMode === 'partner-dropoff' ? 'active' : ''}`}
                      onClick={() => setServiceMode('partner-dropoff')}
                    >
                      <div className="service-mode-top">
                        <strong>Chef Drop-Off</strong>
                        <span className="tabular text-accent">
                          from {formatHubPrice(playbook.partnerDropOffPerGuestUsd, hub)}/guest
                        </span>
                      </div>
                      <p>
                        Cooked fresh by your local chef, delivered above 150°F in thermal carriers
                        with buffet setup &amp; allergen tents.
                      </p>
                    </button>

                    <button
                      type="button"
                      className={`service-mode-tile ${serviceMode === 'partner-livefire' ? 'active' : ''}`}
                      onClick={() => setServiceMode('partner-livefire')}
                    >
                      <div className="service-mode-top">
                        <strong>Live-Fire On-Site Chef</strong>
                        <span className="tabular text-accent">
                          from {formatHubPrice(playbook.partnerLiveFirePerGuestUsd, hub)}/guest
                        </span>
                      </div>
                      <p>
                        Live-fire certified chef grills chichinga &amp; whole fish on site with
                        color-coded food-safety separation kits.
                      </p>
                    </button>

                    <button
                      type="button"
                      className={`service-mode-tile ${serviceMode === 'diy-bulk' ? 'active' : ''}`}
                      onClick={() => setServiceMode('diy-bulk')}
                    >
                      <div className="service-mode-top">
                        <strong>Cook It Yourself (Bulk Pack)</strong>
                        <span className="tabular text-accent">
                          {formatHubPrice(playbook.bulkKitPricePerGuestUsd, hub)}/guest
                        </span>
                      </div>
                      <p>
                        Slow-reduced stew bases, spice tins &amp; scaled grain packs shipped to your
                        door with a timed hosting schedule.
                      </p>
                    </button>
                  </div>
                </section>

                {/* B. VERIFIED LOCAL CHEFS MARKETPLACE (for Chef Drop-Off or Live-Fire) */}
                {serviceMode !== 'diy-bulk' && (
                  <section aria-labelledby="verified-chefs-heading">
                    <div className="marketplace-header-row">
                      <div>
                        <h2 id="verified-chefs-heading" className="subheading" style={{ fontSize: '1.5rem' }}>
                          Verified Ghanaian chefs in {showAllHubChefs ? 'all 6 global hubs' : hub.name}
                        </h2>
                        <p className="meta-line" style={{ marginTop: '0.25rem' }}>
                          Every kitchen is taste-verified, food-safety vetted, and rated by real hosts after every event.
                        </p>
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
                        {[
                          { id: 'all', label: 'All Chefs' },
                          { id: 'livefire', label: 'Live-Fire Certified' },
                          { id: 'large', label: '50+ Guests' },
                          { id: 'plant', label: 'Plant-Forward' },
                          { id: 'saved', label: `Saved (${savedChefIds.length})` },
                        ].map((chip) => (
                          <button
                            key={chip.id}
                            type="button"
                            className={`filter-chip ${chefFilter === chip.id ? 'active' : ''}`}
                            onClick={() => setChefFilter(chip.id as typeof chefFilter)}
                          >
                            {chip.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          className="filter-chip"
                          onClick={() => setShowAllHubChefs((v) => !v)}
                        >
                          {showAllHubChefs ? `Only ${hub.name}` : 'Browse all 6 hubs'}
                        </button>
                      </div>
                    </div>

                    {visibleChefs.length === 0 ? (
                      <div className="empty-filter-box">
                        <p className="prose-muted" style={{ margin: 0 }}>
                          No chefs match that filter in {showAllHubChefs ? 'the network' : hub.name}.
                        </p>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => {
                            setChefFilter('all');
                            setShowAllHubChefs(false);
                          }}
                        >
                          Reset chef filters
                        </button>
                      </div>
                    ) : (
                      <div className="chef-marketplace-grid">
                        {visibleChefs.map((chef) => {
                          const isSelected = chef.id === activeChef.id;
                          const isSaved = savedChefIds.includes(chef.id);
                          const liveReviewCount =
                            chef.reviewCount + (extraReviewsByChef[chef.id]?.length || 0);

                          return (
                            <article
                              key={chef.id}
                              className={`chef-market-card ${isSelected ? 'is-selected' : ''}`}
                            >
                              <div className="chef-card-media">
                                <img src={chef.image} alt={`${chef.kitchenName} signature dishes`} />
                                <div className="chef-card-scrim" />
                                <div className="chef-card-top-badges">
                                  <span className="chef-tier-pill">
                                    <Award size={12} /> {chef.tier}
                                  </span>
                                  <button
                                    type="button"
                                    className={`chef-heart-btn ${isSaved ? 'saved' : ''}`}
                                    aria-label={isSaved ? `Remove ${chef.name} from saved chefs` : `Save ${chef.name} for rebooking`}
                                    onClick={() => toggleSaveChef(chef.id)}
                                  >
                                    <Heart size={15} fill={isSaved ? 'currentColor' : 'none'} />
                                  </button>
                                </div>
                                <div className="chef-card-availability">{chef.nextAvailableLabel}</div>
                              </div>

                              <div className="chef-card-body">
                                <div className="chef-card-title-row">
                                  <div>
                                    <h3 className="subheading" style={{ fontSize: '1.15rem' }}>
                                      {chef.name}
                                    </h3>
                                    <div className="meta-line" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                      <strong style={{ color: 'var(--text-primary)' }}>{chef.kitchenName}</strong>
                                      <span>·</span>
                                      <MapPin size={12} />
                                      <span>{chef.neighborhood}, {chef.city}</span>
                                    </div>
                                  </div>
                                  <div className="chef-rating-pill tabular">
                                    <Star size={13} fill="currentColor" />
                                    <strong>{chef.rating.toFixed(1)}</strong>
                                    <span>({liveReviewCount})</span>
                                  </div>
                                </div>

                                <p className="prose-muted" style={{ margin: 0, fontSize: 'var(--text-sm)' }}>
                                  {chef.bio}
                                </p>

                                <div className="chef-trust-row tabular">
                                  <span className="trust-stat-fresh">
                                    <Repeat size={13} /> {chef.repeatRatePct}% of hosts rebook
                                  </span>
                                  <span>·</span>
                                  <span>{chef.responseTimeLabel}</span>
                                  <span>·</span>
                                  <span>Up to {chef.maxGuests} guests</span>
                                </div>

                                <div className="chef-dish-tags">
                                  {chef.liveFireCertified && (
                                    <span className="chef-tag-fire">
                                      <Flame size={11} /> Live-Fire
                                    </span>
                                  )}
                                  {chef.plantForwardOptions && (
                                    <span className="chef-tag-plant">
                                      <Leaf size={11} /> Plant-Forward
                                    </span>
                                  )}
                                  {chef.featuredDishes.slice(0, 3).map((dish) => (
                                    <span key={dish} className="chef-tag-neutral">
                                      {dish}
                                    </span>
                                  ))}
                                </div>

                                <div className="chef-card-footer">
                                  <div>
                                    <div className="meta-line" style={{ fontSize: '0.78rem' }}>
                                      Starting from
                                    </div>
                                    <strong className="tabular" style={{ fontSize: '1.05rem' }}>
                                      {formatHubPrice(chef.baseFeePerGuestUsd, hub)} / guest
                                    </strong>
                                  </div>
                                  <div style={{ display: 'flex', gap: '0.45rem' }}>
                                    <button
                                      type="button"
                                      className="btn-secondary"
                                      style={{ height: '38px', padding: '0 0.85rem' }}
                                      onClick={() => {
                                        setSelectedChefId(chef.id);
                                        setProfileOpen(true);
                                      }}
                                    >
                                      Reviews ({liveReviewCount})
                                    </button>
                                    <button
                                      type="button"
                                      className={isSelected ? 'btn-forest' : 'btn-primary'}
                                      style={{ height: '38px', padding: '0 0.95rem' }}
                                      onClick={() => {
                                        setSelectedChefId(chef.id);
                                        setBookingReceipt(null);
                                      }}
                                    >
                                      {isSelected ? (
                                        <>
                                          <Check size={14} /> Selected
                                        </>
                                      ) : (
                                        'Select chef'
                                      )}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}

                    {/* SELECTED CHEF PROFILE, 4-AXIS RATINGS & VERIFIED HOST REVIEWS */}
                    {profileOpen && (
                      <div className="chef-profile-panel">
                        <div className="chef-profile-header">
                          <div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                              <h3 className="subheading" style={{ fontSize: '1.35rem' }}>
                                {activeChef.name} · {activeChef.kitchenName}
                              </h3>
                              {activeChef.badges.map((badge) => (
                                <span key={badge} className="verified-badge-pill">
                                  <ShieldCheck size={12} /> {badge}
                                </span>
                              ))}
                            </div>
                            <p className="meta-line" style={{ marginTop: '0.3rem' }}>
                              {activeChef.completedEvents} completed gatherings · {activeChef.repeatRatePct}% repeat host rate · Verified since {activeChef.certifiedSince}
                            </p>
                          </div>

                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() => setReviewFormOpen((v) => !v)}
                            >
                              {reviewFormOpen ? 'Close review form' : 'Write a verified review'}
                            </button>
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() => setProfileOpen(false)}
                            >
                              Hide profile
                            </button>
                          </div>
                        </div>

                        {/* 4-Axis Rating Breakdown Bars */}
                        <div className="rating-axes-grid">
                          {(
                            [
                              ['Taste & Authenticity', activeChef.ratingBreakdown.taste],
                              ['On-Time Arrival & Heat', activeChef.ratingBreakdown.punctuality],
                              ['Table Presentation', activeChef.ratingBreakdown.presentation],
                              ['Host Hospitality', activeChef.ratingBreakdown.hospitality],
                            ] as const
                          ).map(([label, score]) => (
                            <div key={label} className="rating-axis-item">
                              <div className="rating-axis-top tabular">
                                <span>{label}</span>
                                <strong>{score.toFixed(1)}</strong>
                              </div>
                              <div className="rating-axis-track">
                                <div
                                  className="rating-axis-fill"
                                  style={{ width: `${Math.min(100, (score / 5) * 100)}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>

                        {reviewNotice && (
                          <div className="inline-toast-banner" role="status" style={{ marginTop: '1rem' }}>
                            <CheckCircle2 size={15} />
                            <span>{reviewNotice}</span>
                          </div>
                        )}

                        {reviewFormOpen && (
                          <form className="review-composer-form" onSubmit={handleSubmitChefReview}>
                            <div className="review-composer-grid">
                              <label className="planner-field">
                                <span className="planner-label">Your name</span>
                                <input
                                  type="text"
                                  className="input-control"
                                  placeholder="e.g. Akua & Daniel T."
                                  value={reviewHostName}
                                  onChange={(e) => setReviewHostName(e.target.value)}
                                  required
                                />
                              </label>
                              <label className="planner-field">
                                <span className="planner-label">Occasion</span>
                                <input
                                  type="text"
                                  className="input-control"
                                  value={reviewOccasion}
                                  onChange={(e) => setReviewOccasion(e.target.value)}
                                />
                              </label>
                              <label className="planner-field">
                                <span className="planner-label">Guests served</span>
                                <input
                                  type="number"
                                  min={4}
                                  max={200}
                                  className="input-control tabular"
                                  value={reviewGuests}
                                  onChange={(e) => setReviewGuests(Number(e.target.value) || 20)}
                                />
                              </label>
                              <div className="planner-field">
                                <span className="planner-label">Star rating</span>
                                <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center', height: '42px' }}>
                                  {[1, 2, 3, 4, 5].map((n) => (
                                    <button
                                      key={n}
                                      type="button"
                                      className={`star-pick-btn ${n <= reviewRating ? 'active' : ''}`}
                                      aria-label={`${n} stars`}
                                      onClick={() => setReviewRating(n)}
                                    >
                                      <Star size={16} fill={n <= reviewRating ? 'currentColor' : 'none'} />
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>
                            <label className="planner-field">
                              <span className="planner-label">How was the table, heat, and hospitality?</span>
                              <textarea
                                className="input-control"
                                rows={3}
                                placeholder="Share what guests loved most: thermal arrival temp, favorite dishes, setup ease..."
                                value={reviewQuote}
                                onChange={(e) => setReviewQuote(e.target.value)}
                                required
                                style={{ height: 'auto', padding: '0.7rem 0.85rem' }}
                              />
                            </label>
                            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                                <input
                                  type="checkbox"
                                  checked={reviewRepeat}
                                  onChange={(e) => setReviewRepeat(e.target.checked)}
                                />
                                <span>I have booked or plan to rebook {activeChef.name}</span>
                              </label>
                              <button type="submit" className="btn-primary" disabled={reviewSubmitting}>
                                {reviewSubmitting ? 'Publishing...' : 'Publish verified review'}
                              </button>
                            </div>
                          </form>
                        )}

                        <div className="reviews-grid">
                          {activeChefReviews.map((rev) => (
                            <blockquote key={rev.id} className="host-review-card">
                              <div className="host-review-head">
                                <div>
                                  <strong>{rev.hostName}</strong>
                                  <span className="meta-line"> · {rev.occasion} ({rev.guests} guests)</span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                  {rev.repeatHost && (
                                    <span className="repeat-host-pill">
                                      <Repeat size={11} /> Repeat Host
                                    </span>
                                  )}
                                  <span className="tabular text-accent" style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                                    ★ {rev.rating}.0
                                  </span>
                                </div>
                              </div>
                              <p className="prose-muted" style={{ margin: 0, fontSize: 'var(--text-sm)' }}>
                                “{rev.quote}”
                              </p>
                              <div className="meta-line" style={{ fontSize: '0.78rem' }}>
                                {rev.city} · {rev.dateLabel}
                              </div>
                            </blockquote>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {/* C. TRANSPARENT GUEST QUOTE & FRESHNESS GUARANTEE CARD (CONSUMER-ONLY) */}
                <section className="host-quote-forest" aria-label="Transparent event quote and booking">
                  <div className="host-quote-grid">
                    <div style={{ display: 'grid', gap: '1.15rem' }}>
                      <div>
                        <h2
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontSize: 'clamp(1.65rem, 2.8vw, 2.25rem)',
                            color: '#f6f6f2',
                            margin: 0,
                            lineHeight: 1.12,
                          }}
                        >
                          {playbook.title} for {guests} guests
                        </h2>
                        <p style={{ margin: '0.45rem 0 0', color: 'var(--text-on-forest-muted)', fontSize: 'var(--text-sm)' }}>
                          {serviceMode === 'diy-bulk'
                            ? 'DIY Bulk Ingredient Pack & Prep Timeline'
                            : `Booked with ${activeChef.name} (${activeChef.kitchenName})`} · {eventDate} · Serve at {arrivalTime} · {hub.name}
                        </p>
                      </div>

                      {/* Clean Guest-Facing Quote Breakdown */}
                      <div className="guest-quote-lines tabular">
                        <div className="guest-quote-row">
                          <span>
                            {serviceMode === 'diy-bulk'
                              ? `Wholesale Stew Bases, Grains & Spice Pack (${guests} guests)`
                              : `Fresh Menu & Kitchen Preparation (${guests} guests)`}
                          </span>
                          <strong>{formatHubPrice(menuPrepSubtotalUsd, hub)}</strong>
                        </div>
                        {serviceMode === 'partner-livefire' && (
                          <div className="guest-quote-row">
                            <span>On-Site Live-Fire Grill Station &amp; Separation Kit</span>
                            <strong>{formatHubPrice(liveFireStationFeeUsd, hub)}</strong>
                          </div>
                        )}
                        <div className="guest-quote-row">
                          <span>
                            {serviceMode === 'diy-bulk'
                              ? 'Timed Hosting Schedule & Grocery Checklist'
                              : 'Thermal Freshness Carriers, Allergen Tents & Setup'}
                          </span>
                          <span style={{ color: '#45b37c', fontWeight: 600 }}>Included</span>
                        </div>
                        <div className="guest-quote-total-row">
                          <div>
                            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
                              All-in guest total ({formatHubPrice(menuPerGuestUsd, hub)} / guest)
                            </div>
                            <strong style={{ fontFamily: 'var(--font-display)', fontSize: '2rem', color: '#f6f6f2' }}>
                              {formatHubPrice(totalGuestUsd, hub)}
                            </strong>
                          </div>

                          {serviceMode !== 'diy-bulk' && (
                            <div className="segmented-control dark-segmented" role="radiogroup" aria-label="Payment option">
                              <button
                                type="button"
                                className={`segmented-option ${paymentMode === 'deposit' ? 'active' : ''}`}
                                onClick={() => setPaymentMode('deposit')}
                              >
                                25% deposit ({formatHubPrice(depositDueUsd, hub)})
                              </button>
                              <button
                                type="button"
                                className={`segmented-option ${paymentMode === 'full' ? 'active' : ''}`}
                                onClick={() => setPaymentMode('full')}
                              >
                                Pay full total
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Va Dunu Freshness & Table Guarantee */}
                      <div className="freshness-guarantee-strip">
                        <span>
                          <Thermometer size={14} /> Temp-verified 150°F+ arrival
                        </span>
                        <span>
                          <ShieldCheck size={14} /> Tamper-sealed thermal carriers
                        </span>
                        <span>
                          <QrCode size={14} /> Allergen &amp; dish-story table cards
                        </span>
                        <span>
                          <Repeat size={14} /> Easy 1-tap rebooking
                        </span>
                      </div>
                    </div>

                    {/* Right Column: Instant Host Booking Form or Receipt */}
                    <div className="host-booking-panel">
                      {bookingReceipt ? (
                        <div style={{ display: 'grid', gap: '0.9rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#45b37c', fontWeight: 700 }}>
                            <CheckCircle2 size={18} />
                            <span>Booking request locked in</span>
                          </div>
                          <h3 className="subheading" style={{ color: '#f6f6f2', fontSize: '1.25rem' }}>
                            Reference {bookingReceipt.id}
                          </h3>
                          <p style={{ margin: 0, color: 'var(--text-on-forest-muted)', fontSize: 'var(--text-sm)' }}>
                            {bookingReceipt.partnerName} has been alerted for your {bookingReceipt.occasion} ({bookingReceipt.guests} guests on {bookingReceipt.eventDate} at {bookingReceipt.serveTime}).
                          </p>
                          <div className="tabular" style={{ fontSize: 'var(--text-sm)', color: '#f6f6f2' }}>
                            Due today: <strong>{formatHubPrice(bookingReceipt.depositUsd, hub)}</strong> · Event total: {formatHubPrice(bookingReceipt.totalUsd, hub)}
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', marginTop: '0.35rem' }}>
                            <button type="button" className="btn-primary" onClick={handleAddEventToBag}>
                              <ShoppingBag size={15} /> Complete deposit in Bag
                            </button>
                            <button
                              type="button"
                              className="btn-secondary-forest"
                              onClick={() => setBookingReceipt(null)}
                            >
                              Adjust details
                            </button>
                          </div>
                        </div>
                      ) : (
                        <form onSubmit={handleRequestHostBooking} style={{ display: 'grid', gap: '0.85rem' }}>
                          <div className="subheading" style={{ color: '#f6f6f2', fontSize: '1.1rem' }}>
                            Hold your date with {serviceMode === 'diy-bulk' ? 'Va Dunu' : activeChef.name}
                          </div>
                          <label className="planner-field">
                            <span className="planner-label-forest">Host name</span>
                            <input
                              type="text"
                              className="input-control-forest"
                              placeholder="Your full name"
                              value={hostName}
                              onChange={(e) => setHostName(e.target.value)}
                              required
                            />
                          </label>
                          <label className="planner-field">
                            <span className="planner-label-forest">Email for menu &amp; arrival updates</span>
                            <input
                              type="email"
                              className="input-control-forest"
                              placeholder="you@domain.com"
                              value={hostEmail}
                              onChange={(e) => setHostEmail(e.target.value)}
                              required
                            />
                          </label>
                          <label className="planner-field">
                            <span className="planner-label-forest">Dietary or spice preferences (optional)</span>
                            <input
                              type="text"
                              className="input-control-forest"
                              placeholder="e.g. Nut-free tray for 4 guests, mild shito on side"
                              value={dietaryNotes}
                              onChange={(e) => setDietaryNotes(e.target.value)}
                            />
                          </label>
                          <div style={{ display: 'grid', gap: '0.55rem', marginTop: '0.25rem' }}>
                            <button type="submit" className="btn-primary" disabled={bookingSubmitting}>
                              {bookingSubmitting
                                ? 'Locking date...'
                                : `Request booking · ${formatHubPrice(chargeTodayUsd, hub)}`}
                            </button>
                            <button type="button" className="btn-secondary-forest" onClick={handleAddEventToBag}>
                              <ShoppingBag size={15} /> Add directly to Store Bag
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  </div>
                </section>

                {/* D. INCLUDED STANDARDIZED MENU PREVIEW */}
                <section>
                  <div className="section-header" style={{ marginBottom: '1rem' }}>
                    <div>
                      <h2 className="subheading" style={{ fontSize: '1.35rem' }}>
                        What’s on the {playbook.title} table
                      </h2>
                      <p className="meta-line" style={{ marginTop: '0.25rem' }}>
                        {playbook.purpose} Tap any course to view the recipe &amp; allergens.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setHostSubTab('customize')}
                    >
                      Customize dishes
                    </button>
                  </div>
                  <div className="playbook-menu-grid">
                    {playbook.menu.map((course) => (
                      <div key={`${course.role}-${course.dish}`} className="playbook-course-card">
                        <span className="course-role-tag">{course.role}</span>
                        {course.recipeId && RECIPE_BY_ID[course.recipeId] ? (
                          <button
                            type="button"
                            className="course-dish-link"
                            onClick={() => onSelectRecipe(course.recipeId!)}
                          >
                            {course.dish}
                          </button>
                        ) : (
                          <strong style={{ fontSize: '1.02rem' }}>{course.dish}</strong>
                        )}
                        <p className="prose-muted" style={{ margin: 0, fontSize: 'var(--text-sm)' }}>
                          {course.reason}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {/* HOST SUB-TAB 2: CUSTOMIZE MENU ARCHITECT */}
            {hostSubTab === 'customize' && (
              <section className="host-planner-card" style={{ display: 'grid', gap: '1.5rem' }}>
                <div>
                  <h2 className="subheading" style={{ fontSize: '1.45rem' }}>
                    Custom Ghanaian table architect
                  </h2>
                  <p className="prose-muted" style={{ marginTop: '0.35rem' }}>
                    Swap dishes while keeping kitchen pacing effortless. Our guardrails prevent
                    double live-fire bottlenecks and balance bright, smoky, and cooling notes.
                  </p>
                </div>

                {architectWarnings.length > 0 && (
                  <div className="architect-warning-box">
                    {architectWarnings.map((w) => (
                      <div key={w} style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
                        <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="architect-form-grid">
                  <label className="planner-field">
                    <span className="planner-label">1. Starch / Rice Anchor</span>
                    <select className="select-control" value={customAnchor} onChange={(e) => setCustomAnchor(e.target.value)}>
                      {ALL_RECIPES.filter((r) => r.part === 'Rice & Beans' || r.part === 'Starches & Sides').map((r) => (
                        <option key={r.id} value={r.id}>{r.title}</option>
                      ))}
                    </select>
                  </label>
                  <label className="planner-field">
                    <span className="planner-label">2. Primary Hero Protein or Stew</span>
                    <select className="select-control" value={customHero} onChange={(e) => setCustomHero(e.target.value)}>
                      {ALL_RECIPES.filter((r) => r.part === 'Fish & Meat' || r.part === 'Fire Table' || r.part === 'Soups & Stews').map((r) => (
                        <option key={r.id} value={r.id}>{r.title}{r.liveFire ? ' (Live Fire)' : ''}</option>
                      ))}
                    </select>
                  </label>
                  <label className="planner-field">
                    <span className="planner-label">3. Optional Second Hero</span>
                    <select className="select-control" value={customSecondHero} onChange={(e) => setCustomSecondHero(e.target.value)}>
                      <option value="">None (Recommended for smooth pacing)</option>
                      {ALL_RECIPES.filter((r) => r.part === 'Fish & Meat' || r.part === 'Fire Table' || r.part === 'Soups & Stews').map((r) => (
                        <option key={r.id} value={r.id}>{r.title}{r.liveFire ? ' (Live Fire)' : ''}</option>
                      ))}
                    </select>
                  </label>
                  <label className="planner-field">
                    <span className="planner-label">4. Bright Balance / Side</span>
                    <select className="select-control" value={customBalance} onChange={(e) => setCustomBalance(e.target.value)}>
                      {ALL_RECIPES.filter((r) => r.part === 'Street Food & Sweets' || r.part === 'Starches & Sides').map((r) => (
                        <option key={r.id} value={r.id}>{r.title}</option>
                      ))}
                    </select>
                  </label>
                  <label className="planner-field">
                    <span className="planner-label">5. Table Drink</span>
                    <select className="select-control" value={customDrink} onChange={(e) => setCustomDrink(e.target.value)}>
                      {ALL_RECIPES.filter((r) => r.part === 'The Bar').map((r) => (
                        <option key={r.id} value={r.id}>{r.title}</option>
                      ))}
                    </select>
                  </label>
                  <label className="planner-field">
                    <span className="planner-label">6. Sweet Finish</span>
                    <select className="select-control" value={customDessert} onChange={(e) => setCustomDessert(e.target.value)}>
                      {ALL_RECIPES.filter((r) => r.part === 'Street Food & Sweets').map((r) => (
                        <option key={r.id} value={r.id}>{r.title}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <span className="planner-label" style={{ marginBottom: '0.5rem', display: 'block' }}>
                    Table condiments (pick 2–3)
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    {ALL_RECIPES.filter((r) => r.part === 'Foundations').map((r) => {
                      const active = customCondiments.includes(r.id);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          className={`filter-chip ${active ? 'active' : ''}`}
                          onClick={() =>
                            setCustomCondiments((prev) =>
                              prev.includes(r.id) ? prev.filter((id) => id !== r.id) : [...prev, r.id]
                            )
                          }
                        >
                          {r.title}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      const summary = [
                        RECIPE_BY_ID[customAnchor]?.title,
                        RECIPE_BY_ID[customHero]?.title,
                        customSecondHero ? RECIPE_BY_ID[customSecondHero]?.title : null,
                        RECIPE_BY_ID[customBalance]?.title,
                      ]
                        .filter(Boolean)
                        .join(', ');
                      setDietaryNotes(`Custom menu request: ${summary}`);
                      setHostSubTab('plan');
                      flashFeedback('Applied custom menu selections to your chef booking note');
                    }}
                  >
                    Attach custom menu to booking quote
                  </button>
                </div>
              </section>
            )}

            {/* HOST SUB-TAB 3: DIY RUNBOOK, BULK MANIFEST & WORKBACK CLOCK */}
            {hostSubTab === 'runbook' && (
              <div style={{ display: 'grid', gap: '1.75rem' }}>
                <section className="host-planner-card">
                  <div className="section-header" style={{ marginBottom: '1rem' }}>
                    <div>
                      <h2 className="subheading" style={{ fontSize: '1.35rem' }}>
                        Scaled grocery list · {playbook.title} ({guests} guests)
                      </h2>
                      <p className="meta-line" style={{ marginTop: '0.2rem' }}>
                        Measured in {hub.defaultUnit === 'metric' ? 'metric' : 'U.S.'} units with {playbook.leftoverTarget}.
                      </p>
                    </div>
                    <button type="button" className="btn-primary" onClick={handleExportBulkGroceryList}>
                      {marketAddedFeedback ? <Check size={15} /> : <ShoppingBag size={15} />}
                      {marketAddedFeedback ? 'Added to Fresh Market List' : 'Send to Fresh Market List'}
                    </button>
                  </div>

                  <div className="data-table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Ingredient</th>
                          <th>Scaled for {guests} guests</th>
                          <th>Store section</th>
                        </tr>
                      </thead>
                      <tbody>
                        {playbook.quantities.map((q) => (
                          <tr key={q.item}>
                            <td>
                              {q.recipeId && RECIPE_BY_ID[q.recipeId] ? (
                                <button
                                  type="button"
                                  className="inline-link-btn"
                                  onClick={() => onSelectRecipe(q.recipeId!)}
                                >
                                  {q.item}
                                </button>
                              ) : (
                                <strong>{q.item}</strong>
                              )}
                            </td>
                            <td className="tabular">
                              {hub.defaultUnit === 'metric' && q.metricPerGuest && q.metricUnit
                                ? formatScaledAmount(q.metricPerGuest, q.metricUnit, guests)
                                : formatScaledAmount(q.perGuestAmount, q.unit, guests)}
                            </td>
                            <td className="meta-line">{q.marketSection}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="host-planner-card">
                  <h2 className="subheading" style={{ fontSize: '1.35rem', marginBottom: '0.35rem' }}>
                    Step-by-step hosting timeline (Serve at {arrivalTime})
                  </h2>
                  <p className="meta-line" style={{ marginBottom: '1rem' }}>
                    Check off milestones as you prep. Every high-effort dish finishes ahead of arrival.
                  </p>
                  <div style={{ display: 'grid', gap: '0.65rem' }}>
                    {playbook.workback.map((step, idx) => {
                      const key = `${playbook.id}-${idx}`;
                      const done = Boolean(checkedSteps[key]);
                      const clock =
                        typeof step.offsetMinutesFromArrival === 'number'
                          ? formatClockFromOffset(arrivalHour, arrivalMinute, step.offsetMinutesFromArrival)
                          : step.offsetLabel;
                      return (
                        <label
                          key={key}
                          className={`runbook-step-row ${done ? 'is-done' : ''}`}
                        >
                          <input
                            type="checkbox"
                            checked={done}
                            onChange={() =>
                              setCheckedSteps((prev) => ({ ...prev, [key]: !prev[key] }))
                            }
                          />
                          <div style={{ display: 'grid', gap: '0.2rem' }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                              <span className="chef-tag-neutral">{step.phase}</span>
                              <strong className="tabular text-accent">{clock}</strong>
                            </div>
                            <span>{step.work}</span>
                            <span className="meta-line">Stop point: {step.stopPoint}</span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </section>

                <div className="runbook-two-col">
                  <section className="host-planner-card">
                    <h3 className="subheading" style={{ fontSize: '1.15rem', marginBottom: '0.75rem' }}>
                      Buffet station layout
                    </h3>
                    <div style={{ display: 'grid', gap: '0.75rem' }}>
                      {playbook.stations.map((st) => (
                        <div key={st.station} className="station-mini-card">
                          <strong>{st.station}</strong>
                          <div className="prose-muted" style={{ fontSize: 'var(--text-sm)' }}>{st.contains}</div>
                          <div className="meta-line">{st.rule}</div>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="host-planner-card">
                    <h3 className="subheading" style={{ fontSize: '1.15rem', marginBottom: '0.75rem' }}>
                      Food-safety &amp; delegation checkpoints
                    </h3>
                    <ul className="safety-check-list">
                      {playbook.foodSafety.map((rule) => (
                        <li key={rule}>
                          <ShieldCheck size={14} className="text-fresh" style={{ flexShrink: 0, marginTop: '3px' }} />
                          <span>{rule}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>
              </div>
            )}
          </>
        )}

        {/* ================================================================
            SURFACE 2: CHEF STUDIO · FOR PARTNERS (DEDICATED B2B PARTNER OS)
            ================================================================ */}
        {audienceMode === 'studio' && (
          <div style={{ display: 'grid', gap: '1.75rem' }}>
            {/* STUDIO PROFILE SWITCHER + PARTNER KPI STRIP */}
            <section className="studio-context-banner" aria-label="Active partner workspace summary">
              <div className="studio-context-top">
                <div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.65rem' }}>
                    <h2
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontSize: '1.65rem',
                        color: '#f6f6f2',
                        margin: 0,
                      }}
                    >
                      {activeStudioChef.kitchenName}
                    </h2>
                    <span className="studio-tier-badge">
                      <Award size={13} /> {activeStudioChef.tier} · {activeTierMeta.wholesaleDiscount}
                    </span>
                  </div>
                  <p style={{ margin: '0.3rem 0 0', color: 'var(--text-on-forest-muted)', fontSize: 'var(--text-sm)' }}>
                    Chef {activeStudioChef.name} · {activeStudioChef.neighborhood}, {activeStudioChef.city} · {activeStudioChef.bulkSupplyTier}
                  </p>
                </div>

                <label className="planner-field" style={{ minWidth: '250px' }}>
                  <span className="planner-label-forest">Preview partner studio</span>
                  <select
                    className="input-control-forest"
                    value={activeStudioChef.id}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setStudioChefId(nextId);
                      const matched = CERTIFIED_PARTNERS.find((p) => p.id === nextId);
                      if (matched) onChangeHub(matched.hubId);
                    }}
                  >
                    {CERTIFIED_PARTNERS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.kitchenName} ({p.city})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="studio-kpi-strip tabular">
                <div className="studio-kpi-tile">
                  <span className="studio-kpi-label">Completed events</span>
                  <strong>{activeStudioChef.completedEvents}</strong>
                  <span className="studio-kpi-sub">★ {activeStudioChef.rating.toFixed(1)} ({activeStudioChef.reviewCount} reviews)</span>
                </div>
                <div className="studio-kpi-tile">
                  <span className="studio-kpi-label">Repeat host rate</span>
                  <strong style={{ color: '#45b37c' }}>{activeStudioChef.repeatRatePct}%</strong>
                  <span className="studio-kpi-sub">Driven by QR table cards</span>
                </div>
                <div className="studio-kpi-tile">
                  <span className="studio-kpi-label">Active tier perk</span>
                  <strong>{activeTierMeta.wholesaleDiscount}</strong>
                  <span className="studio-kpi-sub">{activeStudioChef.tier} member</span>
                </div>
                <div className="studio-kpi-tile">
                  <span className="studio-kpi-label">Queued net payouts</span>
                  <strong>{formatHubPrice(upcomingChefPayoutUsd, hub)}</strong>
                  <span className="studio-kpi-sub">{studioOrders.length} active bookings</span>
                </div>
              </div>
            </section>

            {/* 5 STUDIO PILLARS NAVIGATION */}
            <div className="tab-strip" role="tablist" aria-label="Chef Studio workspace modules">
              {(
                [
                  ['bookings', 'Bookings & Repeat Clients'],
                  ['wholesale', 'Wholesale Bulk'],
                  ['kits', 'Freshness Kits'],
                  ['kitchens', 'Commercial Kitchens'],
                  ['tiers', 'Join & Tiers'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={studioTab === id}
                  className={`tab-item ${studioTab === id ? 'active' : ''}`}
                  onClick={() => setStudioTab(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* STUDIO TAB 1: BOOKINGS, REPEAT CLIENTS & DIRECT BULK RESTOCK */}
            {studioTab === 'bookings' && (
              <section style={{ display: 'grid', gap: '1.15rem' }}>
                <div className="marketplace-header-row">
                  <div>
                    <h3 className="subheading" style={{ fontSize: '1.35rem' }}>
                      Upcoming bookings &amp; repeat hosts
                    </h3>
                    <p className="meta-line" style={{ marginTop: '0.2rem' }}>
                      Advance fulfillment checkpoints, review your net chef payout, and auto-load bulk bases for any event in one tap.
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '0.45rem' }}>
                    <button
                      type="button"
                      className={`filter-chip ${ordersScope === 'all' ? 'active' : ''}`}
                      onClick={() => setOrdersScope('all')}
                    >
                      All Network Orders ({orders.length})
                    </button>
                    <button
                      type="button"
                      className={`filter-chip ${ordersScope === 'hub' ? 'active' : ''}`}
                      onClick={() => setOrdersScope('hub')}
                    >
                      {hub.name} Only
                    </button>
                  </div>
                </div>

                <div className="studio-orders-grid">
                  {studioOrders.map((ord) => (
                    <article key={ord.id} className="studio-order-card">
                      <div className="studio-order-head">
                        <div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
                            <span className="chef-tag-neutral tabular">{ord.id}</span>
                            {ord.repeatClientNote && (
                              <span className="repeat-host-pill">
                                <Repeat size={11} /> {ord.repeatClientNote}
                              </span>
                            )}
                          </div>
                          <h4 className="subheading" style={{ fontSize: '1.15rem', marginTop: '0.45rem' }}>
                            {ord.eventName}
                          </h4>
                          <div className="meta-line">
                            Host: <strong>{ord.hostName || 'Verified Host'}</strong> · {ord.partnerName} · {ord.city}
                          </div>
                        </div>

                        <div style={{ textAlign: 'right' }}>
                          <div className="meta-line tabular">{ord.eventDateLabel}</div>
                          <strong className="tabular" style={{ fontSize: '1.05rem' }}>
                            {ord.guests} guests
                          </strong>
                        </div>
                      </div>

                      {/* Partner's own transparent earnings summary (appropriate in Chef Studio) */}
                      <div className="chef-earnings-bar tabular">
                        <div>
                          <span className="meta-line">Booking total</span>
                          <strong>{formatHubPrice(ord.orderTotalUsd, hub)}</strong>
                        </div>
                        <div>
                          <span className="meta-line">Wholesale bases</span>
                          <strong>−{formatHubPrice(ord.bulkSupplyRevenueUsd, hub)}</strong>
                        </div>
                        <div>
                          <span className="meta-line">Your net chef payout</span>
                          <strong className="text-fresh">{formatHubPrice(ord.partnerPayoutUsd, hub)}</strong>
                        </div>
                      </div>

                      <div className="studio-order-actions">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <span className="stage-status-pill">{ord.stage}</span>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ height: '36px', padding: '0 0.85rem' }}
                            onClick={() => void handleAdvanceOrder(ord.id)}
                          >
                            Advance checkpoint
                          </button>
                        </div>

                        <button
                          type="button"
                          className="btn-primary"
                          style={{ height: '36px', padding: '0 0.9rem' }}
                          onClick={() => handleAutoLoadBulkForOrder(ord)}
                        >
                          <Package size={14} /> Auto-load bulk supply ({ord.guests}g)
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* STUDIO TAB 2: WHOLESALE BULK DISCOVERY & ORDERING */}
            {studioTab === 'wholesale' && (
              <section style={{ display: 'grid', gap: '1.25rem' }}>
                <div className="wholesale-sizer-bar">
                  <div>
                    <h3 className="subheading" style={{ fontSize: '1.35rem' }}>
                      Wholesale bulk discovery &amp; ordering
                    </h3>
                    <p className="meta-line" style={{ marginTop: '0.2rem' }}>
                      Save 3+ hours of stove reduction per event with restaurant-grade Va Dunu bases and 20-guest cases.
                    </p>
                  </div>

                  <div className="auto-sizer-control">
                    <label htmlFor="bulk-autosizer" className="planner-label">
                      <Users size={14} className="text-accent" /> Auto-size for event:
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <input
                        id="bulk-autosizer"
                        type="range"
                        min={10}
                        max={120}
                        step={10}
                        value={autoSizeGuests}
                        onChange={(e) => setAutoSizeGuests(Number(e.target.value))}
                        style={{ accentColor: 'var(--accent)', width: '130px' }}
                      />
                      <strong className="tabular text-accent">{autoSizeGuests} guests</strong>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                  {(['All', 'Stew & Sauce Bases', 'Event Meal Cases', 'Origin Oils & Grains', 'Spice Tins'] as const).map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        className={`filter-chip ${wholesaleCategory === cat ? 'active' : ''}`}
                        onClick={() => setWholesaleCategory(cat)}
                      >
                        {cat}
                      </button>
                    )
                  )}
                </div>

                <div className="studio-catalog-grid">
                  {filteredWholesale.map((item) => {
                    const recommendedQty = Math.max(1, Math.ceil(autoSizeGuests / item.servesGuests));
                    const savingsPct = Math.round(
                      ((item.retailCompareUsd - item.wholesalePriceUsd) / item.retailCompareUsd) * 100
                    );
                    return (
                      <article key={item.id} className="studio-product-card">
                        <div className="studio-product-media">
                          <img src={item.image} alt={item.name} />
                          <span className="savings-pill">Save {savingsPct}% wholesale</span>
                          <span className="storage-pill">{item.storage} · {item.shelfLife}</span>
                        </div>
                        <div className="studio-product-body">
                          <div className="meta-line">{item.category} · {item.moqLabel}</div>
                          <h4 className="subheading" style={{ fontSize: '1.1rem' }}>{item.name}</h4>
                          <p className="prose-muted" style={{ margin: 0, fontSize: 'var(--text-sm)' }}>
                            {item.description}
                          </p>
                          <div className="meta-line tabular">
                            Pack: <strong>{item.packSize}</strong> · Serves ~{item.servesGuests} guests
                          </div>
                          <div className="autosize-hint-pill tabular">
                            Recommended for {autoSizeGuests} guests: <strong>{recommendedQty} pack{recommendedQty > 1 ? 's' : ''}</strong>
                          </div>
                          <div className="studio-product-footer">
                            <div className="tabular">
                              <strong style={{ fontSize: '1.15rem' }}>
                                {formatHubPrice(item.wholesalePriceUsd, hub)}
                              </strong>{' '}
                              <span className="meta-line" style={{ textDecoration: 'line-through' }}>
                                {formatHubPrice(item.retailCompareUsd, hub)}
                              </span>
                            </div>
                            <button
                              type="button"
                              className="btn-primary"
                              style={{ height: '38px', padding: '0 0.9rem' }}
                              onClick={() => handleAddWholesaleItem(item, recommendedQty)}
                            >
                              Add {recommendedQty}× to bag
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* STUDIO TAB 3: BRANDED FRESHNESS, TRANSPORT & QR REBOOK KITS */}
            {studioTab === 'kits' && (
              <section style={{ display: 'grid', gap: '1.25rem' }}>
                <div>
                  <h3 className="subheading" style={{ fontSize: '1.35rem' }}>
                    Branded freshness transport, QR seals &amp; takeaway kits
                  </h3>
                  <p className="meta-line" style={{ marginTop: '0.2rem' }}>
                    Keep Jollof above 150°F in transit, pass live-fire safety inspections effortlessly, and turn every event guest into a repeat host via QR table cards.
                  </p>
                </div>

                <div className="studio-catalog-grid">
                  {BRANDED_FRESHNESS_KITS.map((kit) => {
                    const hasRent = typeof kit.rentPerEventUsd === 'number';
                    const activePlan = hasRent ? kitPlanById[kit.id] || 'rent' : 'buy';
                    const activePriceUsd =
                      activePlan === 'rent' && kit.rentPerEventUsd
                        ? kit.rentPerEventUsd
                        : kit.buyPriceUsd;

                    return (
                      <article key={kit.id} className="studio-product-card">
                        <div className="studio-product-media">
                          <img src={kit.image} alt={kit.name} />
                          <span className="storage-pill">{kit.category}</span>
                        </div>
                        <div className="studio-product-body">
                          <h4 className="subheading" style={{ fontSize: '1.12rem' }}>{kit.name}</h4>
                          <p className="prose-muted" style={{ margin: 0, fontSize: 'var(--text-sm)' }}>
                            {kit.tagline}
                          </p>

                          <ul className="kit-included-list">
                            {kit.whatsIncluded.map((line) => (
                              <li key={line}>
                                <Check size={13} className="text-fresh" style={{ flexShrink: 0, marginTop: '3px' }} />
                                <span>{line}</span>
                              </li>
                            ))}
                          </ul>

                          {kit.viralGrowthNote && (
                            <div className="viral-growth-callout">
                              <QrCode size={15} style={{ flexShrink: 0, marginTop: '2px' }} />
                              <span>{kit.viralGrowthNote}</span>
                            </div>
                          )}

                          {hasRent && (
                            <div className="segmented-control" role="radiogroup" aria-label={`Buy or rent ${kit.name}`}>
                              <button
                                type="button"
                                className={`segmented-option ${activePlan === 'rent' ? 'active' : ''}`}
                                onClick={() =>
                                  setKitPlanById((prev) => ({ ...prev, [kit.id]: 'rent' }))
                                }
                              >
                                Rent / event ({formatHubPrice(kit.rentPerEventUsd!, hub)})
                              </button>
                              <button
                                type="button"
                                className={`segmented-option ${activePlan === 'buy' ? 'active' : ''}`}
                                onClick={() =>
                                  setKitPlanById((prev) => ({ ...prev, [kit.id]: 'buy' }))
                                }
                              >
                                Buy outright ({formatHubPrice(kit.buyPriceUsd, hub)})
                              </button>
                            </div>
                          )}

                          <div className="studio-product-footer">
                            <div className="tabular">
                              <strong style={{ fontSize: '1.15rem' }}>
                                {formatHubPrice(activePriceUsd, hub)}
                              </strong>
                              <span className="meta-line">
                                {activePlan === 'rent' ? ' / event' : ' outright'}
                              </span>
                            </div>
                            <button
                              type="button"
                              className="btn-primary"
                              style={{ height: '38px', padding: '0 0.95rem' }}
                              onClick={() => handleAddFreshnessKit(kit)}
                            >
                              <Truck size={14} /> {activePlan === 'rent' ? 'Rent kit' : 'Buy kit'}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* STUDIO TAB 4: LICENSED COMMERCIAL COMMISSARY KITCHENS */}
            {studioTab === 'kitchens' && (
              <section style={{ display: 'grid', gap: '1.25rem' }}>
                <div className="wholesale-sizer-bar">
                  <div>
                    <h3 className="subheading" style={{ fontSize: '1.35rem' }}>
                      Licensed commercial commissary kitchens
                    </h3>
                    <p className="meta-line" style={{ marginTop: '0.2rem' }}>
                      Scale from home cooking to 120-guest corporate &amp; wedding bookings without a multi-year lease. Direct walk-in bulk drops included.
                    </p>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center' }}>
                    <div className="segmented-control" role="radiogroup" aria-label="Commissary plan type">
                      <button
                        type="button"
                        className={`segmented-option ${commissaryPlan === 'shift' ? 'active' : ''}`}
                        onClick={() => setCommissaryPlan('shift')}
                      >
                        Hourly Shift Booking
                      </button>
                      <button
                        type="button"
                        className={`segmented-option ${commissaryPlan === 'monthly-pass' ? 'active' : ''}`}
                        onClick={() => setCommissaryPlan('monthly-pass')}
                      >
                        Monthly Pro Prep Pass (20 hrs)
                      </button>
                    </div>

                    <button
                      type="button"
                      className={`filter-chip ${commissaryScope === 'all' ? 'active' : ''}`}
                      onClick={() =>
                        setCommissaryScope((s) => (s === 'hub' ? 'all' : 'hub'))
                      }
                    >
                      {commissaryScope === 'hub' ? `Show all 6 hubs (${COMMISSARY_KITCHENS.length})` : `Only ${hub.name}`}
                    </button>
                  </div>
                </div>

                {commissaryReceipt && (
                  <div className="commissary-receipt-banner" role="status">
                    <CheckCircle2 size={18} style={{ color: '#45b37c', flexShrink: 0 }} />
                    <div>
                      <strong>
                        Commissary bay reserved · {commissaryReceipt.id}
                      </strong>
                      <div className="meta-line" style={{ color: 'var(--text-on-forest-muted)' }}>
                        {commissaryReceipt.kitchenName} · {commissaryReceipt.shiftLabel} on {commissaryReceipt.shiftDate}
                        {commissaryReceipt.walkInBulkDrop ? ' · Walk-in bulk drop scheduled' : ''}
                      </div>
                    </div>
                  </div>
                )}

                <div className="studio-catalog-grid">
                  {visibleCommissaries.map((kitchen) => {
                    const selectedShiftId = shiftByKitchen[kitchen.id] || 'morning';
                    const shift =
                      kitchen.shifts.find((s) => s.id === selectedShiftId) || kitchen.shifts[0];
                    const shiftTotalUsd = kitchen.hourlyPartnerUsd * shift.hours;
                    const displayTotalUsd =
                      commissaryPlan === 'monthly-pass' ? kitchen.monthlyPassUsd : shiftTotalUsd;
                    const walkInChecked = walkInDropByKitchen[kitchen.id] ?? true;

                    return (
                      <article key={kitchen.id} className="studio-product-card">
                        <div className="studio-product-media">
                          <img src={kitchen.image} alt={kitchen.name} />
                          <span className="savings-pill">
                            Partner rate {formatHubPrice(kitchen.hourlyPartnerUsd, hub)}/hr
                          </span>
                          <span className="storage-pill">{kitchen.city}</span>
                        </div>
                        <div className="studio-product-body">
                          <div className="verified-badge-pill" style={{ alignSelf: 'flex-start' }}>
                            <Building2 size={12} /> {kitchen.licenseBadge}
                          </div>
                          <h4 className="subheading" style={{ fontSize: '1.15rem' }}>
                            {kitchen.name}
                          </h4>
                          <div className="meta-line">
                            <MapPin size={12} style={{ verticalAlign: 'middle' }} /> {kitchen.neighborhood}
                          </div>
                          <p className="prose-muted" style={{ margin: 0, fontSize: 'var(--text-sm)' }}>
                            {kitchen.notes}
                          </p>

                          <div className="chef-dish-tags">
                            {kitchen.equipment.map((eq) => (
                              <span key={eq} className="chef-tag-neutral">
                                {eq}
                              </span>
                            ))}
                          </div>

                          {commissaryPlan === 'shift' ? (
                            <div style={{ display: 'grid', gap: '0.55rem' }}>
                              <div className="commissary-shift-row">
                                <label className="planner-field" style={{ flex: 1 }}>
                                  <span className="planner-label">Shift date</span>
                                  <input
                                    type="date"
                                    className="input-control tabular"
                                    value={commissaryDate}
                                    onChange={(e) => setCommissaryDate(e.target.value)}
                                  />
                                </label>
                                <label className="planner-field" style={{ flex: 1.4 }}>
                                  <span className="planner-label">Prep block</span>
                                  <select
                                    className="select-control"
                                    value={selectedShiftId}
                                    onChange={(e) =>
                                      setShiftByKitchen((prev) => ({
                                        ...prev,
                                        [kitchen.id]: e.target.value as 'morning' | 'afternoon' | 'fullday',
                                      }))
                                    }
                                  >
                                    {kitchen.shifts.map((s) => (
                                      <option key={s.id} value={s.id}>
                                        {s.label} ({s.hours}h)
                                      </option>
                                    ))}
                                  </select>
                                </label>
                              </div>
                            </div>
                          ) : (
                            <div className="autosize-hint-pill tabular">
                              Includes <strong>{kitchen.monthlyPassHours} hrs/month</strong> flexible booking + priority cold-room receiving (save vs. {formatHubPrice(kitchen.hourlyWalkInUsd, hub)}/hr walk-in)
                            </div>
                          )}

                          <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={walkInChecked}
                              onChange={(e) =>
                                setWalkInDropByKitchen((prev) => ({
                                  ...prev,
                                  [kitchen.id]: e.target.checked,
                                }))
                              }
                              style={{ marginTop: '3px' }}
                            />
                            <span>Drop my Va Dunu wholesale order straight into this kitchen’s walk-in cooler</span>
                          </label>

                          <div className="studio-product-footer">
                            <div className="tabular">
                              <strong style={{ fontSize: '1.15rem' }}>
                                {formatHubPrice(displayTotalUsd, hub)}
                              </strong>{' '}
                              <span className="meta-line">
                                {commissaryPlan === 'monthly-pass'
                                  ? '/ month'
                                  : `(${shift.hours} hrs · vs ${formatHubPrice(kitchen.hourlyWalkInUsd * shift.hours, hub)} walk-in)`}
                              </span>
                            </div>
                            <button
                              type="button"
                              className="btn-primary"
                              style={{ height: '38px', padding: '0 0.95rem' }}
                              disabled={reservingKitchenId === kitchen.id}
                              onClick={() => void handleReserveCommissary(kitchen)}
                            >
                              {reservingKitchenId === kitchen.id
                                ? 'Reserving...'
                                : commissaryPlan === 'monthly-pass'
                                  ? 'Activate Pass'
                                  : 'Reserve Shift'}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* STUDIO TAB 5: PARTNER TIERS & APPLICATION */}
            {studioTab === 'tiers' && (
              <section style={{ display: 'grid', gap: '1.75rem' }}>
                <div>
                  <h3 className="subheading" style={{ fontSize: '1.35rem' }}>
                    Partner progression &amp; guild perks
                  </h3>
                  <p className="meta-line" style={{ marginTop: '0.2rem' }}>
                    Grow from your first verified gathering to Guild Master status with deeper wholesale discounts and commissary credits.
                  </p>
                </div>

                <div className="tiers-grid">
                  {PARTNER_TIERS.map((tier) => (
                    <article
                      key={tier.tier}
                      className={`tier-card ${activeStudioChef.tier === tier.tier ? 'is-current' : ''}`}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h4 className="subheading" style={{ fontSize: '1.2rem' }}>{tier.tier}</h4>
                        <span className="savings-pill" style={{ position: 'static' }}>{tier.wholesaleDiscount}</span>
                      </div>
                      <div className="meta-line">{tier.requirement}</div>
                      <ul className="kit-included-list" style={{ marginTop: '0.5rem' }}>
                        {tier.perks.map((perk) => (
                          <li key={perk}>
                            <Check size={13} className="text-fresh" style={{ flexShrink: 0, marginTop: '3px' }} />
                            <span>{perk}</span>
                          </li>
                        ))}
                      </ul>
                    </article>
                  ))}
                </div>

                <div className="host-planner-card">
                  <h3 className="subheading" style={{ fontSize: '1.3rem', marginBottom: '0.35rem' }}>
                    Apply to join the Va Dunu Chef Network
                  </h3>
                  <p className="prose-muted" style={{ margin: '0 0 1.25rem', fontSize: 'var(--text-sm)' }}>
                    Whether you run an established catering brand or want to launch your Ghanaian food business using our licensed commissaries, apply in 60 seconds.
                  </p>

                  {partnerAppSubmitted ? (
                    <div className="inline-toast-banner" role="status">
                      <CheckCircle2 size={16} />
                      <span>
                        Application received ({partnerAppSubmitted}). Our {hub.name} culinary team will reach out within 48 hours to schedule your tasting verification.
                      </span>
                    </div>
                  ) : (
                    <form
                      className="partner-app-grid"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!partnerAppName.trim()) return;
                        try {
                          const res = await submitPartnerApplication({
                          kitchenName: partnerAppName.trim(),
                          city: partnerAppCity.trim() || hub.cities[0] || hub.name,
                          hubId: hub.id,
                          email: partnerAppEmail.trim() || undefined,
                        });
                          setPartnerAppSubmitted(res.id);
                        } catch {
                          window.alert('Va Dunu is in preview. This action is not available yet; nothing was submitted or charged.');
                        }
                      }}
                    >
                      <label className="planner-field">
                        <span className="planner-label">Chef or Kitchen Name</span>
                        <input
                          type="text"
                          className="input-control"
                          placeholder="e.g. Gold Coast Hearth Catering"
                          value={partnerAppName}
                          onChange={(e) => setPartnerAppName(e.target.value)}
                          required
                        />
                      </label>
                      <label className="planner-field">
                        <span className="planner-label">Operating City</span>
                        <input
                          type="text"
                          className="input-control"
                          value={partnerAppCity}
                          onChange={(e) => setPartnerAppCity(e.target.value)}
                          required
                        />
                      </label>
                      <label className="planner-field">
                        <span className="planner-label">Email Address</span>
                        <input
                          type="email"
                          className="input-control"
                          placeholder="chef@kitchen.com"
                          value={partnerAppEmail}
                          onChange={(e) => setPartnerAppEmail(e.target.value)}
                          required
                        />
                      </label>
                      <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                        <button type="submit" className="btn-primary" style={{ width: '100%' }}>
                          Submit partner application
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
