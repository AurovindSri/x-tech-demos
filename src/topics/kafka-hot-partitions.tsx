import { useMemo, useState } from "react";
import { FlowDiagram } from "../components/FlowDiagram";
import type { Topic } from "../lib/types";

type KeyMode = "advertiser" | "user" | "salted" | "none";

const ADVERTISERS = ["nike", "nike", "nike", "nike", "nike", "nike", "acme", "bolt", "cove", "dusk"];

function hashKey(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function Diagram({ step }: { step: number }) {
  const active = [
    ["producer", "key"],
    ["key", "hash"],
    ["hash", "partition"],
    ["partition", "consumer"],
    ["hot", "partition"],
  ][Math.min(step, 4)];
  return (
    <FlowDiagram
      caption="Kafka partition key routing"
      activeIds={active}
      nodes={[
        { id: "producer", label: "Producer", x: 70, y: 48 },
        { id: "key", label: "Key", x: 210, y: 48 },
        { id: "hash", label: "Hash", x: 350, y: 48 },
        { id: "partition", label: "Partition", x: 140, y: 155 },
        { id: "consumer", label: "Consumer", x: 280, y: 155 },
        { id: "hot", label: "Hot key", x: 210, y: 228 },
      ]}
      edges={[
        { from: "producer", to: "key" },
        { from: "key", to: "hash" },
        { from: "hash", to: "partition" },
        { from: "partition", to: "consumer" },
        { from: "hot", to: "key" },
      ]}
    />
  );
}

function Demo() {
  const [partitions, setPartitions] = useState(4);
  const [brokers, setBrokers] = useState(2);
  const [mode, setMode] = useState<KeyMode>("advertiser");
  const [events, setEvents] = useState(0);
  const [counts, setCounts] = useState<number[]>(() => Array(4).fill(0));
  const [salt, setSalt] = useState(0);

  const loads = useMemo(() => {
    const max = Math.max(...counts, 1);
    return counts.map((count) => ({ count, hot: count > 0 && count / Math.max(events, 1) > 0.45, max }));
  }, [counts, events]);

  function keyFor(index: number): string | null {
    const advertiser = ADVERTISERS[index % ADVERTISERS.length];
    if (mode === "none") return null;
    if (mode === "user") return `user-${index % 17}`;
    if (mode === "salted") return `${advertiser}-${index % 4}`;
    return advertiser;
  }

  function produce(batch: number) {
    setCounts((current) => {
      const next = current.length === partitions ? [...current] : Array(partitions).fill(0);
      let saltCursor = salt;
      for (let i = 0; i < batch; i += 1) {
        const key = keyFor(events + i);
        const partition =
          key === null ? (events + i) % partitions : hashKey(key) % partitions;
        next[partition] += 1;
        saltCursor += 1;
      }
      setSalt(saltCursor);
      return next;
    });
    setEvents((count) => count + batch);
  }

  function resize(nextPartitions: number) {
    setPartitions(nextPartitions);
    setCounts(Array(nextPartitions).fill(0));
    setEvents(0);
  }

  const spread = counts.filter((count) => count > 0).length;

  return (
    <div className="demo">
      <p>
        Click events are 60% Nike in this sample. Choose the partition key and produce a batch.
        Adding brokers or partitions does not split one hot key. The hash is a stand-in for
        Kafka’s default partitioner.
      </p>
      <div className="demo-controls">
        <label className="field">
          <span>Partition key</span>
          <select
            value={mode}
            onChange={(event) => {
              setMode(event.target.value as KeyMode);
              setCounts(Array(partitions).fill(0));
              setEvents(0);
            }}
          >
            <option value="advertiser">advertiserId — Nike is hot</option>
            <option value="user">userId — more distinct keys</option>
            <option value="salted">Salted advertiserId — nike-0 … nike-3</option>
            <option value="none">No key — round robin, no per-key order</option>
          </select>
        </label>
        <label className="field">
          <span>Partitions: {partitions}</span>
          <input
            type="range"
            min={2}
            max={8}
            value={partitions}
            onChange={(event) => resize(Number(event.target.value))}
          />
        </label>
        <label className="field">
          <span>Brokers: {brokers}</span>
          <input
            type="range"
            min={1}
            max={4}
            value={brokers}
            onChange={(event) => setBrokers(Number(event.target.value))}
          />
        </label>
      </div>
      <div className="demo-stats" aria-live="polite">
        <div className="stat">
          <b>{events}</b>
          <span>Events produced</span>
        </div>
        <div className="stat">
          <b>
            {spread}/{partitions}
          </b>
          <span>Partitions with traffic</span>
        </div>
        <div className="stat">
          <b>{brokers}</b>
          <span>Brokers (capacity only)</span>
        </div>
      </div>
      <div className="bars">
        {loads.map((load, index) => (
          <div className="bar-row" key={index}>
            <span>
              P{index} · b{index % brokers}
            </span>
            <div className="bar-track">
              <div
                className={load.hot ? "bar-fill hot" : "bar-fill"}
                style={{ width: `${(load.count / load.max) * 100}%` }}
              />
            </div>
            <span>{load.count}</span>
          </div>
        ))}
      </div>
      <p className="diagram-caption">
        {mode === "advertiser"
          ? "Every Nike click hashes to one partition. Other partitions stay quieter, even if you add brokers."
          : mode === "salted"
            ? "Salting splits Nike across several keys. Load spreads, and strict order across all Nike clicks is gone."
            : mode === "none"
              ? "With no key, events rotate across partitions. Related clicks are no longer ordered together."
              : "User ids spread more evenly because the key has many values."}
      </p>
      <div className="row">
        <button type="button" className="btn btn-primary" onClick={() => produce(20)}>
          Produce 20 clicks
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setCounts(Array(partitions).fill(0));
            setEvents(0);
          }}
        >
          Reset traffic
        </button>
      </div>
    </div>
  );
}

