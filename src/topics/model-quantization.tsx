import { useMemo, useState } from "react";
import { FlowDiagram } from "../components/FlowDiagram";
import type { Topic } from "../lib/types";

const WEIGHTS = [0.82, -0.41, 0.13, -1.05, 0.56, 0.02, -0.27, 0.91];

const PRECISIONS = [
  { id: "fp32", label: "FP32", bits: 32 },
  { id: "fp16", label: "FP16", bits: 16 },
  { id: "int8", label: "INT8", bits: 8 },
  { id: "int4", label: "INT4", bits: 4 },
  { id: "int2", label: "2-bit", bits: 2 },
] as const;

type PrecisionId = (typeof PRECISIONS)[number]["id"];

const DEVICES = [
  { name: "Phone, 8 GB RAM", gb: 8 },
  { name: "Laptop, 16 GB RAM", gb: 16 },
  { name: "Desktop, 24 GB RAM", gb: 24 },
  { name: "Workstation, 48 GB RAM", gb: 48 },
];

function roundFp16(value: number): number {
  const buffer = new ArrayBuffer(4);
  const view = new DataView(buffer);
  view.setFloat32(0, value);
  const bits = view.getUint32(0);
  const sign = (bits >>> 16) & 0x8000;
  let exponent = (bits >>> 23) & 0xff;
  let mantissa = bits & 0x7fffff;
  if (exponent === 255) {
    view.setUint16(0, sign | 0x7c00);
  } else {
    exponent = exponent - 127 + 15;
    if (exponent >= 31) {
      view.setUint16(0, sign | 0x7c00);
    } else if (exponent <= 0) {
      view.setUint16(0, sign);
    } else {
      mantissa = mantissa >>> 13;
      view.setUint16(0, sign | (exponent << 10) | mantissa);
    }
  }
  const half = view.getUint16(0);
  const halfSign = half & 0x8000 ? -1 : 1;
  const halfExp = (half >>> 10) & 0x1f;
  const halfMant = half & 0x3ff;
  if (halfExp === 0) return halfSign * Math.pow(2, -14) * (halfMant / 1024);
  if (halfExp === 31) return halfSign * Infinity;
  return halfSign * Math.pow(2, halfExp - 15) * (1 + halfMant / 1024);
}

function quantize(bits: number) {
  if (bits === 32) {
    return WEIGHTS.map((value) => ({ value, stored: value.toFixed(4), restored: value, error: 0 }));
  }
  if (bits === 16) {
    return WEIGHTS.map((value) => {
      const restored = roundFp16(value);
      return { value, stored: "fp16", restored, error: Math.abs(restored - value) };
    });
  }
  const qmax = 2 ** (bits - 1) - 1;
  const maxAbs = Math.max(...WEIGHTS.map((value) => Math.abs(value)));
  const scale = maxAbs / qmax;
  return WEIGHTS.map((value) => {
    const q = Math.max(-qmax - (bits === 2 ? 0 : 1), Math.min(qmax, Math.round(value / scale)));
    const restored = q * scale;
    return { value, stored: String(q), restored, error: Math.abs(restored - value) };
  });
}

function Diagram({ step }: { step: number }) {
  const active = [
    ["weights", "scale"],
    ["scale", "ints"],
    ["ints", "memory"],
    ["memory", "device"],
    ["ints", "error"],
  ][Math.min(step, 4)];
  return (
    <FlowDiagram
      caption="Quantization path"
      activeIds={active}
      nodes={[
        { id: "weights", label: "FP weights", x: 80, y: 50 },
        { id: "scale", label: "Scale", x: 210, y: 50 },
        { id: "ints", label: "Small ints", x: 340, y: 50 },
        { id: "memory", label: "Memory", x: 140, y: 160 },
        { id: "device", label: "Device fit", x: 280, y: 160 },
        { id: "error", label: "Error", x: 210, y: 230 },
      ]}
      edges={[
        { from: "weights", to: "scale" },
        { from: "scale", to: "ints" },
        { from: "ints", to: "memory" },
        { from: "memory", to: "device" },
        { from: "ints", to: "error" },
      ]}
    />
  );
}

