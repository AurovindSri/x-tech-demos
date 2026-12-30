import { useState } from "react";
import { FlowDiagram } from "../components/FlowDiagram";
import type { Topic } from "../lib/types";

type Mode = "primary" | "replica" | "redis" | "both";

type ReadResult = {
  value: string;
  path: string;
  stale: boolean;
  primaryHit: boolean;
  latency: string;
};

function Diagram({ step }: { step: number }) {
  const active = [
    ["app", "primary"],
    ["app", "replica"],
    ["app", "redis"],
    ["redis", "replica"],
    ["write", "primary"],
  ][Math.min(step, 4)];
  return (
    <FlowDiagram
      caption="Reads through primary, replica, and Redis"
      activeIds={active}
      nodes={[
        { id: "app", label: "App read", x: 80, y: 50 },
        { id: "redis", label: "Redis", x: 210, y: 50 },
        { id: "replica", label: "Replica", x: 340, y: 50 },
        { id: "write", label: "App write", x: 80, y: 160 },
        { id: "primary", label: "Primary", x: 210, y: 160 },
        { id: "lag", label: "Lag / TTL", x: 340, y: 160 },
      ]}
      edges={[
        { from: "app", to: "redis" },
        { from: "app", to: "replica" },
        { from: "app", to: "primary" },
        { from: "redis", to: "replica" },
        { from: "write", to: "primary" },
        { from: "primary", to: "lag" },
        { from: "lag", to: "replica" },
      ]}
    />
  );
}

function Demo() {
  const [mode, setMode] = useState<Mode>("primary");
  const [primary, setPrimary] = useState("Asha");
  const [replica, setReplica] = useState("Asha");
  const [cache, setCache] = useState<string | null>(null);
  const [ttl, setTtl] = useState(0);
  const [lag, setLag] = useState(0);
  const [invalidate, setInvalidate] = useState(true);
  const [draft, setDraft] = useState("Asha Chen");
  const [primaryReads, setPrimaryReads] = useState(0);
  const [staleReads, setStaleReads] = useState(0);
  const [last, setLast] = useState<ReadResult | null>(null);

  function write() {
    setPrimary(draft);
    setLag(2);
    if (invalidate) {
      setCache(null);
      setTtl(0);
    }
    setLast(null);
  }

  function tick() {
    if (lag > 0) {
      const next = lag - 1;
      setLag(next);
      if (next === 0) setReplica(primary);
    }
    if (ttl > 0) {
      const nextTtl = ttl - 1;
      setTtl(nextTtl);
      if (nextTtl === 0) setCache(null);
    }
    setLast(null);
  }

  function read() {
    let result: ReadResult;

    if ((mode === "redis" || mode === "both") && cache !== null && ttl > 0) {
      result = {
        value: cache,
        path: "Redis hit. The database was not read.",
        stale: cache !== primary,
        primaryHit: false,
        latency: "~1 ms",
      };
    } else if (mode === "replica" || mode === "both") {
      const refillFrom = replica;
      if (mode === "both") {
        setCache(refillFrom);
        setTtl(3);
      }
      result = {
        value: refillFrom,
        path:
          mode === "both"
            ? "Redis miss. Refilled from the read replica, then stored in Redis."
            : "Read replica. The primary was not read. The replica still does database work.",
        stale: refillFrom !== primary,
        primaryHit: false,
        latency: mode === "both" ? "~50 ms on the miss" : "~50 ms",
      };
    } else if (mode === "redis") {
      setCache(primary);
      setTtl(3);
      result = {
        value: primary,
        path: "Redis miss. Read the primary and filled the cache.",
        stale: false,
        primaryHit: true,
        latency: "~50 ms on the miss",
      };
    } else {
      result = {
        value: primary,
        path: "Primary only. Every read hits the primary database.",
        stale: false,
        primaryHit: true,
        latency: "~50 ms",
      };
    }

    if (result.primaryHit) setPrimaryReads((count) => count + 1);
    if (result.stale) setStaleReads((count) => count + 1);
    setLast(result);
  }

  return (
    <div className="demo">
      <p>
        One profile row. Switch the read path, write a new name, and advance time. Replication
        lag and cache TTL are counted in ticks so staleness is visible. Latencies are labels,
        not measurements.
      </p>
      <div className="demo-controls">
        <label className="field">
          <span>Read mode</span>
          <select value={mode} onChange={(event) => setMode(event.target.value as Mode)}>
            <option value="primary">Primary only</option>
            <option value="replica">Read replica</option>
            <option value="redis">Redis cache-aside</option>
            <option value="both">Redis, refill misses from the replica</option>
          </select>
        </label>
        <label className="field">
          <span>New profile name</span>
          <input value={draft} onChange={(event) => setDraft(event.target.value)} />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={invalidate}
            onChange={(event) => setInvalidate(event.target.checked)}
          />
          Delete the Redis key on write
        </label>
      </div>
      <div className="demo-stats">
        <div className="stat">
          <b>{primary}</b>
          <span>Primary value</span>
        </div>
        <div className="stat">
          <b>{replica}</b>
          <span>Replica value {lag > 0 ? `(lag ${lag})` : "(caught up)"}</span>
        </div>
        <div className="stat">
          <b>{cache ?? "empty"}</b>
          <span>Redis {ttl > 0 ? `TTL ${ttl}` : "empty"}</span>
        </div>
        <div className="stat">
          <b>{primaryReads}</b>
          <span>Reads that hit the primary</span>
        </div>
        <div className="stat">
          <b>{staleReads}</b>
          <span>Stale reads</span>
        </div>
      </div>
      <div className="row">
        <button type="button" className="btn btn-primary" onClick={read}>
          Read profile
        </button>
        <button type="button" className="btn" onClick={write}>
          Write profile
        </button>
        <button type="button" className="btn" onClick={tick}>
          Advance one tick
        </button>
      </div>
      {last ? (
        <div className={last.stale ? "callout badbox" : "callout"} aria-live="polite">
          <strong>
            Returned “{last.value}” · {last.latency}
          </strong>
          <p>{last.path}</p>
          <p>{last.stale ? "This value is older than the primary." : "This value matches the primary."}</p>
        </div>
      ) : (
        <p className="note">Read the profile to see which store answered.</p>
      )}
    </div>
  );
}

