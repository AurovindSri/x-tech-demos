import type { ComponentType } from "react";

/**
 * One public post becomes one topic page.
 *
 * Add a file under src/topics/ that default-exports a Topic.
 * The home page, filters, and routes pick it up automatically.
 * Full field notes live in the README under "Topic schema".
 */
export type TopicCategory =
  | "AI"
  | "Software Engineering"
  | "Dev Tools"
  | "Tech Tips"
  | "Machine Learning";

export type LinkedResource = {
  label: string;
  url: string;
};

export type HowStep = {
  title: string;
  body: string;
};

export type TopicSource = {
  /** Public post URL, https://x.com/<author>/status/<id> */
  postUrl: string;
  authorUsername: string;
  /** ISO-8601 timestamp from the post */
  createdAt: string;
  /** Public post text, shown as the source excerpt */
  fullText: string;
  /** URLs the post itself linked, excluding the post URL */
  linkedResources: LinkedResource[];
};

export type Topic = {
  /** URL segment. Lowercase letters, digits, and hyphens. Unique. */
  slug: string;
  title: string;
  /** One or two sentences for the home card */
  summary: string;
  category: TopicCategory;
  /** Extra words the home search can match */
  tags: string[];
  /** Home-card order. Lower numbers appear first. */
  order: number;
  whatItIs: string[];
  whyItMatters: {
    paragraphs: string[];
    uses: string[];
  };
  howItWorks: {
    intro: string;
    steps: HowStep[];
  };
  source: TopicSource;
  /** Step diagram or animation for How it works. Receives the active step index. */
  Diagram: ComponentType<{ step: number }>;
  /** Browser-only interactive demo. No network calls. */
  Demo: ComponentType;
};

export const CATEGORIES: TopicCategory[] = [
  "AI",
  "Software Engineering",
  "Dev Tools",
  "Tech Tips",
  "Machine Learning",
];