function Demo() {
  const [precision, setPrecision] = useState<PrecisionId>("int8");
  const [paramsB, setParamsB] = useState(35);
  const spec = PRECISIONS.find((item) => item.id === precision)!;
  const rows = useMemo(() => quantize(spec.bits), [spec.bits]);
  const weightGb = (paramsB * 1e9 * spec.bits) / 8 / 1e9;
  const maxError = Math.max(...rows.map((row) => row.error));
  const meanError = rows.reduce((sum, row) => sum + row.error, 0) / rows.length;

  return (
    <div className="demo">
      <p>
        Eight sample weights, stored at the precision you pick. Integer modes use symmetric
        abs-max quantization. Memory is weights only: parameters × bits / 8. Runtime, KV cache,
        and file metadata need extra memory, so a device fit here means the weights alone fit.
      </p>
      <div className="demo-controls">
        <label className="field">
          <span>Precision</span>
          <select
            value={precision}
            onChange={(event) => setPrecision(event.target.value as PrecisionId)}
          >
            {PRECISIONS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Model size: {paramsB}B parameters</span>
          <input
            type="range"
            min={1}
            max={70}
            value={paramsB}
            onChange={(event) => setParamsB(Number(event.target.value))}
          />
        </label>
      </div>
      <div className="demo-stats" aria-live="polite">
        <div className="stat">
          <b>{weightGb.toFixed(2)} GB</b>
          <span>Weight memory</span>
        </div>
        <div className="stat">
          <b>{maxError.toFixed(4)}</b>
          <span>Largest restore error</span>
        </div>
        <div className="stat">
          <b>{meanError.toFixed(4)}</b>
          <span>Mean restore error</span>
        </div>
      </div>
      <div className="weights">
        {rows.map((row, index) => (
          <div className="weight" key={index}>
            <span>{row.value.toFixed(2)}</span>
            <div className="bar-track" aria-hidden="true">
              <div
                className="bar-fill"
                style={{ width: `${Math.min(100, Math.abs(row.restored) * 70)}%` }}
              />
            </div>
            <span>q {row.stored}</span>
            <span>{row.restored.toFixed(3)}</span>
          </div>
        ))}
      </div>
      <ul className="uses">
        {DEVICES.map((device) => (
          <li key={device.name}>
            {device.name}: {weightGb <= device.gb ? "weights fit" : "weights do not fit"} (
            {weightGb.toFixed(1)} GB weights)
          </li>
        ))}
      </ul>
      <p className="note">
        The source post says a 2-bit GGUF of a 35B-class model kept 80% of original accuracy,
        and that a 24 GB quant ran in 8 GB of RAM by offloading experts and a 12 GB table to
        flash. Those are the post’s claims. Offload is a separate trick from lowering the bit
        width. This demo does not measure model accuracy.
      </p>
    </div>
  );
}

const topic: Topic = {
  slug: "model-quantization",
  title: "Model quantization",
  summary:
    "Quantization stores each weight in fewer bits, which cuts memory and can let a large model run on a smaller device, at the cost of numeric error.",
  category: "Machine Learning",
  tags: ["quantization", "gguf", "inference", "memory", "local models"],
  order: 8,
  whatItIs: [
    "A trained model is mostly numbers: weights. In FP32 each weight takes 32 bits. Quantization stores those weights in fewer bits, such as FP16, INT8, INT4, or 2-bit, plus a scale that maps the small integers back to approximate real values.",
    "Formats such as GGUF package quantized weights for local runtimes. Lower bit width shrinks the file and the RAM needed to hold the weights. The restored weights are close to the originals, not identical, so output quality can drop. Mixture-of-experts models can also keep inactive experts on flash and load them when needed; that offload is separate from the bit width.",
  ],
  whyItMatters: {
    paragraphs: [
      "Memory is often the limit for local inference. A 35-billion-parameter model in FP16 needs about 70 GB for weights alone. The same model at 4 bits needs about 17.5 GB, and at 2 bits about 8.75 GB, before runtime overhead.",
      "The right precision is a tradeoff among memory, speed, and quality. A phone may need 4-bit or 2-bit weights, or offload, while a workstation can keep FP16. Measure the task you care about; a single accuracy percentage from one post does not transfer to every model.",
    ],
    uses: [
      "Running an open model on a laptop or phone.",
      "Cutting GPU memory so a larger model or a longer context fits.",
      "Shipping a GGUF or similar quantized checkpoint for local apps.",
      "Comparing quality after quantization before replacing a full-precision model.",
    ],
  },
  howItWorks: {
    intro: "Integer quantization is a scale, a round, and a multiply back.",
    steps: [
      {
        title: "Start from trained weights",
        body: "Each weight is a floating-point number. The set of weights is what dominates model memory.",
      },
      {
        title: "Choose a scale",
        body: "For a simple symmetric scheme, the scale is the largest absolute weight divided by the largest integer the bit width can store.",
      },
      {
        title: "Round to small integers",
        body: "Divide each weight by the scale and round. INT8 can use values near −127…127. Two bits can use only a handful of levels, so many distinct weights collapse together.",
      },
      {
        title: "Store fewer bits",
        body: "Memory for the weights is about parameters × bits / 8. Scales and metadata add a little more. The runtime dequantizes when it multiplies.",
      },
      {
        title: "Check fit and quality",
        body: "See whether the weights fit the device, then measure task quality. If they do not fit, a smaller model, a lower bit width, or offloading unused experts are the usual options.",
      },
    ],
  },
  source: {
    postUrl: "https://x.com/atomic_chat_hq/status/2129647464882098436",
    authorUsername: "atomic_chat_hq",
    createdAt: "2026-12-06T18:41:37.000Z",
    fullText:
      "Qwen 4 35B-A3B running locally on iPhone 16 Pro 🔥\n\nWe quantized model to 2-bit GGUF with 80% of original accuracy. Our 24 GB quant fits in 8 GB RAM by offloading experts and its 12 GB Engram table to flash memory!\n\nDownload app: https://t.co/RbcCOIht9R https://t.co/oRaeILwlvL",
    linkedResources: [
      { label: "Atomic Chat", url: "https://atomic.chat" },
      {
        label: "Video attached to the post",
        url: "https://x.com/atomic_chat_hq/status/2129647464882098436/video/1",
      },
    ],
  },
  Diagram,
  Demo,
};

export default topic;
