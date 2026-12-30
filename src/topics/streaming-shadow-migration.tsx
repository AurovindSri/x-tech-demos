import { useMemo, useState } from "react";
import { FlowDiagram } from "../components/FlowDiagram";
import type { Topic } from "../lib/types";

type Stage = "shadow" | "reverse-shadow" | "cleanup";

type EventRow = {
  id: string;
  user: string;
  eventTime: number;
  arrivedAt: number;
  oldValue: number;
  newValue: number;
};

const EVENTS: EventRow[] = [
  { id: "e1", user: "u1", eventTime: 10, arrivedAt: 10, oldValue: 4, newValue: 4 },
  { id: "e2", user: "u2", eventTime: 11, arrivedAt: 14, oldValue: 7, newValue: 7 },
  { id: "e3", user: "u1", eventTime: 12, arrivedAt: 12, oldValue: 5, newValue: 5 },
  { id: "e4", user: "u3", eventTime: 9, arrivedAt: 13, oldValue: 2, newValue: 3 },
  { id: "e5", user: "u2", eventTime: 13, arrivedAt: 13, oldValue: 8, newValue: 8 },
  { id: "e6", user: "u4", eventTime: 14, arrivedAt: 16, oldValue: 1, newValue: 1 },
  { id: "e7", user: "u3", eventTime: 15, arrivedAt: 15, oldValue: 3, newValue: 6 },
  { id: "e8", user: "u1", eventTime: 16, arrivedAt: 16, oldValue: 6, newValue: 6 },
];

function Diagram({ step }: { step: number }) {
  const active = [
    ["old", "shadow"],
    ["shadow", "check"],
    ["check", "cutover"],
    ["cutover", "new"],
    ["new", "cleanup"],
  ][Math.min(step, 4)];
  return (
    <FlowDiagram
      caption="Shadow migration stages"
      activeIds={active}
      nodes={[
        { id: "old", label: "Original", x: 70, y: 48 },
        { id: "shadow", label: "Shadow", x: 210, y: 48 },
        { id: "check", label: "Checks", x: 350, y: 48 },
        { id: "cutover", label: "Cutover", x: 140, y: 155 },
        { id: "new", label: "New live", x: 280, y: 155 },
        { id: "cleanup", label: "Cleanup", x: 210, y: 228 },
      ]}
      edges={[
        { from: "old", to: "shadow" },
        { from: "shadow", to: "check" },
        { from: "check", to: "cutover" },
        { from: "cutover", to: "new" },
        { from: "new", to: "cleanup" },
      ]}
    />
  );
}

function owner(eventTime: number, cutover: number, stage: Stage, mode: "event" | "wall", arrivedAt: number) {
  if (stage === "shadow") return "original";
  if (stage === "cleanup") return "new";
  const stamp = mode === "event" ? eventTime : arrivedAt;
  if (stamp < cutover) return "original";
  if (stamp > cutover) return "new";
  return "both";
}

