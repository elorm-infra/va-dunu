export const BRAND_NAME = 'Va Dunu' as const;
export const BRAND_IMPRINT = 'The Ghana Table' as const;
export const BRAND_LOCKUP = `${BRAND_NAME} · ${BRAND_IMPRINT}` as const;

export const BRAND_HIERARCHY = {
  primaryName: BRAND_NAME,
  editorialImprint: BRAND_IMPRINT,
  lockup: BRAND_LOCKUP,
  primaryUppercase: 'VA DUNU',
  imprintUppercase: 'THE GHANA TABLE',
  lockupUppercase: 'VA DUNU · THE GHANA TABLE',
} as const;

export function formatHomeTitle(tagline: string): string {
  return `${BRAND_NAME} | ${tagline}`;
}

export function formatPageTitle(pageTitle: string): string {
  return `${pageTitle} | ${BRAND_NAME}`;
}

export function formatRecipeShareTitle(recipeTitle: string): string {
  return formatPageTitle(recipeTitle);
}

export function formatRecipeShareMessage(recipeTitle: string, promise: string): string {
  return `${recipeTitle} — ${promise} (${BRAND_NAME})`;
}

export function formatEditorialCallout(label: string): string {
  return `${BRAND_LOCKUP} / ${label}`;
}

export function formatEditorialKicker(label: string): string {
  return `${BRAND_LOCKUP} · ${label}`;
}

export function formatEditorialAriaLabel(subject: string): string {
  return `${BRAND_LOCKUP} ${subject}`;
}
