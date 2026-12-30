import { useMemo, useState } from "react";
import { FlowDiagram } from "../components/FlowDiagram";
import type { Topic } from "../lib/types";

type Flags = {
  tools: boolean;
  memory: boolean;
  tightContext: boolean;
  guardrails: boolean;
};

type Frame = {
  title: string;
  detail: string;
  contextUsed: number;
  contextCap: number;
  memoryNote: string;
};

function buildRun(flags: Flags, priorMemory: string | null): Frame[] {
  const cap = flags.tightContext ? 4 : 8;
  const frames: Frame[] = [];
  const push = (title: string, detail: string, used: number, memoryNote: string) => {
    frames.push({ title, detail, contextUsed: Math.min(used, cap), contextCap: cap, memoryNote });
  };

  push(
    "Assemble context",
    priorMemory && flags.memory
      ? `The harness loads the task plus a memory note from the last session: "${priorMemory}".`
      : "The harness loads the task, the tool list, and the recent turns. No prior memory is available.",
    2,
    priorMemory && flags.memory ? priorMemory : "empty",
  );

  if (!flags.tools) {
    push(
      "Model chooses an action",
      "The model asks to open the failing test. Tools are off, so the harness has nothing to run.",
      3,
      "empty",
    );
    push(
      "Harness stops",
      "Without a sandbox or tools, the loop can only return text. The task stays unfinished.",
      3,
      "empty",
    );
    return frames;
  }

  push(
    "Model chooses a tool",
    "The model requests read_file on checkout.test.ts. The harness, not the model, opens the file.",
    3,
    "empty",
  );
  push(
    "Tool result returns",
    "The sandbox returns the test file. The harness appends that result to the context for the next turn.",
    flags.tightContext ? 4 : 4,
    "empty",
  );

  if (flags.tightContext) {
    push(
      "Context limit hits",
      "The window is full. The harness summarizes the earlier file read into one line and drops the raw output.",
      4,
      "empty",
    );
  }

  push(
    "Model proposes a fix",
    "The model asks to edit checkout.ts and change the tax rounding.",
    flags.tightContext ? 4 : 5,
    "empty",
  );

  if (flags.guardrails) {
    push(
      "Guardrail holds the edit",
      "File edits wait for approval. The harness pauses instead of writing. Credentials stay outside the sandbox.",
      flags.tightContext ? 4 : 6,
      "empty",
    );
  }

  push(
    "Harness applies the edit",
    flags.guardrails
      ? "After approval, the sandbox writes the file. A bad command would stay inside this isolated workspace."
      : "The sandbox writes the file immediately. Guardrails are off, so the edit does not wait.",
    flags.tightContext ? 4 : 6,
    "empty",
  );
  push(
    "Verification",
    "The harness runs the test suite. The agent may call the task done only after the check passes.",
    flags.tightContext ? 4 : 7,
    "empty",
  );

  const note = "checkout tax rounding fixed; tests passed";
  push(
    "Loop finishes",
    flags.memory
      ? `Tests passed. The harness writes a memory note to disk: "${note}".`
      : "Tests passed. Memory is off, so the next session will not see this result.",
    flags.tightContext ? 4 : 7,
    flags.memory ? note : "empty",
  );
  return frames;
}

function Diagram({ step }: { step: number }) {
  const active = [
    ["task", "harness"],
    ["harness", "model"],
    ["model", "tools"],
    ["tools", "harness"],
    ["harness", "memory"],
    ["harness", "verify"],
  ][Math.min(step, 5)];

  return (
    <FlowDiagram
      caption="Agent harness loop"
      activeIds={active}
      nodes={[
        { id: "task", label: "Task", x: 70, y: 40 },
        { id: "harness", label: "Harness", x: 210, y: 40 },
        { id: "model", label: "Model", x: 350, y: 40 },
        { id: "tools", label: "Tools", x: 70, y: 140 },
        { id: "memory", label: "Memory", x: 210, y: 140 },
        { id: "verify", label: "Checks", x: 350, y: 140 },
        { id: "done", label: "Done", x: 210, y: 220 },
      ]}
      edges={[
        { from: "task", to: "harness" },
        { from: "harness", to: "model" },
        { from: "model", to: "tools" },
        { from: "tools", to: "harness" },
        { from: "harness", to: "memory" },
        { from: "harness", to: "verify" },
        { from: "verify", to: "done" },
      ]}
    />
  );
}

