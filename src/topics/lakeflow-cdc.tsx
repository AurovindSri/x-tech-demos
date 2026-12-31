import { useMemo, useState } from "react";
import { FlowDiagram } from "../components/FlowDiagram";
import type { Topic } from "../lib/types";

type Change = {
  seq: number;
  op: "insert" | "update" | "delete";
  id: string;
  name: string;
  score: number | null;
};

type Row = {
  id: string;
  name: string;
  score: number | null;
  start: number;
  end: number | null;
};

const CHANGES: Change[] = [
  { seq: 1, op: "insert", id: "c1", name: "Ada", score: 10 },
  { seq: 2, op: "insert", id: "c2", name: "Lin", score: 20 },
  { seq: 3, op: "update", id: "c1", name: "Ada", score: 15 },
  { seq: 4, op: "insert", id: "c3", name: "", score: 8 },
  { seq: 5, op: "update", id: "c2", name: "Lin", score: 140 },
  { seq: 6, op: "delete", id: "c2", name: "Lin", score: 140 },
  { seq: 7, op: "update", id: "c1", name: "Ada Lovelace", score: 15 },
];

function applyChange(rows: Row[], change: Change, scd2: boolean): Row[] {
  if (change.op === "delete") {
    if (!scd2) return rows.filter((row) => row.id !== change.id);
    return rows.map((row) =>
      row.id === change.id && row.end === null ? { ...row, end: change.seq } : row,
    );
  }
  const current = rows.find((row) => row.id === change.id && row.end === null);
  if (!current) {
    return [...rows, { id: change.id, name: change.name, score: change.score, start: change.seq, end: null }];
  }
  if (!scd2) {
    return rows.map((row) =>
      row.id === change.id && row.end === null
        ? { ...row, name: change.name, score: change.score }
        : row,
    );
  }
  return [
    ...rows.map((row) =>
      row.id === change.id && row.end === null ? { ...row, end: change.seq } : row,
    ),
    { id: change.id, name: change.name, score: change.score, start: change.seq, end: null },
  ];
}

function Diagram({ step }: { step: number }) {
  const active = [
    ["feed", "apply"],
    ["apply", "table"],
    ["table", "quality"],
    ["quality", "approve"],
    ["approve", "prod"],
  ][Math.min(step, 4)];
  return (
    <FlowDiagram
      caption="Lakeflow CDC and CI"
      activeIds={active}
      nodes={[
        { id: "feed", label: "Change feed", x: 70, y: 48 },
        { id: "apply", label: "Apply", x: 210, y: 48 },
        { id: "table", label: "Target", x: 350, y: 48 },
        { id: "quality", label: "Quality", x: 140, y: 155 },
        { id: "approve", label: "Approval", x: 280, y: 155 },
        { id: "prod", label: "Production", x: 210, y: 228 },
      ]}
      edges={[
        { from: "feed", to: "apply" },
        { from: "apply", to: "table" },
        { from: "table", to: "quality" },
        { from: "quality", to: "approve" },
        { from: "approve", to: "prod" },
      ]}
    />
  );
}

