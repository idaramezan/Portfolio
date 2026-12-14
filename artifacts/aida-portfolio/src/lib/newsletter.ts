export type StudioLetterContext =
  | "home"
  | "turkiye"
  | "international"
  | "newsletter"
  | "studio-letter"
  | "footer";

export const NEWSLETTER_SOURCE: Record<StudioLetterContext, string> = {
  home: "homepage",
  turkiye: "turkiye-shop",
  international: "international-shop",
  newsletter: "newsletter-page",
  "studio-letter": "studio-letter-page",
  footer: "footer",
};

export function normalizeNewsletterEmail(value: string) {
  return value.trim().toLowerCase();
}

export function isValidNewsletterEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeNewsletterEmail(value));
}