function Demo() {
  const [flags, setFlags] = useState<Flags>({
    tools: true,
    memory: true,
    tightContext: false,
    guardrails: true,
  });
  const [savedMemory, setSavedMemory] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const frames = useMemo(() => buildRun(flags, savedMemory), [flags, savedMemory]);
  const frame = frames[Math.min(index, frames.length - 1)];

  function toggle(key: keyof Flags) {
    setFlags((current) => ({ ...current, [key]: !current[key] }));
    setIndex(0);
  }

  function next() {
    setIndex((current) => {
      const upcoming = Math.min(current + 1, frames.length - 1);
      const last = frames[upcoming];
      if (upcoming === frames.length - 1 && flags.memory && last.memoryNote !== "empty") {
        setSavedMemory(last.memoryNote);
      }
      return upcoming;
    });
  }

  return (
    <div className="demo">
      <p>
        Step through a harness fixing a failing checkout test. Toggle the parts around the model
        and watch the loop change. This is a scripted simulation, not a live model.
      </p>
      <div className="demo-controls">
        <label className="check">
          <input type="checkbox" checked={flags.tools} onChange={() => toggle("tools")} />
          Tools and sandbox
        </label>
        <label className="check">
          <input type="checkbox" checked={flags.memory} onChange={() => toggle("memory")} />
          Memory on disk
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={flags.tightContext}
            onChange={() => toggle("tightContext")}
          />
          Tight context limit
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={flags.guardrails}
            onChange={() => toggle("guardrails")}
          />
          Guardrails
        </label>
      </div>
      <div className="demo-stats" aria-live="polite">
        <div className="stat">
          <b>
            {frame.contextUsed}/{frame.contextCap}
          </b>
          <span>Context slots used</span>
        </div>
        <div className="stat">
          <b>{flags.memory && (savedMemory || frame.memoryNote !== "empty") ? "saved" : "—"}</b>
          <span>Memory note</span>
        </div>
        <div className="stat">
          <b>
            {index + 1}/{frames.length}
          </b>
          <span>Loop step</span>
        </div>
      </div>
      <div className="meter" aria-hidden="true">
        <i style={{ width: `${(frame.contextUsed / frame.contextCap) * 100}%` }} />
      </div>
      <div className="callout">
        <strong>{frame.title}</strong>
        <p>{frame.detail}</p>
      </div>
      <div className="row">
        <button type="button" className="btn" onClick={() => setIndex(0)}>
          Restart loop
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={next}
          disabled={index >= frames.length - 1}
        >
          Next action
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setIndex(0);
          }}
        >
          Start a new session
        </button>
      </div>
      <p className="diagram-caption">
        {savedMemory && flags.memory
          ? `Disk memory currently holds: ${savedMemory}. A new session can read it if memory stays on.`
          : "No memory note is on disk yet. Finish a run with memory on, then start a new session."}
      </p>
    </div>
  );
}