const topic: Topic = {
  slug: "redis-vs-replicas",
  title: "Redis cache vs. read replicas",
  summary:
    "A read replica adds database read capacity and can lag. Redis serves repeated lookups from memory and can go stale until you invalidate or expire it.",
  category: "Software Engineering",
  tags: ["redis", "replicas", "cache", "database", "system design"],
  order: 5,
  whatItIs: [
    "A read replica is a copy of the primary database. Writes still go to the primary. Reads that can tolerate a short delay can go to the replica. The replica still runs the query, often with disk I/O. You added capacity. You did not skip the database.",
    "Redis, used as a cache, sits in front of the database. A hit returns from memory and never touches the primary or a replica. The cost is consistency work: after a write, the cached value is wrong until you delete it, update it, or let a TTL expire.",
  ],
  whyItMatters: {
    paragraphs: [
      "Both tools show up in the same “scale reads” conversation, and they are not substitutes. A complex SQL read that must be close to fresh is a replica problem. A profile lookup read a hundred times for every write is a cache problem.",
      "Stacking them creates a third failure: a cache miss can refill from a lagging replica, so Redis then serves a stale value even after the primary has moved on. Freshness-critical reads should stay on a simple path.",
    ],
    uses: [
      "Product pages and user profiles with a high read-to-write ratio.",
      "Analytics or feed queries that can be a second behind.",
      "Taking reporting load off the primary.",
      "Interview and design reviews that ask which bottleneck you are actually hitting.",
    ],
  },
  howItWorks: {
    intro: "Follow one key through a write and the reads that come after it.",
    steps: [
      {
        title: "Writes land on the primary",
        body: "The primary accepts the new value. Replicas and caches do not become the source of truth.",
      },
      {
        title: "A replica catches up later",
        body: "Replication is asynchronous. Until the replica applies the write, a replica read can return the old value.",
      },
      {
        title: "Redis answers repeats from memory",
        body: "On a hit, the app returns the cached value in about a millisecond and does not query the database.",
      },
      {
        title: "A miss refills the cache",
        body: "Cache-aside reads the database, stores the value, and sets a TTL. If the refill comes from a lagging replica, the cache stores the stale value.",
      },
      {
        title: "Invalidation or expiry restores freshness",
        body: "Deleting the key on write, or waiting for TTL, forces the next read to load a newer value. Skipping that step is how caches go stale.",
      },
    ],
  },
  source: {
    postUrl: "https://x.com/_hellointerview/status/2118463562171470000",
    authorUsername: "_hellointerview",
    createdAt: "2026-11-05T22:00:47.000Z",
    fullText:
      "Read replicas and Redis are the two everyone names. They are not interchangeable and they do not solve the same problem. https://t.co/4eYqhCh5gS",
    linkedResources: [
      {
        label: "Video attached to the post",
        url: "https://x.com/_hellointerview/status/2118463562171470000/video/1",
      },
    ],
  },
  Diagram,
  Demo,
};

export default topic;
