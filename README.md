# Tech Demo Lab

Tech Demo Lab is a static web app. Each page teaches one idea from a public X post: what it is, why it matters, how it works, and a simulation you can run in the browser.

Demos do not call APIs, models, clusters, or databases. There are no API keys and no backend.

## Run locally

```bash
npm install
npm run dev
```

```bash
npm run build
npm run preview
```

## How topics are loaded

Every file matching `src/topics/*.tsx` is a topic. `src/lib/topics.ts` loads them with `import.meta.glob`, checks the required fields, and sorts by `order`.

The home page, category filters, and `/topics/:slug` routes all read that list. You do not edit a registry when you add a topic.

## Topic schema

A topic file default-exports one object that matches `Topic` in `src/lib/types.ts`.

| Field | Type | Meaning |
| --- | --- | --- |
| `slug` | string | URL segment. Lowercase letters, digits, and hyphens. Must be unique. The page is `/topics/<slug>`. |
| `title` | string | Page title and card title. |
| `summary` | string | One or two sentences on the home card and under the page title. |
| `category` | string | Filter label. Current values: `AI`, `Software Engineering`, `Dev Tools`, `Tech Tips`, `Machine Learning`. A new category string also works; the home page lists whatever categories the topic files use. To keep the type narrow, add the new name to `TopicCategory` in `src/lib/types.ts`. |
| `tags` | string[] | Extra words for the home search box. |
| `order` | number | Home-card order. Lower numbers appear first. |
| `whatItIs` | string[] | Paragraphs for **What it is**. |
| `whyItMatters.paragraphs` | string[] | Paragraphs for **Why it matters and where it's used**. |
| `whyItMatters.uses` | string[] | Short bullets of places the idea shows up. |
| `howItWorks.intro` | string | Lead-in for **How it works**. |
| `howItWorks.steps` | `{ title, body }[]` | Ordered steps. The diagram receives the active step index. |
| `source.postUrl` | string | Public post URL. |
| `source.authorUsername` | string | Author handle, without `@`. |
| `source.createdAt` | string | ISO-8601 timestamp. |
| `source.fullText` | string | Public post text. |
| `source.linkedResources` | `{ label, url }[]` | URLs the post linked, such as an article, image, or video. |
| `Diagram` | component | `({ step }: { step: number }) => JSX`. Shown beside the steps. |
| `Demo` | component | Interactive simulation for **Try it**. Browser only. |

`src/components/FlowDiagram.tsx` is a small helper for node-and-edge diagrams. A topic may draw its diagram any other way.

## How to add a topic

New bookmarks can become pages by adding one file.

1. Copy an existing file in `src/topics/`, for example `src/topics/agent-harnesses.tsx`, to a new name such as `src/topics/my-new-topic.tsx`.
2. Change `slug`, `title`, `summary`, `category`, `tags`, and `order`.
3. Replace the lesson text: `whatItIs`, `whyItMatters`, and `howItWorks`.
4. Replace `source` with the new post’s public URL, author username, timestamp, full text, and linked resources. Do not add private account data.
5. Update `Diagram` so the highlighted nodes follow the new steps. The `step` argument is the zero-based index of the active step.
6. Replace `Demo` with a simulation that runs entirely in the browser. Label any sample numbers as simulated.
7. Save the file. Run `npm run dev` and open `/topics/<slug>`. The home page card and category filter appear automatically.

Keep the five sections. The topic page always renders What it is, Why it matters and where it's used, How it works, Try it, and Source from the fields above.

If the build fails, the loader error names the file and the missing field.

## Pages

- `/` — card grid, search, and category filters
- `/topics/agent-harnesses`
- `/topics/llm-evaluations`
- `/topics/mcp-search-gateway`
- `/topics/kubernetes-scheduling`
- `/topics/redis-vs-replicas`
- `/topics/kafka-hot-partitions`
- `/topics/search-console-regex`
- `/topics/model-quantization`
