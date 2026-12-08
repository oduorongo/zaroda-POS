import data from "./industries.json";

/** One industry page: the same content as that industry's printed flyer (marketing/flyers/src/flyers.mjs, exported by its build). */
export interface Industry {
  slug: string;
  file: string;
  eyebrow: string;
  headline: string;
  quote: boolean;
  sub: string;
  sample: string;
  demoLabel?: string;
  mock: string;
  gets: string[];
  stepsTitle?: string;
  steps: [string, string][];
  plans: { name: string; popular?: boolean | string; price: string; per?: string; alt?: string; feats: string[] }[];
  planNote: string;
  url: string;
  cta: string;
}

export const INDUSTRIES = data as Industry[];
export const industry = (slug: string) => INDUSTRIES.find((i) => i.slug === slug);
export const plain = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&ldquo;|&rdquo;/g, '"').replace(/&amp;/g, "&");
/** zarodashop.com links stay on this site; the rest (Build, Shamba, ...) go to their own sites. */
export const href = (url: string) => url.replace(/^https:\/\/zarodashop\.com/, "") || "/";