function Demo() {
  const [stage, setStage] = useState<Stage>("shadow");
  const [cutover, setCutover] = useState(12);
  const [mode, setMode] = useState<"event" | "wall">("event");
  const [tolerance, setTolerance] = useState(30);
  const [log, setLog] = useState<string[]>([
    "Stage is shadow. The original pipeline serves every result. The new pipeline reads the same events and writes nothing live.",
  ]);

  const rows = useMemo(() => {
    return EVENTS.map((event) => {
      const live = owner(event.eventTime, cutover, stage, mode, event.arrivedAt);
      const compared = Math.abs(event.oldValue - event.newValue) === 0;
      return { ...event, live, compared };
    });
  }, [cutover, stage, mode]);

  const compared = rows.length;
  const mismatches = rows.filter((row) => !row.compared).length;
  const mismatchPct = (mismatches / compared) * 100;
  const checkPasses = mismatchPct <= tolerance;

  const owners = rows.map((row) => row.live);
  const unowned = owners.filter((value) => value !== "original" && value !== "new" && value !== "both").length;
  const doubled = rows.filter((row) => row.live === "both").length;

  function record(message: string) {
    setLog((current) => [message, ...current]);
  }

  function promote() {
    if (stage === "shadow") {
      if (!checkPasses) {
        record(`Promotion blocked. Mismatch is ${mismatchPct.toFixed(1)}%, above the ${tolerance}% tolerance.`);
        return;
      }
      setStage("reverse-shadow");
      record(
        `Moved to reverse shadow. Cutover event time is ${cutover}. The new pipeline writes results after the cutover. The original keeps running as a dry run.`,
      );
      return;
    }
    if (stage === "reverse-shadow") {
      setStage("cleanup");
      record("Cleanup. The original pipeline is retired. This is the step that cannot be undone.");
    }
  }

  function rollback() {
    if (stage === "shadow") {
      record("Already on the original. Nothing to roll back.");
      return;
    }
    if (stage === "cleanup") {
      record("Cleanup already retired the original. Rollback is no longer available.");
      return;
    }
    setStage("shadow");
    record(
      "Rollback. The original takes writes again. Its state kept updating during reverse shadow, so nothing was rebuilt.",
    );
  }

  return (
    <div className="demo">
      <p>
        A small event stream feeds an original pipeline and a new one. Event time is when the
        event happened. Arrival time is when this simulation delivers it. The numbers are
        sample data. Two of the eight sample results differ, so the mismatch starts at 25%.
        Meta's write-up used a 2% limit on real pipelines. Lower the slider to 2% to see
        promotion blocked, or leave it high enough to advance.
      </p>
      <div className="demo-controls">
        <label className="field">
          <span>Cutover time: {cutover}</span>
          <input
            type="range"
            min={9}
            max={16}
            value={cutover}
            onChange={(event) => setCutover(Number(event.target.value))}
          />
        </label>
        <label className="field">
          <span>Mismatch tolerance: {tolerance}%</span>
          <input
            type="range"
            min={0}
            max={40}
            value={tolerance}
            onChange={(event) => setTolerance(Number(event.target.value))}
          />
        </label>
        <label className="field">
          <span>Cutover clock</span>
          <select value={mode} onChange={(event) => setMode(event.target.value as "event" | "wall")}>
            <option value="event">Event time</option>
            <option value="wall">Arrival time, a wall-clock stand-in</option>
          </select>
        </label>
      </div>
      <div className="demo-stats" aria-live="polite">
        <div className="stat">
          <b>{stage}</b>
          <span>Stage</span>
        </div>
        <div className="stat">
          <b>{stage === "shadow" ? "original" : stage === "cleanup" ? "new" : "split"}</b>
          <span>Live writer</span>
        </div>
        <div className="stat">
          <b>{mismatchPct.toFixed(1)}%</b>
          <span>Sample mismatch</span>
        </div>
        <div className="stat">
          <b>{checkPasses ? "pass" : "fail"}</b>
          <span>Correctness check</span>
        </div>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead>
            <tr>
              <th>Event</th>
              <th>Event time</th>
              <th>Arrived</th>
              <th>Live owner</th>
              <th>Old / new</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  {row.id} · {row.user}
                  {row.arrivedAt !== row.eventTime ? " · late" : ""}
                </td>
                <td>{row.eventTime}</td>
                <td>{row.arrivedAt}</td>
                <td>{row.live}</td>
                <td>
                  {row.oldValue} / {row.newValue}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="diagram-caption">
        {mode === "event"
          ? `Event-time cutover: results before ${cutover} stay with the original, results after it go to the new pipeline, and a result exactly at ${cutover} is written by both, matching the safety margin in Meta's write-up.`
          : "Arrival-time cutover: a late event can be assigned by when it showed up, so a result can be written twice or by the wrong pipeline."}{" "}
        Unowned results: {unowned}. Boundary writes by both: {doubled}.
      </p>
      <div className="row">
        <button type="button" className="btn btn-primary" onClick={promote} disabled={stage === "cleanup"}>
          Advance stage
        </button>
        <button type="button" className="btn" onClick={rollback}>
          Roll back
        </button>
      </div>
      <ol className="log" aria-live="polite">
        {log.map((line, index) => (
          <li key={`${line}-${index}`}>{line}</li>
        ))}
      </ol>
    </div>
  );
}

