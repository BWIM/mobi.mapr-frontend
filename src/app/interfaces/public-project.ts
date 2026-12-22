import { ShareDefaultView, ShareFeatures } from './share';

/** Headline number for the whole project, e.g. "78 % reach a bakery within 15 minutes". */
export interface PublicProjectHeadline {
  value: number;
  unit: string;
  text: string;
}

/** Bright spot of a project: a place with a positive fact and a map view to open. */
export interface PublicProjectHighlight {
  title: string;
  /** May contain `{value}`, replaced by the locale-formatted `value`. */
  text: string;
  value: number | null;
  /** Complete dashboard view (share default view with the bright spot laid over it). */
  view: ShareDefaultView;
}

/** Theme of the catalog visitors filter by; independent of the (organisational) project groups. */
export interface PublicProjectTopic {
  slug: string;
  name: string;
  order: number;
}

/** One card of the public project catalog (GET /public-projects/), in the requested language. */
export interface PublicProject {
  share_key: string;
  project_id: number;
  display_name: string;
  description: string;
  /** Shown as a large card at the top ("In focus"). */
  featured: boolean;
  /** `null` = no theme: only listed under "all". */
  topic: PublicProjectTopic | null;
  /** Question the project answers; the card's headline. */
  question: string;
  headline: PublicProjectHeadline | null;
  highlight: PublicProjectHighlight | null;
  groups: { id: number; display_name: string }[];
  profiles: { id: number; display_name: string }[];
  /** `null` = no restriction (all states the data covers). */
  states: { id: number; name: string }[] | null;
  features: ShareFeatures;
  blog_url: string | null;
  license_info: string | null;
  created: string;
  updated: string;
  expire: string | null;
}
