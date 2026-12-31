import { useMemo, useState } from "react";
import { FlowDiagram } from "../components/FlowDiagram";
import type { Topic } from "../lib/types";

const CORPUS = "to be or not to be that is the question ";
const VOCAB = Array.from(new Set(CORPUS.split(""))).sort();
const STOI = new Map(VOCAB.map((ch, i) => [ch, i]));
const D = 8;
const T = 12;

type Model = {
  tok: number[][];
  pos: number[][];
  wq: number[][];
  wk: number[][];
  wv: number[][];
  wo: number[][];
};

function randMat(rows: number, cols: number, seed: { n: number }): number[][] {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => {
      seed.n = (seed.n * 1664525 + 1013904223) >>> 0;
      return ((seed.n / 0xffffffff) * 2 - 1) * 0.2;
    }),
  );
}

function freshModel(): Model {
  const seed = { n: 7 };
  return {
    tok: randMat(VOCAB.length, D, seed),
    pos: randMat(T, D, seed),
    wq: randMat(D, D, seed),
    wk: randMat(D, D, seed),
    wv: randMat(D, D, seed),
    wo: randMat(D, VOCAB.length, seed),
  };
}

function matVec(mat: number[][], vec: number[]): number[] {
  return mat[0].map((_, j) => vec.reduce((sum, value, i) => sum + value * mat[i][j], 0));
}

