import { useMemo, useState } from "react";
import { FlowDiagram } from "../components/FlowDiagram";
import type { Topic } from "../lib/types";

type ProviderId = "serper" | "brightdata" | "exa";

const PROVIDERS: { id: ProviderId; name: string; cost: number }[] = [
  { id: "serper", name: "Serper", cost: 0.0007 },
  { id: "brightdata", name: "Bright Data", cost: 0.002 },
  { id: "exa", name: "Exa", cost: 0.003 },
];

type CacheEntry = { query: string; tokens: string[]; provider: ProviderId; snippet: string };

type LogLine = { text: string; cost: number; hit: boolean };

function normalize(query: string): string {
  return query.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function tokens(query: string): string[] {
  return normalize(query).split(" ").filter(Boolean);
}

function overlap(a: string[], b: string[]): number {
  const setB = new Set(b);
  const shared = a.filter((token) => setB.has(token)).length;
  return shared / Math.max(a.length, b.length, 1);
}

function Diagram({ step }: { step: number }) {
  const active = [
    ["agent", "gateway"],
    ["gateway", "exact"],
    ["exact", "semantic"],
    ["semantic", "providers"],
    ["providers", "agent"],
  ][Math.min(step, 4)];
  return (
    <FlowDiagram
      caption="Shared MCP search gateway"
      activeIds={active}
      nodes={[
        { id: "agent", label: "Agents", x: 70, y: 50 },
        { id: "gateway", label: "MCP gateway", x: 210, y: 50 },
        { id: "exact", label: "Exact cache", x: 350, y: 50 },
        { id: "semantic", label: "Semantic", x: 140, y: 160 },
        { id: "providers", label: "Providers", x: 280, y: 160 },
        { id: "result", label: "Tool result", x: 210, y: 230 },
      ]}
      edges={[
        { from: "agent", to: "gateway" },
        { from: "gateway", to: "exact" },
        { from: "exact", to: "semantic" },
        { from: "semantic", to: "providers" },
        { from: "providers", to: "result" },
        { from: "result", to: "agent" },
      ]}
    />
  );
}

function Demo() {
  const [query, setQuery] = useState("450 north brewery");
  const [agent, setAgent] = useState("Catalog agent");
  const [disabled, setDisabled] = useState<Record<ProviderId, boolean>>({
    serper: false,
    brightdata: false,
    exa: false,
  });
  const [timeoutFirst, setTimeoutFirst] = useState(false);
  const [cache, setCache] = useState<CacheEntry[]>([]);
  const [log, setLog] = useState<LogLine[]>([]);

  const totals = useMemo(() => {
    const cost = log.reduce((sum, line) => sum + line.cost, 0);
    const hits = log.filter((line) => line.hit).length;
    return { cost, hits, calls: log.length };
  }, [log]);

  function search() {
    const q = query.trim();
    if (!q) return;
    const norm = normalize(q);
    const toks = tokens(q);
    const lines: string[] = [`${agent} asks the gateway: "${q}"`, `Normalized query: "${norm}"`];

    const exact = cache.find((entry) => normalize(entry.query) === norm);
    if (exact) {
      lines.push(`Exact cache hit from an earlier ${exact.provider} result. No provider call.`);
      setLog((current) => [{ text: lines.join(" "), cost: 0, hit: true }, ...current]);
      return;
    }

    const semantic = cache.find((entry) => overlap(toks, entry.tokens) >= 0.6);
    if (semantic) {
      lines.push(
        `Semantic cache hit: "${semantic.query}" is close enough. No provider call.`,
      );
      setLog((current) => [{ text: lines.join(" "), cost: 0, hit: true }, ...current]);
      return;
    }

    lines.push("Both caches missed.");
    const chain = PROVIDERS.filter((provider) => !disabled[provider.id]);
    if (chain.length === 0) {
      lines.push("Every provider is disabled. The gateway returns an error and no evidence.");
      setLog((current) => [{ text: lines.join(" "), cost: 0, hit: false }, ...current]);
      return;
    }

    let chosen = chain[0];
    if (timeoutFirst && chain.length > 1) {
      lines.push(`${chain[0].name} timed out. Falling back to ${chain[1].name}.`);
      chosen = chain[1];
    } else if (timeoutFirst) {
      lines.push(`${chain[0].name} timed out and no fallback provider is enabled.`);
      setLog((current) => [{ text: lines.join(" "), cost: 0, hit: false }, ...current]);
      return;
    }

    const snippet = `${chosen.name} result for ${norm}`;
    lines.push(
      `${chosen.name} returned a normalized title, URL, and snippet. Estimated cost $${chosen.cost.toFixed(4)}.`,
    );
    setCache((current) => [...current, { query: q, tokens: toks, provider: chosen.id, snippet }]);
    setLog((current) => [{ text: lines.join(" "), cost: chosen.cost, hit: false }, ...current]);
  }

  return (
    <div className="demo">
      <p>
        Two agents share one search gateway. Send a query, repeat it, disable a provider, or
        force a timeout. Costs are teaching estimates inspired by published per-query prices,
        not live bills.
      </p>
      <div className="demo-controls">
        <label className="field">
          <span>Agent</span>
          <select value={agent} onChange={(event) => setAgent(event.target.value)}>
            <option>Catalog agent</option>
            <option>Support agent</option>
          </select>
        </label>
        <label className="field" style={{ flex: "1 1 220px" }}>
          <span>Search query</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <button type="button" className="btn btn-primary" onClick={search}>
          Send search
        </button>
      </div>
      <div className="row">
        <button type="button" className="btn" onClick={() => setQuery("450 north brewery hours")}>
          Near-duplicate query
        </button>
        <button type="button" className="btn" onClick={() => setQuery("450 north brewery")}>
          Repeat the same query
        </button>
      </div>
      <div className="demo-controls">
        {PROVIDERS.map((provider) => (
          <label className="check" key={provider.id}>
            <input
              type="checkbox"
              checked={!disabled[provider.id]}
              onChange={() =>
                setDisabled((current) => ({ ...current, [provider.id]: !current[provider.id] }))
              }
            />
            {provider.name} enabled (${provider.cost.toFixed(4)})
          </label>
        ))}
        <label className="check">
          <input
            type="checkbox"
            checked={timeoutFirst}
            onChange={(event) => setTimeoutFirst(event.target.checked)}
          />
          First enabled provider times out
        </label>
      </div>
      <div className="demo-stats" aria-live="polite">
        <div className="stat">
          <b>{totals.calls}</b>
          <span>Searches</span>
        </div>
        <div className="stat">
          <b>{totals.calls ? Math.round((totals.hits / totals.calls) * 100) : 0}%</b>
          <span>Cache hit rate</span>
        </div>
        <div className="stat">
          <b>${totals.cost.toFixed(4)}</b>
          <span>Estimated search cost</span>
        </div>
        <div className="stat">
          <b>{cache.length}</b>
          <span>Shared cache entries</span>
        </div>
      </div>
      <ol className="log">
        {log.length === 0 ? <li>No searches yet.</li> : null}
        {log.map((line, index) => (
          <li key={`${line.text}-${index}`}>{line.text}</li>
        ))}
      </ol>
      <button
        type="button"
        className="btn"
        onClick={() => {
          setCache([]);
          setLog([]);
        }}
      >
        Clear cache and log
      </button>
    </div>
  );
}

const topic: Topic = {
  slug: "mcp-search-gateway",
  title: "Shared MCP search gateway",
  summary:
    "DoorDash moved web search out of the model API and behind one MCP gateway, so agents share a cache, a fallback chain, and a swappable provider.",
  category: "AI",
  tags: ["mcp", "search", "doordash", "cache", "agents"],
  order: 3,
  whatItIs: [
    "Native model search keeps retrieval inside the model provider’s API. One request goes out and an answer comes back, with the search vendor, depth, and cost hidden in that call. A shared search gateway pulls retrieval out. Every agent calls one Model Context Protocol (MCP) tool. The gateway chooses the provider, checks a cache, and returns structured evidence.",
    "DoorDash calls this design Decoupled Search Grounding. Their write-up reports that, on a query-intent workload, the gateway matched native-search accuracy while cutting search-provider cost by more than 98%. Those figures are theirs; the demo here only simulates the request path.",
  ],
  whyItMatters: {
    paragraphs: [
      "When search lives inside each model call, two agents asking the same question pay twice, a vendor outage removes grounding, and swapping a search API means changing the model integration. A gateway makes provider choice, cache policy, and fallback into configuration.",
      "Returning evidence as a tool result also keeps the model’s final answer easier to parse. Native search can push the model to narrate sources even when the caller asked for a short label.",
    ],
    uses: [
      "Agent fleets that all need web or catalog evidence.",
      "Query understanding, where an ambiguous phrase needs outside sources.",
      "Platform teams that want one place to measure search cost and latency.",
      "Workloads that should keep native provider search as one option behind the same interface, especially when freshness matters.",
    ],
  },
  howItWorks: {
    intro:
      "Each search follows the same path. Caches run before any paid provider, and a failure moves to the next provider in the configured chain.",
    steps: [
      {
        title: "One MCP tool",
        body: "Agents call a single search tool. They do not each embed a vendor SDK.",
      },
      {
        title: "Normalize and check the exact cache",
        body: "Trivial rewrites such as punctuation and case collapse to one key. An exact hit returns immediately.",
      },
      {
        title: "Check the semantic cache",
        body: "A prior result can be reused when the new query is close enough to an earlier one.",
      },
      {
        title: "Walk the provider chain",
        body: "On a miss, the gateway calls the first enabled provider. A timeout or error advances to the next provider.",
      },
      {
        title: "Normalize, cache, and return",
        body: "Results become a shared title, URL, and snippet. The gateway stores the entry and returns a structured tool response with cost telemetry.",
      },
    ],
  },
  source: {
    postUrl: "https://x.com/AIatDoorDash/status/2127565171736650128",
    authorUsername: "AIatDoorDash",
    createdAt: "2026-12-01T00:47:19.000Z",
    fullText:
      "Featured on @hackernews: our team cut LLM search costs by 98% without losing accuracy by pulling web search out of the model API and running it behind a shared MCP gateway. \n\nEvery agent calls one MCP interface for search. One gateway handles caching across agents, automatic fallbacks across providers, and swapping search APIs in config.\n\nFull write-up with our benchmarks and architecture: https://t.co/jH1udNBoKC",
    linkedResources: [
      {
        label: "DoorDash write-up: How DoorDash reduced LLM search costs by 98%",
        url: "https://careersatdoordash.com/blog/how-doordash-reduced-llm-search-costs-by-98-without-losing-accuracy/",
      },
      {
        label: "Image attached to the post",
        url: "https://x.com/AIatDoorDash/status/2127565171736650128/photo/1",
      },
    ],
  },
  Diagram,
  Demo,
};

export default topic;
