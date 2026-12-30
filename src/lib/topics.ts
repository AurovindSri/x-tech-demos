import { CATEGORIES, type Topic } from "./types";

const modules = import.meta.glob<{ default: Topic }>("../topics/*.tsx", {
  eager: true,
});

function assertTopic(topic: Topic, path: string): void {
  const required: (keyof Topic)[] = [
    "slug",
    "title",
    "summary",
    "category",
    "tags",
    "order",
    "whatItIs",
    "whyItMatters",
    "howItWorks",
    "source",
    "Diagram",
    "Demo",
  ];
  for (const key of required) {
    if (topic[key] === undefined || topic[key] === null) {
      throw new Error(`Topic ${path} is missing "${key}"`);
    }
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(topic.slug)) {
    throw new Error(`Topic ${path} has an invalid slug "${topic.slug}"`);
  }
}

const loaded: Topic[] = Object.entries(modules).map(([path, mod]) => {
  const topic = mod.default;
  assertTopic(topic, path);
  return topic;
});

const slugs = new Set<string>();
for (const topic of loaded) {
  if (slugs.has(topic.slug)) {
    throw new Error(`Duplicate topic slug "${topic.slug}"`);
  }
  slugs.add(topic.slug);
}

/** Every topic module, sorted for the home page. */
export const topics: Topic[] = loaded.sort((a, b) => a.order - b.order);

export function getTopic(slug: string): Topic | undefined {
  return topics.find((topic) => topic.slug === slug);
}

export function categoriesInUse(): string[] {
  const present = new Set(topics.map((topic) => topic.category));
  const known = CATEGORIES.filter((category) => present.has(category));
  const extra = [...present].filter((category) => !CATEGORIES.includes(category));
  return [...known, ...extra];
}
