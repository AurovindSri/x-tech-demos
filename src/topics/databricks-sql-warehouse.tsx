import { useMemo, useState } from "react";
import { FlowDiagram } from "../components/FlowDiagram";
import type { Topic } from "../lib/types";

const SIZES = [
  { id: "2xs", label: "2X-Small", slots: 2, speed: 1 },
  { id: "xs", label: "X-Small", slots: 4, speed: 1.4 },
  { id: "s", label: "Small", slots: 8, speed: 2 },
  { id: "m", label: "Medium", slots: 12, speed: 2.8 },
];

function Diagram({ step }: { step: number }) {
  const active = [
    ["query", "queue"],
    ["queue", "cluster"],
    ["cluster", "result"],
    ["result", "disk"],
    ["disk", "skip"],
  ][Math.min(step, 4)];
  return (
    <FlowDiagram
      caption="SQL warehouse query path"
      activeIds={active}
      nodes={[
        { id: "query", label: "Query", x: 70, y: 48 },
        { id: "queue", label: "Queue", x: 210, y: 48 },
        { id: "cluster", label: "Cluster", x: 350, y: 48 },
        { id: "result", label: "Result cache", x: 120, y: 155 },
        { id: "disk", label: "Disk cache", x: 250, y: 155 },
        { id: "skip", label: "Skipping", x: 340, y: 228 },
      ]}
      edges={[
        { from: "query", to: "queue" },
        { from: "queue", to: "cluster" },
        { from: "cluster", to: "result" },
        { from: "cluster", to: "disk" },
        { from: "disk", to: "skip" },
      ]}
    />
  );
}

function Demo() {
  const [sizeId, setSizeId] = useState("xs");
  const [minClusters, setMinClusters] = useState(1);
  const [maxClusters, setMaxClusters] = useState(2);
  const [burst, setBurst] = useState(12);
  const [resultCache, setResultCache] = useState(true);
  const [diskCache, setDiskCache] = useState(true);
  const [skipping, setSkipping] = useState(false);
  const [warm, setWarm] = useState(false);
  const [ran, setRan] = useState(false);

  const size = SIZES.find((item) => item.id === sizeId)!;
  const load = warm ? 1 : burst;
  const clusters = Math.min(maxClusters, Math.max(minClusters, Math.ceil(load / size.slots)));
  const capacity = clusters * size.slots;
  const cacheHit = resultCache && warm;
  const queued = cacheHit ? 0 : Math.max(0, load - capacity);

  const scan = useMemo(() => {
    if (cacheHit) return { scanned: 0, fromRemote: 0 };
    const tableBytes = 800;
    const scanned = skipping ? 180 : tableBytes;
    const fromDisk = diskCache && warm ? Math.round(scanned * 0.25) : scanned;
    return { scanned, fromRemote: diskCache && warm ? scanned - fromDisk : scanned };
  }, [cacheHit, diskCache, skipping, warm]);

  const latency = useMemo(() => {
    if (cacheHit) return 40;
    const base = 900 / size.speed;
    const scanFactor = scan.scanned / 800;
    const cacheFactor = diskCache && warm ? 0.45 : 1;
    const queueFactor = 1 + queued / Math.max(capacity, 1);
    return Math.round(base * scanFactor * cacheFactor * queueFactor);
  }, [cacheHit, size.speed, scan.scanned, diskCache, warm, queued, capacity]);

  return (
    <div className="demo">
      <p>
        Illustrative numbers only. They are not Databricks benchmarks. Pick a warehouse size
        and cluster range, send a burst of queries, then run the same query again to see a warm
        cache.
      </p>
      <div className="demo-controls">
        <label className="field">
          <span>Warehouse size</span>
          <select value={sizeId} onChange={(event) => setSizeId(event.target.value)}>
            {SIZES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Min clusters: {minClusters}</span>
          <input
            type="range"
            min={1}
            max={4}
            value={minClusters}
            onChange={(event) => {
              const next = Number(event.target.value);
              setMinClusters(next);
              if (next > maxClusters) setMaxClusters(next);
            }}
          />
        </label>
        <label className="field">
          <span>Max clusters: {maxClusters}</span>
          <input
            type="range"
            min={1}
            max={4}
            value={maxClusters}
            onChange={(event) => {
              const next = Number(event.target.value);
              setMaxClusters(next);
              if (next < minClusters) setMinClusters(next);
            }}
          />
        </label>
        <label className="field">
          <span>Concurrent queries: {burst}</span>
          <input
            type="range"
            min={1}
            max={40}
            value={burst}
            onChange={(event) => setBurst(Number(event.target.value))}
          />
        </label>
      </div>
      <div className="demo-controls">
        <label className="check">
          <input type="checkbox" checked={resultCache} onChange={(event) => setResultCache(event.target.checked)} />
          Result cache
        </label>
        <label className="check">
          <input type="checkbox" checked={diskCache} onChange={(event) => setDiskCache(event.target.checked)} />
          Disk cache
        </label>
        <label className="check">
          <input type="checkbox" checked={skipping} onChange={(event) => setSkipping(event.target.checked)} />
          Data skipping (Z-ordering or liquid clustering)
        </label>
      </div>
      <div className="row">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setWarm(false);
            setRan(true);
          }}
        >
          Run cold burst
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setWarm(true);
            setRan(true);
          }}
        >
          Run the same query again
        </button>
      </div>
      {ran ? (
        <div className="demo-stats" aria-live="polite">
          <div className="stat">
            <b>{clusters}</b>
            <span>Clusters in use</span>
          </div>
          <div className="stat">
            <b>{queued}</b>
            <span>Queries queued</span>
          </div>
          <div className="stat">
            <b>{latency} ms</b>
            <span>{warm ? "Warm" : "Cold"} latency, illustrative</span>
          </div>
          <div className="stat">
            <b>{scan.scanned} MB</b>
            <span>Bytes scanned, illustrative</span>
          </div>
          <div className="stat">
            <b>{scan.fromRemote} MB</b>
            <span>Read past the disk cache</span>
          </div>
        </div>
      ) : (
        <p className="note">Run a burst to see queueing, latency, and bytes scanned.</p>
      )}
      <p className="diagram-caption">
        Capacity in this simulation is {capacity} queries at once ({clusters} clusters × {size.slots}{" "}
        slots). A cold burst can queue. Running the same query again is one query. A result-cache
        hit skips the scan. The disk cache helps only after a warm read. Data skipping lowers
        bytes scanned when the query still reads the table.
      </p>
    </div>
  );
}