function softmax(logits: number[]): number[] {
  const max = Math.max(...logits);
  const exps = logits.map((value) => Math.exp(value - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((value) => value / sum);
}

function encode(text: string): number[] {
  return text
    .split("")
    .map((ch) => STOI.get(ch))
    .filter((id): id is number => id !== undefined)
    .slice(-T);
}

function forward(model: Model, ids: number[]) {
  const x = ids.map((id, t) => model.tok[id].map((value, j) => value + model.pos[t][j]));
  const q = x.map((row) => matVec(model.wq, row));
  const k = x.map((row) => matVec(model.wk, row));
  const v = x.map((row) => matVec(model.wv, row));
  const scale = Math.sqrt(D);
  const scores = q.map((qi, i) =>
    k.map((kj, j) => (j > i ? -1e9 : qi.reduce((sum, value, d) => sum + value * kj[d], 0) / scale)),
  );
  const weights = scores.map((row) => softmax(row));
  const mixed = weights.map((row) =>
    Array.from({ length: D }, (_, d) => row.reduce((sum, weight, j) => sum + weight * v[j][d], 0)),
  );
  const logits = matVec(model.wo, mixed[mixed.length - 1]);
  return { scores, weights, logits };
}

function lossOnCorpus(model: Model): number {
  let total = 0;
  let count = 0;
  for (let i = 1; i < CORPUS.length; i += 1) {
    const ids = encode(CORPUS.slice(Math.max(0, i - T), i));
    const target = STOI.get(CORPUS[i])!;
    const probs = softmax(forward(model, ids).logits);
    total += -Math.log(Math.max(probs[target], 1e-8));
    count += 1;
  }
  return total / count;
}

function zeros(rows: number, cols: number): number[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
}

function emptyGrad(): Model {
  return {
    tok: zeros(VOCAB.length, D),
    pos: zeros(T, D),
    wq: zeros(D, D),
    wk: zeros(D, D),
    wv: zeros(D, D),
    wo: zeros(D, VOCAB.length),
  };
}

function addOuter(grad: number[][], input: number[], dOut: number[]): void {
  for (let i = 0; i < input.length; i += 1) {
    for (let j = 0; j < dOut.length; j += 1) grad[i][j] += input[i] * dOut[j];
  }
}

function matVecTranspose(mat: number[][], dOut: number[]): number[] {
  return mat.map((row) => row.reduce((sum, value, j) => sum + value * dOut[j], 0));
}

function addExampleGrad(model: Model, grad: Model, ids: number[], target: number): void {
  const x = ids.map((id, t) => model.tok[id].map((value, j) => value + model.pos[t][j]));
  const q = x.map((row) => matVec(model.wq, row));
  const k = x.map((row) => matVec(model.wk, row));
  const v = x.map((row) => matVec(model.wv, row));
  const scale = Math.sqrt(D);
  const last = ids.length - 1;
  const scores = k.map((kj, j) =>
    j > last ? -1e9 : q[last].reduce((sum, value, d) => sum + value * kj[d], 0) / scale,
  );
  const weights = softmax(scores);
  const mixed = Array.from({ length: D }, (_, d) =>
    weights.reduce((sum, weight, j) => sum + weight * v[j][d], 0),
  );
  const logits = matVec(model.wo, mixed);
  const probs = softmax(logits);
  const dLogits = probs.map((prob, id) => prob - (id === target ? 1 : 0));

  addOuter(grad.wo, mixed, dLogits);
  const dMixed = matVecTranspose(model.wo, dLogits);
  const dWeights = v.map((row) => row.reduce((sum, value, d) => sum + value * dMixed[d], 0));
  const weighted = dWeights.reduce((sum, value, j) => sum + weights[j] * value, 0);
  const dScores = weights.map((weight, j) => (j > last ? 0 : weight * (dWeights[j] - weighted)));

  const dQ = Array.from({ length: D }, () => 0);
  const dK = ids.map(() => Array.from({ length: D }, () => 0));
  const dV = ids.map(() => Array.from({ length: D }, () => 0));
  for (let j = 0; j <= last; j += 1) {
    for (let d = 0; d < D; d += 1) {
      dQ[d] += (dScores[j] * k[j][d]) / scale;
      dK[j][d] += (dScores[j] * q[last][d]) / scale;
      dV[j][d] += weights[j] * dMixed[d];
    }
  }

  const dX = ids.map(() => Array.from({ length: D }, () => 0));
  addOuter(grad.wq, x[last], dQ);
  const fromQ = matVecTranspose(model.wq, dQ);
  for (let d = 0; d < D; d += 1) dX[last][d] += fromQ[d];
  for (let j = 0; j <= last; j += 1) {
    addOuter(grad.wk, x[j], dK[j]);
    addOuter(grad.wv, x[j], dV[j]);
    const fromK = matVecTranspose(model.wk, dK[j]);
    const fromV = matVecTranspose(model.wv, dV[j]);
    for (let d = 0; d < D; d += 1) dX[j][d] += fromK[d] + fromV[d];
  }
  for (let t = 0; t < ids.length; t += 1) {
    for (let d = 0; d < D; d += 1) {
      grad.tok[ids[t]][d] += dX[t][d];
      grad.pos[t][d] += dX[t][d];
    }
  }
}

function applyGrad(model: Model, grad: Model, lr: number, count: number): void {
  const mats: (keyof Model)[] = ["tok", "pos", "wq", "wk", "wv", "wo"];
  for (const name of mats) {
    for (let i = 0; i < model[name].length; i += 1) {
      for (let j = 0; j < model[name][i].length; j += 1) {
        model[name][i][j] -= (lr * grad[name][i][j]) / count;
      }
    }
  }
}

function trainStep(model: Model, lr: number): void {
  const grad = emptyGrad();
  let count = 0;
  for (let i = 1; i < CORPUS.length; i += 1) {
    const ids = encode(CORPUS.slice(Math.max(0, i - T), i));
    addExampleGrad(model, grad, ids, STOI.get(CORPUS[i])!);
    count += 1;
  }
  applyGrad(model, grad, lr, count);
}

function sample(logits: number[], temperature: number, topK: number): number {
  const temp = Math.max(temperature, 0.05);
  const scaled = logits.map((value) => value / temp);
  const ranked = scaled
    .map((value, id) => ({ value, id }))
    .sort((a, b) => b.value - a.value)
    .slice(0, Math.max(1, topK));
  const probs = softmax(ranked.map((item) => item.value));
  let pick = Math.random();
  for (let i = 0; i < ranked.length; i += 1) {
    pick -= probs[i];
    if (pick <= 0) return ranked[i].id;
  }
  return ranked[ranked.length - 1].id;
}

function Diagram({ step }: { step: number }) {
  const active = [
    ["text", "tokens"],
    ["tokens", "attn"],
    ["attn", "logits"],
    ["logits", "sample"],
    ["sample", "loss"],
  ][Math.min(step, 4)];
  return (
    <FlowDiagram
      caption="Tiny GPT steps"
      activeIds={active}
      nodes={[
        { id: "text", label: "Text", x: 70, y: 48 },
        { id: "tokens", label: "Tokens", x: 210, y: 48 },
        { id: "attn", label: "Attention", x: 350, y: 48 },
        { id: "logits", label: "Logits", x: 140, y: 155 },
        { id: "sample", label: "Sample", x: 280, y: 155 },
        { id: "loss", label: "Train", x: 210, y: 228 },
      ]}
      edges={[
        { from: "text", to: "tokens" },
        { from: "tokens", to: "attn" },
        { from: "attn", to: "logits" },
        { from: "logits", to: "sample" },
        { from: "sample", to: "loss" },
      ]}
    />
  );
}

function Demo() {
  const [model, setModel] = useState<Model>(() => freshModel());
  const [prompt, setPrompt] = useState("to be");
  const [temperature, setTemperature] = useState(1);
  const [topK, setTopK] = useState(5);
  const [steps, setSteps] = useState(40);
  const [losses, setLosses] = useState<number[]>(() => [lossOnCorpus(freshModel())]);
  const [sampleChar, setSampleChar] = useState<string>("");
  const [busy, setBusy] = useState(false);

  const ids = useMemo(() => encode(prompt), [prompt]);
  const pass = useMemo(() => (ids.length ? forward(model, ids) : null), [model, ids]);
  const unknown = prompt.split("").filter((ch) => !STOI.has(ch));

  function train() {
    setBusy(true);
    const next = structuredClone(model);
    const curve = [...losses];
    window.setTimeout(() => {
      for (let i = 0; i < steps; i += 1) {
        trainStep(next, 1.5);
        curve.push(lossOnCorpus(next));
      }
      setModel(next);
      setLosses(curve);
      setBusy(false);
    }, 20);
  }

  const maxLoss = Math.max(...losses, 0.1);

  return (
    <div className="demo">
      <p>
        A character-level model small enough to train in this page. The vocabulary is only the
        characters in the toy sentence “{CORPUS.trim()}”. Loss is the average surprise on the
        next character. This is a teaching model, not a reproduction of the source post.
      </p>
      <label className="field">
        <span>Prompt</span>
        <input value={prompt} onChange={(event) => setPrompt(event.target.value)} />
      </label>
      {unknown.length > 0 ? (
        <p className="callout warn">
          Characters outside the toy vocabulary are skipped: {unknown.join(" ")}
        </p>
      ) : null}
      <p className="diagram-caption">
        Tokens:{" "}
        {ids.length === 0
          ? "none"
          : ids.map((id) => `${JSON.stringify(VOCAB[id])}→${id}`).join("  ")}
      </p>
      {pass ? (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Query \\ Key</th>
                {ids.map((id, col) => (
                  <th key={`k-${col}`}>{VOCAB[id]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pass.weights.map((row, i) => (
                <tr key={`q-${i}`}>
                  <th>{VOCAB[ids[i]]}</th>
                  {row.map((weight, j) => (
                    <td
                      key={`c-${j}`}
                      style={{
                        background: `color-mix(in srgb, var(--accent) ${Math.round(weight * 100)}%, transparent)`,
                      }}
                    >
                      {j > i ? "·" : weight.toFixed(2)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="note">Type a prompt that uses the toy vocabulary to see attention.</p>
      )}
      <div className="demo-controls">
        <label className="field">
          <span>Temperature: {temperature.toFixed(2)}</span>
          <input
            type="range"
            min={0.2}
            max={2}
            step={0.1}
            value={temperature}
            onChange={(event) => setTemperature(Number(event.target.value))}
          />
        </label>
        <label className="field">
          <span>Top-k: {topK}</span>
          <input
            type="range"
            min={1}
            max={VOCAB.length}
            value={topK}
            onChange={(event) => setTopK(Number(event.target.value))}
          />
        </label>
        <label className="field">
          <span>Train steps: {steps}</span>
          <input
            type="range"
            min={1}
            max={80}
            value={steps}
            onChange={(event) => setSteps(Number(event.target.value))}
          />
        </label>
      </div>
      <div className="row">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!pass || busy}
          onClick={() => {
            if (!pass) return;
            const id = sample(pass.logits, temperature, topK);
            setSampleChar(VOCAB[id]);
          }}
        >
          Sample next character
        </button>
        <button type="button" className="btn" onClick={train} disabled={busy}>
          {busy ? "Training…" : "Train"}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            const next = freshModel();
            setModel(next);
            setLosses([lossOnCorpus(next)]);
            setSampleChar("");
          }}
        >
          Reset weights
        </button>
      </div>
      <div className="demo-stats" aria-live="polite">
        <div className="stat">
          <b>{sampleChar ? JSON.stringify(sampleChar) : "—"}</b>
          <span>Last sample</span>
        </div>
        <div className="stat">
          <b>{losses[losses.length - 1].toFixed(3)}</b>
          <span>Latest loss</span>
        </div>
        <div className="stat">
          <b>{losses.length - 1}</b>
          <span>Training steps</span>
        </div>
      </div>
      <svg className="loss-curve" viewBox="0 0 320 120" role="img" aria-label="Loss curve">
        <polyline
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          points={losses
            .map((loss, index) => {
              const x = losses.length === 1 ? 8 : 8 + (index / (losses.length - 1)) * 304;
              const y = 108 - (loss / maxLoss) * 96;
              return `${x},${y}`;
            })
            .join(" ")}
        />
      </svg>
      <p className="diagram-caption">
        Loss curve from step 0 to step {losses.length - 1}. Lower is better.
      </p>
    </div>
  );
}

const topic: Topic = {
  slug: "tiny-gpt",
  title: "Tiny GPT from scratch",
  summary:
    "A tiny GPT turns text into tokens, mixes earlier tokens with self-attention, and samples the next token. Training lowers the loss on example text.",
  category: "Machine Learning",
  tags: ["gpt", "attention", "transformer", "sampling", "loss"],
  order: 11,
  whatItIs: [
    "A GPT is a language model that predicts the next token from the tokens before it. A tiny GPT uses the same pieces as a large one, at a size you can inspect: a tokenizer, token and position embeddings, self-attention, and a final layer that scores every token in the vocabulary.",
    "The source post invites you to build a tiny GPT in under 10 minutes. This page does not reproduce that video. It explains the same kind of model and lets you step through a character-level version in the browser.",
  ],
  whyItMatters: {
    paragraphs: [
      "Once you can point to tokenization, attention, and sampling, a large model is less of a black box. Temperature and top-k change how adventurous the next token is, without changing the weights.",
      "Training is the loop that compares the model's next-token guess with the actual next character and nudges the weights so the loss falls.",
    ],
    uses: [
      "Learning how a transformer predicts text before using a hosted model.",
      "Seeing why a prompt is a sequence of token ids, not raw words.",
      "Trying temperature and top-k on a model whose scores you can read.",
      "Watching loss fall while a small model fits a short training text.",
    ],
  },
  howItWorks: {
    intro: "One prediction walks from characters to a sampled next character. Training repeats that prediction and updates the weights.",
    steps: [
      {
        title: "Tokenize",
        body: "Split the text into tokens and look up an integer id for each one. This demo uses one character per token.",
      },
      {
        title: "Embed tokens and positions",
        body: "Each id becomes a vector. A position vector is added so the model can tell the first token from the last.",
      },
      {
        title: "Run self-attention",
        body: "Each position makes a query, a key, and a value. The query is compared with earlier keys, and those scores become weights that mix the values. A position cannot look ahead.",
      },
      {
        title: "Score and sample",
        body: "The last position produces a score for every vocabulary token. Temperature sharpens or flattens those scores. Top-k keeps only the k highest scores before sampling.",
      },
      {
        title: "Train on the next character",
        body: "Loss measures how surprised the model was by the real next character. Each training step changes the weights so that loss tends to fall.",
      },
    ],
  },
  source: {
    postUrl: "https://x.com/simranrambles/status/2137190360321560855",
    authorUsername: "simranrambles",
    createdAt: "2026-12-27T14:14:23.634Z",
    fullText:
      "build a tiny GPT with me in under 10 minutes ft. @Fanoutdotsh https://t.co/vNpn6jQ3Vk",
    linkedResources: [
      {
        label: "Video attached to the post",
        url: "https://x.com/simranrambles/status/2137190360321560855/video/1",
      },
    ],
  },
  Diagram,
  Demo,
};

export default topic;