const topic: Topic = {
  slug: "agent-harnesses",
  title: "Agent harnesses",
  summary:
    "An agent is a model plus a harness: the loop, tools, memory, and checks that turn a model’s next choice into work.",
  category: "AI",
  tags: ["agents", "llm", "tools", "memory", "claude code"],
  order: 1,
  whatItIs: [
    "A language model reads context and picks the next action: answer, call a tool, or stop. The harness is the code around that choice. It sends context to the model, runs the tool the model asked for, feeds the result back, and decides when the task is finished.",
    "Products such as Claude Code, Codex, and similar coding agents are harnesses. The model supplies judgment. The harness supplies the loop, the sandbox, memory, guardrails, verification, and traces.",
  ],
  whyItMatters: {
    paragraphs: [
      "Most failures people blame on “the model” are harness failures: a tool result never returned, a context window that silently dropped the error, or a task marked done with no test run. If you can name the harness part, you can debug the agent.",
      "The same split shows up in job interviews and in production design. Teams swap models more often than they swap the loop that applies edits, holds risky actions, and records what happened.",
    ],
    uses: [
      "Coding agents that edit a repository inside an isolated workspace.",
      "Support or ops agents that may draft an email but must wait for approval before sending it.",
      "Long tasks that write progress notes so a later session can resume.",
      "Eval and observability setups that trace every model call and tool call.",
    ],
  },
  howItWorks: {
    intro:
      "A harness repeats a short cycle until a stop condition. The eight parts below are the ones a typical coding harness shares.",
    steps: [
      {
        title: "The loop",
        body: "Send context to the model, run the action it requests, append the result, and repeat until the task is done or a limit is hit.",
      },
      {
        title: "Tools and sandbox",
        body: "Give the model a terminal, files, a browser, or connected apps, and run each task in an isolated environment so a bad command stays contained.",
      },
      {
        title: "Context management",
        body: "Decide what the model sees on this turn. Load files only when needed, and summarize old history before the window fills.",
      },
      {
        title: "Memory",
        body: "Store notes, diffs, and skills on disk so a new session can read what the last one did.",
      },
      {
        title: "Guardrails",
        body: "Hold risky actions such as deletes or payments for approval, and keep real credentials outside the sandbox.",
      },
      {
        title: "Verification and traces",
        body: "Run tests or a separate check before accepting “done,” and trace calls so a repeated failed edit is visible.",
      },
    ],
  },
  source: {
    postUrl: "https://x.com/Saboo_Shubham_/status/2116013734359703554",
    authorUsername: "Saboo_Shubham_",
    createdAt: "2026-10-30T03:46:02.000Z",
    fullText:
      "wtf is an agent harness.\n\nAn agent is a model plus a harness.\n\nModel reads the context and picks the next action. The harness is all the code that turns that choice into work.\n\nClaude Code, Codex, Antigravity, OpenClaw and Hermes Agent are all harnesses.\n\n8 common parts every agent harness shares:\n\n1. The loop\n• Sends the context to the model and runs whatever tools it asks for\n• Feeds the results back in for the next step\n• Decides when the task is finished\n\n2. Tools and sandbox\n• Give the model a terminal, files, a browser and your connected apps\n• Run every task inside its own isolated computer\n• Keep the damage from a bad command inside the sandbox\n\n3. Subagents\n• Take side tasks off the main agent and run them in parallel\n• Start each one with a fresh context window\n• Send back only a short summary, so the main context stays clean\n\n4. Context management\n• Decides what the model sees on every turn\n• Loads skills and files only when the task needs them\n• Summarizes old history before the context window fills up\n\n5. Memory\n• Stores progress notes, git history and skills on disk\n• Lets a new session read what the last one did\n• Picks the work up where it stopped\n\n6. Guardrails\n• Hold risky actions like emails, payments and deletes for your approval\n• Keep real credentials outside the sandbox\n• Give a prompt injection no credentials to steal\n\n7. Verification\n• Stops the agent from handing you a summary that only sounds finished\n• Runs tests, browser checks or a separate grader first\n• Lets the agent call the task done only after those \nchecks pass\n\n8. Observability\n• Traces every model call and tool call\n• Spots the agent repeating the same failed edit\n• Pushes it to try a different approach\n\nfollow @Saboo_Shubham_ for more on Agent Harness.",
    linkedResources: [
      {
        label: "Image attached to the post",
        url: "https://x.com/Saboo_Shubham_/status/2116013734359703554/photo/1",
      },
    ],
  },
  Diagram,
  Demo,
};

export default topic;
