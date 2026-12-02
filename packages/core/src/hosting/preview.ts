import { CERTIFIED_PARTNERS } from '../data/partners';
import { HOSTING_PLAYBOOKS } from '../data/playbooks';
import type { GlobalHubId } from '../types/cookbook';

export type HostingService = 'dropoff' | 'livefire' | 'cook';
export const HOSTING_SERVICES: { id: HostingService; label: string; description: string }[] = [
  { id: 'dropoff', label: 'Chef-prepared food', description: 'A beautiful spread delivered ready to serve.' },
  { id: 'livefire', label: 'Cook at my event', description: 'A cook prepares selected dishes on site.' },
  { id: 'cook', label: 'I’ll cook', description: 'Plan a menu and make it yourself.' },
];

export interface HostingBrief {
  hubId: GlobalHubId;
  city: string;
  guests: number;
  menuId: string;
  service: HostingService;
  plantForward: boolean;
  date: string;
}

export interface HostingSample {
  id: string;
  kitchenName: string;
  city: string;
  image: string;
  dishes: string[];
  capacity: number;
  kind: 'example';
}

// The existing directory is design fixture data, not verified suppliers.
// Project only the fields needed for public discovery; never expose operational metrics.
export function hostingSampleCities(hubId: GlobalHubId): string[] {
  return [...new Set(CERTIFIED_PARTNERS.filter(p => p.hubId === hubId).map(p => p.city))].sort();
}

export function hostingSamples(brief: HostingBrief): HostingSample[] {
  if (brief.service === 'cook' || !brief.city.trim() || !Number.isInteger(brief.guests) || brief.guests < 1) return [];
  return CERTIFIED_PARTNERS.filter(p => p.hubId === brief.hubId &&
    p.city.trim().toLowerCase() === brief.city.trim().toLowerCase() &&
    p.maxGuests >= brief.guests &&
    (brief.service !== 'livefire' || p.liveFireCertified) &&
    (!brief.plantForward || p.plantForwardOptions)
  ).map(p => ({ id: p.id, kitchenName: p.kitchenName, city: p.city, image: p.image,
    dishes: [...p.featuredDishes], capacity: p.maxGuests, kind: 'example' }));
}

export function hostingMenu(menuId: string) {
  const p = HOSTING_PLAYBOOKS.find(p => p.id === menuId);
  return p ? { id: p.id, title: p.title, image: p.image, guestRange: p.guestRange,
    dishes: p.menu.filter(m => m.role !== 'Optional adult drink').map(m => ({ name: m.dish, recipeId: m.recipeId })) } : undefined;
}

export function hostingBriefSummary(brief: HostingBrief): string {
  const menu = hostingMenu(brief.menuId);
  const service = HOSTING_SERVICES.find(s => s.id === brief.service);
  return [
    'My Va Dunu gathering plan — not a booking',
    brief.city || 'Location to be decided',
    brief.date || 'Date to be decided',
    brief.guests + ' guests',
    service?.label || 'Service to be decided',
    menu?.title || 'Menu to be decided',
    ...(menu?.dishes.map(d => '• ' + d.name) || []),
    brief.plantForward ? 'Plant-forward options requested; confirm ingredients and allergens.' : 'Confirm dietary needs and allergens before ordering.',
  ].join('\n');
}

export const CHEF_STUDIO_CAPABILITIES = [
  { title: 'Bookings & customers', description: 'Manage enquiries, quotes, availability and repeat customers.' },
  { title: 'Menus & production', description: 'Plan quantities, preparation, costs and service.' },
  { title: 'Wholesale & equipment', description: 'Source ingredients, prepared bases and professional tools.' },
  { title: 'Freshness & logistics', description: 'Coordinate packaging, temperature records and delivery.' },
  { title: 'Kitchen access', description: 'Find suitable commercial kitchen capacity.' },
] as const;