function Demo() {
  const [scd2, setScd2] = useState(false);
  const [applied, setApplied] = useState(0);
  const [rejectNull, setRejectNull] = useState(true);
  const [maxScore, setMaxScore] = useState(100);
  const [uniqueIds, setUniqueIds] = useState(true);
  const [stage, setStage] = useState("Not started");
  const [log, setLog] = useState<string[]>(["Pipeline idle."]);
  const [waiting, setWaiting] = useState(false);

  const rows = useMemo(() => {
    let next: Row[] = [];
    for (const change of CHANGES.slice(0, applied)) next = applyChange(next, change, scd2);
    return next;
  }, [applied, scd2]);

  const live = rows.filter((row) => row.end === null);

  function qualityErrors(): string[] {
    const errors: string[] = [];
    if (rejectNull) {
      for (const row of live) {
        if (!row.name || row.score === null) errors.push(`${row.id} has a null or empty field`);
      }
    }
    for (const row of live) {
      if (row.score !== null && (row.score < 0 || row.score > maxScore)) {
        errors.push(`${row.id} score ${row.score} is outside 0–${maxScore}`);
      }
    }
    if (uniqueIds) {
      const seen = new Set<string>();
      for (const row of live) {
        if (seen.has(row.id)) errors.push(`duplicate live id ${row.id}`);
        seen.add(row.id);
      }
    }
    return errors;
  }

  function runCi() {
    setWaiting(false);
    const steps = ["Lint passed.", "Unit tests passed."];
    const errors = qualityErrors();
    if (applied < CHANGES.length) {
      setStage("Blocked");
      setLog(["Apply every change before the CI run.", ...steps]);
      return;
    }
    if (errors.length > 0) {
      setStage("Data quality failed");
      setLog([`Data-quality checks failed: ${errors.join("; ")}. Deployment blocked.`, ...steps]);
      return;
    }
    setStage("Waiting for approval");
    setWaiting(true);
    setLog(["Deployment protection rule: waiting for approval before production.", "Data-quality checks passed.", ...steps]);
  }

  return (
    <div className="demo">
      <p>
        Apply a sample change feed, switch Type 1 and Type 2, then run a simulated GitHub
        Actions pipeline. The change at sequence 4 inserts an empty name, and sequence 5 writes
        a score of 140, so the default quality rules fail until you relax them. This page does
        not call Databricks or GitHub.
      </p>
      <div className="row">
        <label className="check">
          <input type="checkbox" checked={scd2} onChange={(event) => { setScd2(event.target.checked); setApplied(0); }} />
          Store as SCD Type 2
        </label>
        <button
          type="button"
          className="btn btn-primary"
          disabled={applied >= CHANGES.length}
          onClick={() => setApplied((count) => count + 1)}
        >
          Apply next change
        </button>
        <button type="button" className="btn" onClick={() => setApplied(0)}>
          Reset table
        </button>
      </div>
      <p className="diagram-caption">
        {applied === 0
          ? "No changes applied."
          : `Last change: ${CHANGES[applied - 1].op} ${CHANGES[applied - 1].id} at sequence ${CHANGES[applied - 1].seq}.`}
      </p>
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead>
            <tr>
              <th>id</th>
              <th>name</th>
              <th>score</th>
              {scd2 ? <th>start</th> : null}
              {scd2 ? <th>end</th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={`${row.id}-${row.start}-${index}`}>
                <td>{row.id}</td>
                <td>{row.name || "(empty)"}</td>
                <td>{row.score ?? "null"}</td>
                {scd2 ? <td>{row.start}</td> : null}
                {scd2 ? <td>{row.end ?? "current"}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="demo-controls">
        <label className="check">
          <input type="checkbox" checked={rejectNull} onChange={(event) => setRejectNull(event.target.checked)} />
          Reject empty names
        </label>
        <label className="field">
          <span>Max score: {maxScore}</span>
          <input
            type="range"
            min={20}
            max={200}
            value={maxScore}
            onChange={(event) => setMaxScore(Number(event.target.value))}
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={uniqueIds} onChange={(event) => setUniqueIds(event.target.checked)} />
          Require unique live ids
        </label>
      </div>
      <div className="row">
        <button type="button" className="btn" onClick={runCi}>
          Run GitHub Actions
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!waiting}
          onClick={() => {
            setWaiting(false);
            setStage("Deployed");
            setLog((current) => ["Approved. Production deployment finished.", ...current]);
          }}
        >
          Approve production
        </button>
      </div>
      <p className="callout" aria-live="polite">
        CI stage: {stage}
      </p>
      <ol className="log">
        {log.map((line, index) => (
          <li key={`${line}-${index}`}>{line}</li>
        ))}
      </ol>
    </div>
  );
}

const topic: Topic = {
  slug: "lakeflow-cdc",
  title: "Lakeflow change data capture",
  summary:
    "Lakeflow CDC applies inserts, updates, and deletes to a target table. A CI pipeline can check data quality and wait for approval before production.",
  category: "Software Engineering",
  tags: ["databricks", "cdc", "lakeflow", "scd", "github actions"],
  order: 12,
  whatItIs: [
    "Change data capture records inserts, updates, and deletes from a source system and applies them to a target table. In Databricks Lakeflow, AUTO CDC reads a change feed and writes a streaming table. SCD Type 1 keeps only the latest row for each key. SCD Type 2 keeps history, with a start and end on each version.",
    "The source post describes an end-to-end Lakeflow CDC setup with GitHub Actions, later extended with a Python script for data-quality validation and a deployment protection rule. The post says a full YouTube video is still to come. This page does not describe that video.",
  ],
  whyItMatters: {
    paragraphs: [
      "A target table that only sees the latest snapshot loses deletes and the order of updates. A change feed plus a sequence column lets the pipeline apply each change, including deletes, in order.",
      "Shipping that pipeline through CI matters because a bad row can pass code review and still land in production. Data-quality checks and a protection rule that waits for approval stop that deployment.",
    ],
    uses: [
      "Keeping a current customer table in sync with an operational database.",
      "Keeping a history table when Type 2 changes must be auditable.",
      "Failing a GitHub Actions run when null, range, or uniqueness checks fail.",
      "Holding a production deploy until a person approves it.",
    ],
  },
  howItWorks: {
    intro: "Changes arrive in sequence, the target is updated, and CI decides whether that result may be deployed.",
    steps: [
      {
        title: "Read the change feed",
        body: "Each record carries a key, an operation, and a sequence value so out-of-order arrivals can be applied in the right order.",
      },
      {
        title: "Apply the change",
        body: "An insert or update upserts the key. A delete removes the row for Type 1, or closes the current version for Type 2.",
      },
      {
        title: "Choose Type 1 or Type 2",
        body: "Type 1 overwrites the current row. Type 2 ends the previous version and inserts a new one, so earlier values stay queryable.",
      },
      {
        title: "Run quality checks",
        body: "A CI job can lint, run unit tests, and then check the table for nulls, ranges, and duplicate keys. A failed check blocks deployment.",
      },
      {
        title: "Wait for approval",
        body: "A deployment protection rule pauses the production job until someone approves it. Passing tests alone does not deploy.",
      },
    ],
  },
  source: {
    postUrl: "https://x.com/AbiolaDavid01/status/2138410086573998298",
    authorUsername: "AbiolaDavid01",
    createdAt: "2026-12-30T23:01:09.034Z",
    fullText:
      "🎉Databricks Lakeflow CDC End-to-End CI/CD with GitHub Actions now extended to include python script containing data-quality validation logic and deployment protection rule.\n\n✅ Watch out for the full end-to-end YouTube video soon.\n\n#Databricks #DataEngineering #DatabricksMVP https://t.co/kLhspeingt",
    linkedResources: [
      {
        label: "Image attached to the post",
        url: "https://x.com/AbiolaDavid01/status/2138410086573998298/photo/1",
      },
    ],
  },
  Diagram,
  Demo,
};

export default topic;
