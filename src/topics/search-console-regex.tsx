import { useMemo, useState } from "react";
import { FlowDiagram } from "../components/FlowDiagram";
import type { Topic } from "../lib/types";

const DEFAULT_REGEX =
  "\\b(vs|versus|compare[sd]?|comparing|comparisons?|alternatives?|competitors?|instead of|replacements?|better than|differences? between|switch(ing)? (from|to)|substitutes?|similar to|equivalent to)\\b";

const QUERIES = [
  { query: "asana vs monday", impressions: 4200, clicks: 86 },
  { query: "best alternatives to jira", impressions: 3100, clicks: 54 },
  { query: "how to create a gantt chart", impressions: 2800, clicks: 410 },
  { query: "notion pricing", impressions: 2600, clicks: 190 },
  { query: "trello better than asana", impressions: 1900, clicks: 41 },
  { query: "what is kanban", impressions: 1750, clicks: 260 },
  { query: "clickup vs asana vs monday", impressions: 1600, clicks: 33 },
  { query: "switch from jira to linear", impressions: 980, clicks: 22 },
  { query: "project management software", impressions: 5400, clicks: 120 },
  { query: "differences between scrum and kanban", impressions: 870, clicks: 64 },
  { query: "asana login", impressions: 2200, clicks: 980 },
  { query: "equivalent to microsoft project", impressions: 640, clicks: 18 },
  { query: "compare project management tools", impressions: 1500, clicks: 47 },
  { query: "jira competitors", impressions: 1210, clicks: 29 },
  { query: "instead of spreadsheets for tasks", impressions: 430, clicks: 12 },
  { query: "VS Code shortcuts", impressions: 300, clicks: 40 },
];

