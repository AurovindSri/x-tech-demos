import { useMemo, useState } from "react";
import { FlowDiagram } from "../components/FlowDiagram";
import type { Topic } from "../lib/types";

type Dataset = {
  name: string;
  columns: string;
  upstream: string;
};

const START: Dataset[] = [
  { name: "raw_orders", columns: "order_id, amount, ordered_at", upstream: "" },
  { name: "cleaned_orders", columns: "order_id, amount, ordered_at", upstream: "raw_orders" },
  { name: "daily_revenue", columns: "ordered_at, amount", upstream: "cleaned_orders" },
  { name: "order_counts", columns: "ordered_at, order_id", upstream: "cleaned_orders" },
];

function splitList(value: string): string[] {
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

function analyze(datasets: Dataset[]) {
  const byName = new Map(datasets.map((dataset) => [dataset.name, dataset]));
  const errors: { name: string; message: string }[] = [];

  for (const dataset of datasets) {
    const parents = splitList(dataset.upstream);
    for (const parent of parents) {
      if (!byName.has(parent)) {
        errors.push({ name: dataset.name, message: `${dataset.name} reads missing dataset ${parent}` });
      }
    }
    const available = new Set<string>();
    for (const parent of parents) {
      const source = byName.get(parent);
      if (source) splitList(source.columns).forEach((column) => available.add(column));
    }
    if (parents.length === 0) continue;
    for (const column of splitList(dataset.columns)) {
      if (!available.has(column)) {
        const suggestion = [...available].find(
          (candidate) => candidate.startsWith(column.slice(0, 3)) || column.startsWith(candidate.slice(0, 3)),
        );
        errors.push({
          name: dataset.name,
          message: suggestion
            ? `${dataset.name}: unresolved column ${column}. Did you mean ${suggestion}?`
            : `${dataset.name}: unresolved column ${column}`,
        });
      }
    }
  }

  const order: string[] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();
  let cycle = false;

  function visit(name: string) {
    if (visited.has(name) || !byName.has(name)) return;
    if (visiting.has(name)) {
      cycle = true;
      return;
    }
    visiting.add(name);
    for (const parent of splitList(byName.get(name)!.upstream)) visit(parent);
    visiting.delete(name);
    visited.add(name);
    order.push(name);
  }

  for (const dataset of datasets) visit(dataset.name);
  if (cycle) errors.push({ name: datasets[0]?.name ?? "", message: "The graph has a cycle" });

  return { errors, order, bad: new Set(errors.map((error) => error.name)) };
}

function Diagram({ step }: { step: number }) {
  const active = [
    ["declare", "graph"],
    ["graph", "dry"],
    ["dry", "run"],
    ["run", "order"],
    ["connect", "run"],
  ][Math.min(step, 4)];
  return (
    <FlowDiagram
      caption="Spark Declarative Pipelines flow"
      activeIds={active}
      nodes={[
        { id: "declare", label: "Declare", x: 70, y: 48 },
        { id: "graph", label: "Graph", x: 210, y: 48 },
        { id: "dry", label: "Dry run", x: 350, y: 48 },
        { id: "run", label: "Run", x: 140, y: 155 },
        { id: "order", label: "In order", x: 280, y: 155 },
        { id: "connect", label: "Connect", x: 210, y: 228 },
      ]}
      edges={[
        { from: "declare", to: "graph" },
        { from: "graph", to: "dry" },
        { from: "dry", to: "run" },
        { from: "run", to: "order" },
        { from: "connect", to: "run" },
      ]}
    />
  );
}

function Demo() {
  const [datasets, setDatasets] = useState<Dataset[]>(START);
  const [connect, setConnect] = useState(false);
  const [ran, setRan] = useState<string[]>([]);
  const [log, setLog] = useState("No run yet. Dry-run checks names and writes nothing.");
  const analysis = useMemo(() => analyze(datasets), [datasets]);

  function update(index: number, patch: Partial<Dataset>) {
    setDatasets((current) => current.map((dataset, i) => (i === index ? { ...dataset, ...patch } : dataset)));
    setRan([]);
  }

  function dryRun() {
    setRan([]);
    if (analysis.errors.length > 0) {
      setLog(
        `spark-pipelines dry-run failed. Exit code 1. Files written: 0. ${analysis.errors[0].message}`,
      );
      return;
    }
    setLog("spark-pipelines dry-run passed. Exit code 0. Files written: 0. The graph resolved.");
  }

  function run() {
    if (analysis.errors.length > 0) {
      setRan([]);
      setLog("spark-pipelines run stopped before writing. The graph did not resolve. Files written: 0.");
      return;
    }
    setRan([]);
    analysis.order.forEach((name, index) => {
      window.setTimeout(() => {
        setRan((current) => [...current, name]);
        setLog(
          index === analysis.order.length - 1
            ? `Run finished. Datasets ran in dependency order: ${analysis.order.join(" → ")}.`
            : `Running ${name}…`,
        );
      }, index * 450);
    });
  }

  return (
    <div className="demo">
      <p>
        Edit a dataset, then dry-run or run. This page simulates the checks. It does not start
        Spark. The startup times are the figures from the source post: 5–7 seconds for a local
        session, and 1 second with Spark Connect at <code>sc://localhost</code>.
      </p>
      <div className="nodes">
        {datasets.map((dataset, index) => (
          <article
            className={analysis.bad.has(dataset.name) ? "node badbox" : "node"}
            key={dataset.name}
          >
            <h3>{dataset.name}</h3>
            <label className="field">
              <span>Columns</span>
              <input
                value={dataset.columns}
                onChange={(event) => update(index, { columns: event.target.value })}
              />
            </label>
            <label className="field">
              <span>Reads from</span>
              <input
                value={dataset.upstream}
                onChange={(event) => update(index, { upstream: event.target.value })}
                placeholder="none"
              />
            </label>
            <p className="diagram-caption">
              {ran.includes(dataset.name) ? "Finished in this run" : "Not run yet"}
            </p>
          </article>
        ))}
      </div>
      <div className="row">
        <button
          type="button"
          className="btn"
          onClick={() =>
            update(
              1,
              { columns: "order_id, amout, ordered_at" },
            )
          }
        >
          Introduce amout typo
        </button>
        <button type="button" className="btn" onClick={() => setDatasets(START)}>
          Reset pipeline
        </button>
        <button type="button" className="btn" onClick={dryRun}>
          Dry run
        </button>
        <button type="button" className="btn btn-primary" onClick={run}>
          Run
        </button>
      </div>
      <label className="check">
        <input type="checkbox" checked={connect} onChange={(event) => setConnect(event.target.checked)} />
        Use Spark Connect (<code>--remote sc://localhost</code>)
      </label>
      <div className="demo-stats" aria-live="polite">
        <div className="stat">
          <b>{connect ? "1 s" : "5–7 s"}</b>
          <span>Session startup in the post</span>
        </div>
        <div className="stat">
          <b>{analysis.errors.length === 0 ? "ready" : "blocked"}</b>
          <span>Graph check</span>
        </div>
        <div className="stat">
          <b>{ran.length}</b>
          <span>Datasets finished</span>
        </div>
      </div>
      <p className="callout" aria-live="polite">
        {log}
      </p>
      {analysis.order.length > 0 && analysis.errors.length === 0 ? (
        <p className="diagram-caption">Dependency order: {analysis.order.join(" → ")}</p>
      ) : null}
    </div>
  );
}

const topic: Topic = {
  slug: "spark-declarative-pipelines",
  title: "Spark Declarative Pipelines",
  summary:
    "You declare the datasets a Spark pipeline should produce. A dry run checks the graph before anything is written, and a run executes datasets in dependency order.",
  category: "Software Engineering",
  tags: ["spark", "pipelines", "etl", "dry-run", "spark connect"],
  order: 9,
  whatItIs: [
    "Spark Declarative Pipelines is a framework in Apache Spark for defining data pipelines by the tables they should produce. You declare each dataset and the query that fills it. Spark builds a graph from those reads and runs the datasets in dependency order.",
    "The spark-pipelines command line is how a project is created, checked, and run. spark-pipelines dry-run resolves the graph without reading or writing data. spark-pipelines run executes the pipeline. The --remote option sends that work to a Spark Connect server.",
  ],
  whyItMatters: {
    paragraphs: [
      "A misspelled column can fail late, after a job has already written partial output. The source post shows a dry run catching amout instead of amount, exiting with code 1, and writing zero files. That check can sit in front of a real run.",
      "The same post reports that --remote sc://localhost dropped local session startup from 5–7 seconds to 1 second. Those are the post's measurements, not a result from this page.",
    ],
    uses: [
      "ETL projects that should fail on a bad column before they write tables.",
      "CI checks that run spark-pipelines dry-run and stop a change when the exit code is not zero.",
      "Pipelines whose datasets depend on each other and must run in graph order.",
      "Local development against a Spark Connect server instead of starting a new session for every command.",
    ],
  },
  howItWorks: {
    intro:
      "A pipeline is a set of dataset definitions. Spark turns the reads into a graph, checks that graph, and only then runs the datasets.",
    steps: [
      {
        title: "Declare datasets",
        body: "Each dataset names its columns and the tables it reads. The declaration is the pipeline. You do not write the schedule by hand.",
      },
      {
        title: "Build the graph from reads",
        body: "If cleaned_orders reads raw_orders, the graph records that edge. A dataset cannot run before the datasets it reads.",
      },
      {
        title: "Dry-run the graph",
        body: "spark-pipelines dry-run resolves tables and columns and checks the graph. It does not read or write data. An unresolved column fails the command.",
      },
      {
        title: "Run in dependency order",
        body: "spark-pipelines run builds the same graph and runs datasets only after their upstream datasets are ready.",
      },
      {
        title: "Optionally use Spark Connect",
        body: "Passing --remote sc://localhost sends the command to a Connect server. The source post says this cut local session startup from 5–7 seconds to 1 second.",
      },
    ],
  },
  source: {
    postUrl: "https://x.com/ApacheSpark/status/2137584862718820378",
    authorUsername: "ApacheSpark",
    createdAt: "2026-12-28T00:00:00.000Z",
    fullText:
      "Spark Declarative Pipelines in Apache Spark 4.3:\n🔸 spark-pipelines dry-run catches an unresolved column (amout → amount) with exit code 1 and writes zero files\n🔸 spark-pipelines run builds the graph from reads and runs datasets in dependency order\n🔸 --remote sc://localhost (Spark Connect) dropped session startup from 5–7 s locally to 1 s\n🔗 Guide: https://t.co/4niBy4t2Fy\n#ApacheSpark",
    linkedResources: [
      {
        label: "Spark Declarative Pipelines Programming Guide",
        url: "https://spark.apache.org/docs/latest/declarative-pipelines-programming-guide.html",
      },
    ],
  },
  Diagram,
  Demo,
};

export default topic;
