import { useMemo, useState } from "react";
import { FlowDiagram } from "../components/FlowDiagram";
import type { Topic } from "../lib/types";

type CaseRow = {
  id: string;
  input: string;
  expected: string;
  difficulty: number;
  drift?: boolean;
};

const BASE_CASES: CaseRow[] = [
  { id: "c1", input: "I was charged twice for March.", expected: "billing", difficulty: 1 },
  { id: "c2", input: "The export button does nothing.", expected: "bug", difficulty: 1 },
  { id: "c3", input: "Where is my package?", expected: "shipping", difficulty: 1 },
  { id: "c4", input: "Tracking says delivered, but the box never arrived.", expected: "shipping", difficulty: 2 },
  { id: "c5", input: "The invoice PDF opens as a blank page.", expected: "bug", difficulty: 2 },
  { id: "c6", input: "Can I change the card on file before renewal?", expected: "billing", difficulty: 2 },
  {
    id: "c7",
    input: "You charged me, and the app crashed when I opened the receipt.",
    expected: "billing",
    difficulty: 3,
  },
  { id: "c8", input: "Refund the duplicate charge and fix the crash.", expected: "billing", difficulty: 3 },
];

const DRIFT_CASES: CaseRow[] = [
  { id: "d1", input: "My statement looks wrong after the plan change.", expected: "billing", difficulty: 3, drift: true },
  { id: "d2", input: "The receipt screen freezes on tap.", expected: "bug", difficulty: 2, drift: true },
  { id: "d3", input: "Courier marked it delivered to the wrong door.", expected: "shipping", difficulty: 3, drift: true },
  { id: "d4", input: "I paid, then the confirmation email never came.", expected: "billing", difficulty: 3, drift: true },
];

type Rubric = "exact" | "contains" | "label-only";

type ModelId = "swift" | "careful";

const MODELS: Record<ModelId, { name: string; skill: number; costPerCase: number }> = {
  swift: { name: "Swift (simulated)", skill: 1.4, costPerCase: 0.0002 },
  careful: { name: "Careful (simulated)", skill: 2.6, costPerCase: 0.0025 },
};

function promptBonus(prompt: string): number {
  const text = prompt.toLowerCase();
  let bonus = 0;
  if (text.includes("billing") && text.includes("bug") && text.includes("shipping")) bonus += 0.6;
  if (text.includes("one label") || text.includes("only the label")) bonus += 0.4;
  if (text.includes("charge") && text.includes("billing")) bonus += 0.5;
  if (text.includes("example")) bonus += 0.3;
  return bonus;
}

function simulate(model: ModelId, prompt: string, row: CaseRow, rubric: Rubric) {
  const bonus = promptBonus(prompt);
  const score = MODELS[model].skill + bonus - row.difficulty;
  const wantsOnly = /one label|only the label/i.test(prompt);
  let output = row.expected;
  let passed = score >= 1.2;

  if (!passed) {
    output = row.expected === "billing" ? "bug" : "billing";
  }
  if (passed && !wantsOnly && model === "swift") {
    output = `The label is ${row.expected}.`;
  }
  if (rubric === "exact") passed = output === row.expected;
  if (rubric === "contains") passed = output.toLowerCase().includes(row.expected);
  if (rubric === "label-only") passed = output === row.expected;

  return { output, passed };
}

function Diagram({ step }: { step: number }) {
  const active = [
    ["cases", "prompt"],
    ["prompt", "models"],
    ["models", "grader"],
    ["grader", "score"],
    ["score", "drift"],
  ][Math.min(step, 4)];
  return (
    <FlowDiagram
      caption="Eval loop"
      activeIds={active}
      nodes={[
        { id: "cases", label: "Test cases", x: 80, y: 50 },
        { id: "prompt", label: "Prompt", x: 210, y: 50 },
        { id: "models", label: "Two models", x: 340, y: 50 },
        { id: "grader", label: "Rubric", x: 140, y: 160 },
        { id: "score", label: "Accuracy", x: 280, y: 160 },
        { id: "drift", label: "Drift check", x: 210, y: 230 },
      ]}
      edges={[
        { from: "cases", to: "prompt" },
        { from: "prompt", to: "models" },
        { from: "models", to: "grader" },
        { from: "grader", to: "score" },
        { from: "score", to: "drift" },
      ]}
    />
  );
}