function compileSearchConsoleRegex(pattern: string): { regex?: RegExp; error?: string; warning?: string } {
  let source = pattern;
  let flags = "i";
  if (source.startsWith("(?-i)")) {
    source = source.slice(5);
    flags = "";
  }
  const unsupported = /\(\?=|\(\?!|\(\?<=|\(\?<!|\\[1-9]/;
  const warning = unsupported.test(pattern)
    ? "Search Console uses RE2, which rejects lookahead, lookbehind, and backreferences. This demo’s JavaScript engine may still run them."
    : undefined;
  try {
    return { regex: new RegExp(source, flags), warning };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Invalid regular expression" };
  }
}

function highlight(query: string, regex: RegExp) {
  const flags = regex.flags.includes("g") ? regex.flags : `${regex.flags}g`;
  const global = new RegExp(regex.source, flags);
  const parts: { text: string; hit: boolean }[] = [];
  let last = 0;
  let match = global.exec(query);
  while (match) {
    if (match.index > last) parts.push({ text: query.slice(last, match.index), hit: false });
    parts.push({ text: match[0], hit: true });
    last = match.index + match[0].length;
    if (match[0].length === 0) global.lastIndex += 1;
    match = global.exec(query);
  }
  if (last < query.length) parts.push({ text: query.slice(last), hit: false });
  return parts;
}

function Diagram({ step }: { step: number }) {
  const active = [
    ["report", "filter"],
    ["filter", "regex"],
    ["regex", "rows"],
    ["rows", "sort"],
    ["sort", "page"],
  ][Math.min(step, 4)];
  return (
    <FlowDiagram
      caption="Search Console regex filter"
      activeIds={active}
      nodes={[
        { id: "report", label: "Performance", x: 80, y: 50 },
        { id: "filter", label: "Query filter", x: 210, y: 50 },
        { id: "regex", label: "Regex", x: 340, y: 50 },
        { id: "rows", label: "Matched rows", x: 140, y: 160 },
        { id: "sort", label: "Sort", x: 280, y: 160 },
        { id: "page", label: "Update page", x: 210, y: 230 },
      ]}
      edges={[
        { from: "report", to: "filter" },
        { from: "filter", to: "regex" },
        { from: "regex", to: "rows" },
        { from: "rows", to: "sort" },
        { from: "sort", to: "page" },
      ]}
    />
  );
}

function Demo() {
  const [pattern, setPattern] = useState(DEFAULT_REGEX);
  const [mode, setMode] = useState<"match" | "exclude">("match");
  const compiled = useMemo(() => compileSearchConsoleRegex(pattern), [pattern]);

  const rows = useMemo(() => {
    if (!compiled.regex) return [];
    return QUERIES.map((row) => {
      const matched = compiled.regex!.test(row.query);
      const visible = mode === "match" ? matched : !matched;
      return { ...row, matched, visible, parts: highlight(row.query, compiled.regex!) };
    })
      .filter((row) => row.visible)
      .sort((a, b) => b.impressions - a.impressions || a.clicks - b.clicks);
  }, [compiled, mode]);

  const impressions = rows.reduce((sum, row) => sum + row.impressions, 0);
  const clicks = rows.reduce((sum, row) => sum + row.clicks, 0);

  return (
    <div className="demo">
      <p>
        Sample queries for a fictional project-management site. The default pattern is the one
        from the source post. Matching follows Search Console’s usual rules: partial match,
        case-insensitive unless the pattern starts with (?-i). “VS Code shortcuts” matches
        because \bvs\b is a whole word and case is ignored.
      </p>
      <label className="field">
        <span>Custom regex</span>
        <textarea
          className="regex-input"
          rows={4}
          value={pattern}
          onChange={(event) => setPattern(event.target.value)}
          spellCheck={false}
        />
      </label>
      <div className="row">
        <button type="button" className="btn" onClick={() => setPattern(DEFAULT_REGEX)}>
          Comparison intent
        </button>
        <button type="button" className="btn" onClick={() => setPattern("^(what|how|why)\\b")}>
          Questions
        </button>
        <button type="button" className="btn" onClick={() => setPattern("\\bpricing\\b")}>
          Pricing
        </button>
        <label className="field">
          <span>Filter mode</span>
          <select value={mode} onChange={(event) => setMode(event.target.value as "match" | "exclude")}>
            <option value="match">Matches regex</option>
            <option value="exclude">Doesn’t match regex</option>
          </select>
        </label>
      </div>
      {compiled.error ? <p className="callout badbox">{compiled.error}</p> : null}
      {compiled.warning ? <p className="callout warn">{compiled.warning}</p> : null}
      <div className="demo-stats" aria-live="polite">
        <div className="stat">
          <b>{rows.length}</b>
          <span>Queries shown</span>
        </div>
        <div className="stat">
          <b>{impressions.toLocaleString()}</b>
          <span>Impressions</span>
        </div>
        <div className="stat">
          <b>{clicks.toLocaleString()}</b>
          <span>Clicks</span>
        </div>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead>
            <tr>
              <th>Query</th>
              <th>Impressions</th>
              <th>Clicks</th>
              <th>CTR</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.query}>
                <td>
                  {row.parts.map((part, index) =>
                    part.hit ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>,
                  )}
                </td>
                <td>{row.impressions.toLocaleString()}</td>
                <td>{row.clicks.toLocaleString()}</td>
                <td>{((row.clicks / row.impressions) * 100).toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const topic: Topic = {
  slug: "search-console-regex",
  title: "Search Console regex filters",
  summary:
    "A custom regex on the Search Console query report pulls out comparison and other high-intent searches you already appear for.",
  category: "Tech Tips",
  tags: ["seo", "regex", "search console", "queries"],
  order: 7,
  whatItIs: [
    "Google Search Console’s Performance report lists the queries that showed your site. A custom regex filter keeps only the queries that match a pattern, or excludes them. Search Console uses RE2 syntax. By default the match can occur anywhere in the query, and letter case is ignored.",
    "The source post uses one pattern to find comparison language: vs, alternatives, better than, switch from, and similar phrases. Those searches often come from people choosing among options. Sorting the matches by high impressions and low clicks shows pages that already rank but do not answer the comparison.",
  ],
  whyItMatters: {
    paragraphs: [
      "A plain “queries containing” filter finds one substring. Regex finds a family of phrasings in one pass. That is useful for intent, brand misspellings, or a URL folder.",
      "Filtered totals can be lower than the unfiltered report because anonymized queries drop out when you filter by query. A match is a lead for editing a page, not a promise that the click will follow.",
    ],
    uses: [
      "Finding comparison, alternative, and “better than” queries.",
      "Separating question queries from navigational ones.",
      "Excluding branded queries with Doesn’t match regex.",
      "Checking which ranking pages need a pricing, comparison, or review section.",
    ],
  },
  howItWorks: {
    intro: "The filter is a pattern applied to each query string, then a sort.",
    steps: [
      {
        title: "Open the query report",
        body: "In Search Console, go to Performance, then Search results, and group by query.",
      },
      {
        title: "Add a custom regex",
        body: "Add filter, choose Query, then Custom (regex). Paste the pattern and choose Matches regex or Doesn’t match regex.",
      },
      {
        title: "RE2 applies the pattern",
        body: "The match is partial and case-insensitive by default. Use ^ or $ to anchor, and (?-i) when case must matter. Lookahead is not supported.",
      },
      {
        title: "Read impressions and clicks",
        body: "Matched rows show how often the query appeared and how often it earned a click. High impressions with low clicks are the usual shortlist.",
      },
      {
        title: "Change the ranking page",
        body: "Add the comparison, price, alternative, or review the query asked for, on a page that already appears for that search.",
      },
    ],
  },
  source: {
    postUrl: "https://x.com/edwardeachday/status/2129986878451466507",
    authorUsername: "edwardeachday",
    createdAt: "2026-12-07T17:10:19.000Z",
    fullText:
      "Nobody would ever suspect this about Google.\n\nGo to Google Search Console.\n\nIf you've never connected to it, do it - it\u2019s stunningly easy.\n\nGo to Performance > Search Results.\n\nClick Add Filter, then Query, then Custom regex.\n\nPaste this in:\n\n\\b(vs|versus|compare[sd]?|comparing|comparisons?|alternatives?|competitors?|instead of|replacements?|better than|differences? between|switch(ing)? (from|to)|substitutes?|similar to|equivalent to)\\b\n\nHit Apply.\n\nThis shows you searches from people already comparing options, checking prices, reading reviews, or deciding what to buy.\n\nSome very high-intent traffic.\n\nSort by high impressions, low clicks.\n\nThen take a page that's ranking.\n\nAdd the exact comparison, pricing, alternative, or review section the searcher is looking for.\n\nDoing this converts more of the searches you already show for.",
    linkedResources: [
      {
        label: "Video attached to the post",
        url: "https://x.com/edwardeachday/status/2129986878451466507/video/1",
      },
    ],
  },
  Diagram,
  Demo,
};

export default topic;