const topic: Topic = {
  slug: "streaming-shadow-migration",
  title: "Streaming shadow migration",
  summary:
    "Meta moved live ads-ranking pipelines with a shadow, reverse shadow, and cleanup cycle, an event-time cutover, and a rollback that does not rebuild state.",
  category: "Software Engineering",
  tags: ["streaming", "migration", "shadow", "meta", "cutover"],
  order: 10,
  whatItIs: [
    "A shadow migration runs a new pipeline beside the old one on the same live data. The old pipeline keeps serving. After the checks stay clean, the two swap roles: the new pipeline serves, and the old one keeps running so it can take over again. Cleanup retires the old pipeline, and that is the only step that cannot be undone.",
    "Meta used this lifecycle for a batch data-ingestion migration, then applied it to the real-time pipelines behind ads ranking. The source post says the lifecycle, a CLI that safety-checks and records every stage change, a shared dashboard, and batched capacity planning carried over. Cutover by event time, correctness checks that do not require an exact match, and a rollback path that needs no rebuilding were built for streaming.",
  ],
  whyItMatters: {
    paragraphs: [
      "A streaming pipeline never reaches a natural finish line, and two live copies are rarely in exact agreement at the same instant. A migration that waits for a perfect match, or that switches on the wall clock, can hide real bugs or assign the same result to both pipelines.",
      "Keeping the original pipeline running until cleanup means a rollback can flip writes back without rebuilding its state. The cost is capacity: both pipelines run for a while, which is why the work was planned in batches.",
    ],
    uses: [
      "Replacing a stateful streaming job without taking ranking or serving offline.",
      "Comparing a new pipeline with the live one when results differ by a few seconds.",
      "Handing writes from one pipeline to another so each result has an owner.",
      "Rolling a cutover back while the original pipeline is still warm.",
    ],
  },
  howItWorks: {
    intro:
      "Each pipeline moves through the same stages. A stage change is checked, recorded, and reversible until cleanup.",
    steps: [
      {
        title: "Shadow",
        body: "The new pipeline reads the same live events. The original keeps writing the results that readers use. The new pipeline needs time to warm up before checks start.",
      },
      {
        title: "Compare without an exact match",
        body: "Values are compared where both pipelines wrote the same user at nearly the same time. Meta allowed at most 2% of compared users to differ in an hourly check, and required enough comparisons for the hour to count.",
      },
      {
        title: "Cut over by event time",
        body: "Reverse shadow starts at a cutover time based on when events happened. The original writes results up to that time. The new pipeline writes results after it. A result labeled exactly at the cutover is written by both, as a safety margin.",
      },
      {
        title: "Keep the original warm",
        body: "After cutover the original still processes events and logs what it would have written. It no longer writes the store that readers use. Switching back does not rebuild that state.",
      },
      {
        title: "Clean up",
        body: "After the new pipeline has served cleanly, the original is retired. Until that step, a recorded rollback can return writes to the original.",
      },
    ],
  },
  source: {
    postUrl: "https://x.com/Meta_Engineers/status/2137579336890990735",
    authorUsername: "Meta_Engineers",
    createdAt: "2026-12-28T00:00:00.000Z",
    fullText:
      "📐 Can a migration methodology built for batch jobs survive streaming? We put the playbook from our data ingestion migration to the test on the real-time pipelines behind ads ranking.\n✅ What carried over: the shadow, reverse shadow, and cleanup life cycle; a CLI that safety-checks and records every stage change; a shared dashboard; and batched capacity planning.\n⚙️ What we built from scratch: a cutover defined by event time so every result has an owner, correctness checks that don't require an exact match, and a rollback path that needs no rebuilding.\n🔗 Read the technical deep dive: https://t.co/wlqdQ4aiCH",
    linkedResources: [
      {
        label: "From Batch to Streaming: Reusing a Migration Methodology at Meta Scale",
        url: "https://engineering.fb.com/2026/12/14/data-infrastructure/from-batch-to-streaming-reusing-a-migration-methodology-at-meta-scale/",
      },
    ],
  },
  Diagram,
  Demo,
};

export default topic;