function Demo() {
  const [prompt, setPrompt] = useState(
    "Label the customer message with billing, bug, or shipping.",
  );
  const [rubric, setRubric] = useState<Rubric>("label-only");
  const [drift, setDrift] = useState(false);
  const [ran, setRan] = useState(false);

  const cases = drift ? [...BASE_CASES.slice(0, 4), ...DRIFT_CASES] : BASE_CASES;

  const results = useMemo(() => {
    return (["swift", "careful"] as ModelId[]).map((model) => {
      const rows = cases.map((row) => ({ row, ...simulate(model, prompt, row, rubric) }));
      const passed = rows.filter((row) => row.passed).length;
      return {
        model,
        rows,
        accuracy: passed / rows.length,
        cost: rows.length * MODELS[model].costPerCase,
      };
    });
  }, [cases, prompt, rubric]);

  return (
    <div className="demo">
      <p>
        Compare two simulated models on support-ticket labels. Edit the prompt or the rubric,
        run the suite, then turn on drift to see accuracy move when the case mix changes.
        Outputs are generated by a local scoring rule, not by a live model.
      </p>
      <label className="field">
        <span>Prompt</span>
        <textarea rows={4} value={prompt} onChange={(event) => setPrompt(event.target.value)} />
      </label>
      <p className="diagram-caption">
        The simulator rewards prompts that name all three labels, ask for one label only, say
        that a charge prefers billing, or include the word “example.”
      </p>
      <div className="demo-controls">
        <label className="field">
          <span>Rubric</span>
          <select value={rubric} onChange={(event) => setRubric(event.target.value as Rubric)}>
            <option value="label-only">Label only: output must be exactly the label</option>
            <option value="exact">Exact match to the expected string</option>
            <option value="contains">Contains: the expected label may sit inside a sentence</option>
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={drift} onChange={(event) => setDrift(event.target.checked)} />
          Drift set: replace easy cases with harder new traffic
        </label>
        <button type="button" className="btn btn-primary" onClick={() => setRan(true)}>
          Run eval
        </button>
      </div>
      {ran ? (
        <>
          <div className="demo-stats" aria-live="polite">
            {results.map((result) => (
              <div className="stat" key={result.model}>
                <b>{Math.round(result.accuracy * 100)}%</b>
                <span>
                  {MODELS[result.model].name} · ${result.cost.toFixed(4)} for {result.rows.length}{" "}
                  cases
                </span>
              </div>
            ))}
          </div>
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>Case</th>
                  <th>Expected</th>
                  <th>Swift</th>
                  <th>Careful</th>
                </tr>
              </thead>
              <tbody>
                {cases.map((row, index) => (
                  <tr key={row.id}>
                    <td>
                      {row.input}
                      {row.drift ? " (drift)" : ""}
                    </td>
                    <td>{row.expected}</td>
                    {results.map((result) => {
                      const cell = result.rows[index];
                      return (
                        <td key={result.model}>
                          <span className={cell.passed ? "pass" : "fail"}>
                            {cell.passed ? "pass" : "fail"}
                          </span>
                          <div>{cell.output}</div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="note">Run the eval to score both models on the current prompt and rubric.</p>
      )}
    </div>
  );
}

const topic: Topic = {
  slug: "llm-evaluations",
  title: "LLM evaluations",
  summary:
    "An eval is a fixed set of cases, a grader, and a score you can compare across prompts, models, cost, and later traffic.",
  category: "AI",
  tags: ["evals", "prompts", "accuracy", "drift", "anthropic"],
  order: 2,
  whatItIs: [
    "An evaluation, or eval, tests a model on your own inputs and grades the outputs. A public leaderboard has not seen your prompt, your labels, or your cost target. An eval gives you a number you can use to choose a model or to decide whether a prompt change helped. The source post points to Anthropic’s free Introduction to evals course, which walks through cases, grading, prompt fixes, and production drift.",
    "A minimum eval has test cases with expected answers, a way to run the prompt, and a grader. Code can check an exact field. A rubric, sometimes applied by a person or by another model, can grade freer text. After launch, the same idea runs in CI and on a sample of live traffic so drift shows up before users do.",
  ],
  whyItMatters: {
    paragraphs: [
      "Without an eval, prompt edits are judged by a few memorable examples. With one, you can see that a cheaper model already clears the accuracy floor, or that a prompt fix beats paying for a larger model.",
      "Production drift is the same measurement on a shifted case mix: new phrasing, a new product, or a seasonal spike. If accuracy falls on that sample, the prompt or the model needs another look.",
    ],
    uses: [
      "Choosing the cheapest model that meets an accuracy floor.",
      "Blocking a prompt change in CI when a smoke eval drops.",
      "Reviewing failed cases and editing the prompt before upgrading the model.",
      "Nightly checks on live traffic for accuracy drift.",
    ],
  },
  howItWorks: {
    intro: "A small eval is a loop: cases in, graded outputs out, then a decision.",
    steps: [
      {
        title: "Collect cases",
        body: "Write inputs from real work, each with an expected answer. Include the hard cases, not only the easy ones.",
      },
      {
        title: "Run the prompt",
        body: "Send each case through the prompt and model you want to measure. Record the raw output and the cost.",
      },
      {
        title: "Grade with a rubric",
        body: "Exact fields can be checked by code. Free text needs a rubric: what counts as correct, and whether extra wording is allowed.",
      },
      {
        title: "Compare accuracy and cost",
        body: "Score each model and prompt pair. Prefer the cheaper option that still clears the accuracy floor you set.",
      },
      {
        title: "Watch for drift",
        body: "Re-run on fresh traffic. A prompt that passed last month can fail when the incoming cases change.",
      },
    ],
  },
  source: {
    postUrl: "https://x.com/_vmlops/status/2124507650666983841",
    authorUsername: "_vmlops",
    createdAt: "2026-11-22T14:17:50.000Z",
    fullText:
      "Anthropic released a free Introduction to Evals course.\n\nYou'll learn:\n- Test AI outputs using real-world data\n- Compare models based on accuracy and cost\n- Improve prompts using failed test cases\n- Evaluate AI performance in production\n- Catch performance drift before it becomes a problem\n\n4 lessons. 1 hour. Free.\n\nIf you're building AI applications, this is worth learning.",
    linkedResources: [
      {
        label: "Image attached to the post",
        url: "https://x.com/_vmlops/status/2124507650666983841/photo/1",
      },
    ],
  },
  Diagram,
  Demo,
};

export default topic;