const topic: Topic = {
  slug: "databricks-sql-warehouse",
  title: "Databricks SQL warehouse tuning",
  summary:
    "A SQL warehouse queues queries when clusters are busy. Result cache, disk cache, and data skipping change how much work a repeat query does.",
  category: "Software Engineering",
  tags: ["databricks", "sql", "warehouse", "cache", "autoscaling"],
  order: 13,
  whatItIs: [
    "A Databricks SQL warehouse is the compute that runs SQL queries. Cluster size sets how much work one cluster can do. For classic and pro warehouses, a minimum and maximum number of clusters control autoscaling. When more queries arrive than the running clusters can take, extra queries wait in a queue.",
    "The source post points to part 2 of a Databricks SQL deep dive on warehouse tuning, caching, and production patterns, and to a site for more. This page explains those ideas. It does not summarize the video.",
  ],
  whyItMatters: {
    paragraphs: [
      "A slow dashboard is often a queue, a cold cache, or a scan of more files than the filter needs. Those are different fixes: more clusters, a warm cache, or data layout that lets the query skip files.",
      "Caches have limits. A result cache can return a previous answer when the query and the underlying tables are unchanged. A disk cache keeps recently read files on the warehouse machines. Neither cache helps a first read of new data.",
    ],
    uses: [
      "Sizing a warehouse for a burst of dashboard queries.",
      "Reading peak queued queries when latency rises at busy times.",
      "Comparing a cold run with a repeat run of the same query.",
      "Using Z-ordering or liquid clustering so filters scan fewer files.",
    ],
  },
  howItWorks: {
    intro: "A query either hits a cache or runs on a cluster. If every slot is busy, the query waits.",
    steps: [
      {
        title: "Admit or queue",
        body: "The warehouse checks free capacity. If a cluster can take the query, it starts. Otherwise the query waits in the queue.",
      },
      {
        title: "Scale clusters",
        body: "Between the minimum and maximum, autoscaling adds clusters when queued work builds up, and removes them when demand falls. A new cluster starts with cold local caches.",
      },
      {
        title: "Check the result cache",
        body: "If the same query already ran and the source tables have not changed, the warehouse can return the stored result without scanning the table again.",
      },
      {
        title: "Read through the disk cache",
        body: "Files read from cloud storage can be kept on local disk. A later read of those files can skip the remote fetch. Stopping the warehouse clears that local cache.",
      },
      {
        title: "Skip files the filter cannot match",
        body: "Z-ordering and liquid clustering group related values into fewer files. A selective filter can then skip files, which lowers bytes scanned.",
      },
    ],
  },
  source: {
    postUrl: "https://x.com/YoussefMrini/status/2138411180284600417",
    authorUsername: "YoussefMrini",
    createdAt: "2026-12-30T23:05:29.795Z",
    fullText:
      "Part 2 of our complete Databricks SQL deep dive — advanced warehouse tuning, caching, and production patterns every SQL dev should know (20 mins):\nhttps://t.co/KpshwD1Nb6\n\n#databricks\nVisit https://t.co/AIwXkywZG0 to learn more",
    linkedResources: [
      {
        label: "All you need to know about Databricks SQL (part 2)",
        url: "https://www.youtube.com/watch?v=xrNE4VDS-J4",
      },
      {
        label: "NextGen Lakehouse",
        url: "https://www.nextgenlakehouse.com/",
      },
    ],
  },
  Diagram,
  Demo,
};

export default topic;