const topic: Topic = {
  slug: "kafka-hot-partitions",
  title: "Kafka hot partitions",
  summary:
    "Kafka sends every record with the same key to one partition. A hot key overloads that partition even when the cluster has spare brokers.",
  category: "Software Engineering",
  tags: ["kafka", "partitions", "hot key", "partition key"],
  order: 6,
  whatItIs: [
    "A Kafka topic is split into partitions. Each partition is an ordered log, usually with its own consumer in a group. When a record has a key, the default partitioner hashes the key and takes the result modulo the partition count. The same key always lands on the same partition while that count stays the same.",
    "That rule is what preserves order for one key. It is also what creates a hot partition: if one key carries most of the traffic, one partition and one consumer absorb it, and the other partitions cannot help.",
  ],
  whyItMatters: {
    paragraphs: [
      "Adding brokers increases cluster capacity only when partitions can use those brokers. Adding partitions spreads different keys. Neither change splits a single key. The fix is the key, or giving up strict order for that key.",
      "Ad-click pipelines hit this when they partition by advertiser or ad id and one campaign spikes. The cluster looks fine in aggregate while one consumer falls behind.",
    ],
    uses: [
      "Choosing a partition key for click, order, or tenant streams.",
      "Diagnosing consumer lag that sits on one partition.",
      "Salting a hot key when per-key global order is not required.",
      "Deciding that no key is acceptable because ordering does not matter.",
    ],
  },
  howItWorks: {
    intro: "Routing is deterministic for a keyed record. Load follows the keys, not the broker count.",
    steps: [
      {
        title: "The producer sets a key",
        body: "The key is often an advertiser id, user id, or order id. Records that must stay ordered share a key.",
      },
      {
        title: "Hash, then modulo",
        body: "partition = hash(key) mod partitionCount. With no key, the client spreads records across partitions and does not promise order.",
      },
      {
        title: "One partition, one consumer",
        body: "In a consumer group, a partition is read by one consumer. That consumer’s speed caps the key’s throughput.",
      },
      {
        title: "Skew becomes a hot partition",
        body: "If one key is most of the traffic, its partition’s lag grows while other partitions sit idle.",
      },
      {
        title: "Change the key to spread load",
        body: "Salt the hot key, use a compound key, or drop the key. Each choice trades away some ordering or makes aggregation harder.",
      },
    ],
  },
  source: {
    postUrl: "https://x.com/_hellointerview/status/2119112669361852555",
    authorUsername: "_hellointerview",
    createdAt: "2026-11-07T17:00:06.000Z",
    fullText:
      "Your Kafka cluster has spare capacity, but one partition is drowning in traffic. Adding brokers won't spread a single hot key across them. Look at your partition key. https://t.co/J6wgBb8X5c",
    linkedResources: [
      {
        label: "Image attached to the post",
        url: "https://x.com/_hellointerview/status/2119112669361852555/photo/1",
      },
    ],
  },
  Diagram,
  Demo,
};

export default topic;
