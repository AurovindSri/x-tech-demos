import { useMemo, useState } from "react";
import { FlowDiagram } from "../components/FlowDiagram";
import type { Topic } from "../lib/types";

type NodeState = {
  id: string;
  cpu: number;
  memory: number;
  taint: string | null;
  pods: { name: string; cpu: number; memory: number; usage: number }[];
};

const START_NODES: NodeState[] = [
  {
    id: "node-a",
    cpu: 4,
    memory: 8,
    taint: null,
    pods: [
      { name: "api", cpu: 2, memory: 2, usage: 0.3 },
      { name: "worker", cpu: 1.5, memory: 2, usage: 0.2 },
    ],
  },
  {
    id: "node-b",
    cpu: 4,
    memory: 8,
    taint: null,
    pods: [{ name: "cache", cpu: 1, memory: 3, usage: 0.4 }],
  },
  {
    id: "gpu-1",
    cpu: 8,
    memory: 16,
    taint: "dedicated=gpu:NoSchedule",
    pods: [],
  },
];

function requested(node: NodeState) {
  return node.pods.reduce(
    (sum, pod) => ({ cpu: sum.cpu + pod.cpu, memory: sum.memory + pod.memory }),
    { cpu: 0, memory: 0 },
  );
}

function used(node: NodeState) {
  return node.pods.reduce((sum, pod) => sum + pod.usage, 0);
}

function Diagram({ step }: { step: number }) {
  const active = [
    ["pod", "filter"],
    ["filter", "score"],
    ["score", "bind"],
    ["bind", "kubelet"],
    ["filter", "pending"],
  ][Math.min(step, 4)];
  return (
    <FlowDiagram
      caption="Kubernetes scheduling"
      activeIds={active}
      nodes={[
        { id: "pod", label: "Pending pod", x: 80, y: 46 },
        { id: "filter", label: "Filter", x: 210, y: 46 },
        { id: "score", label: "Score", x: 340, y: 46 },
        { id: "bind", label: "Bind", x: 140, y: 150 },
        { id: "kubelet", label: "Kubelet", x: 280, y: 150 },
        { id: "pending", label: "Stay pending", x: 210, y: 226 },
      ]}
      edges={[
        { from: "pod", to: "filter" },
        { from: "filter", to: "score" },
        { from: "score", to: "bind" },
        { from: "bind", to: "kubelet" },
        { from: "filter", to: "pending" },
      ]}
    />
  );
}

function Demo() {
  const [nodes, setNodes] = useState<NodeState[]>(START_NODES);
  const [cpuReq, setCpuReq] = useState(1);
  const [memReq, setMemReq] = useState(1);
  const [usage, setUsage] = useState(0.1);
  const [tolerate, setTolerate] = useState(false);
  const [report, setReport] = useState<string[]>([
    "Cluster starts with api and worker on node-a, cache on node-b, and gpu-1 tainted.",
  ]);

  const snapshot = useMemo(() => nodes, [nodes]);

  function schedule() {
    const reasons: string[] = [];
    const feasible: { id: string; freeCpu: number }[] = [];

    for (const node of nodes) {
      const req = requested(node);
      const freeCpu = node.cpu - req.cpu;
      const freeMem = node.memory - req.memory;
      if (node.taint && !tolerate) {
        reasons.push(`${node.id}: untolerated taint ${node.taint}`);
        continue;
      }
      if (freeCpu < cpuReq || freeMem < memReq) {
        reasons.push(
          `${node.id}: insufficient resources (free ${freeCpu.toFixed(1)} CPU, ${freeMem.toFixed(1)} GiB; pod requests ${cpuReq} CPU, ${memReq} GiB). Actual usage is ignored.`,
        );
        continue;
      }
      feasible.push({ id: node.id, freeCpu });
    }

    if (feasible.length === 0) {
      setReport([
        `Pending. 0/${nodes.length} nodes are available.`,
        ...reasons,
      ]);
      return;
    }

    feasible.sort((a, b) => b.freeCpu - a.freeCpu);
    const chosen = feasible[0].id;
    setNodes((current) =>
      current.map((node) =>
        node.id === chosen
          ? {
              ...node,
              pods: [
                ...node.pods,
                { name: `web-${node.pods.length + 1}`, cpu: cpuReq, memory: memReq, usage },
              ],
            }
          : node,
      ),
    );
    setReport([
      `Bound to ${chosen}. Filter kept ${feasible.length} node(s); score preferred the node with the most unrequested CPU.`,
      tolerate
        ? "The toleration allowed gpu-1, but it did not force the pod there."
        : "gpu-1 was skipped because the pod has no matching toleration.",
      ...reasons,
    ]);
  }

  return (
    <div className="demo">
      <p>
        Place a pod the way the scheduler does: requests reserve capacity, actual usage does
        not, and a toleration only permits a tainted node. Numbers are a teaching cluster, not
        a live Kubernetes API.
      </p>
      <div className="nodes">
        {snapshot.map((node) => {
          const req = requested(node);
          return (
            <article className="node" key={node.id}>
              <h3>{node.id}</h3>
              <p className="diagram-caption">
                {node.taint ? `Taint: ${node.taint}` : "No taint"} · {node.cpu} CPU · {node.memory}{" "}
                GiB
              </p>
              <div className="meter" title="Requested CPU">
                <i style={{ width: `${Math.min(100, (req.cpu / node.cpu) * 100)}%` }} />
              </div>
              <p className="diagram-caption">
                Requested {req.cpu.toFixed(1)} / {node.cpu} CPU · actual use {used(node).toFixed(1)}{" "}
                CPU
              </p>
              <ul>
                {node.pods.map((pod) => (
                  <li key={pod.name}>
                    {pod.name}: requests {pod.cpu} CPU, uses {pod.usage}
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
      <div className="demo-controls">
        <label className="field">
          <span>CPU request: {cpuReq}</span>
          <input
            type="range"
            min={0.5}
            max={4}
            step={0.5}
            value={cpuReq}
            onChange={(event) => setCpuReq(Number(event.target.value))}
          />
        </label>
        <label className="field">
          <span>Memory request: {memReq} GiB</span>
          <input
            type="range"
            min={0.5}
            max={6}
            step={0.5}
            value={memReq}
            onChange={(event) => setMemReq(Number(event.target.value))}
          />
        </label>
        <label className="field">
          <span>Actual CPU use if placed: {usage}</span>
          <input
            type="range"
            min={0}
            max={2}
            step={0.1}
            value={usage}
            onChange={(event) => setUsage(Number(event.target.value))}
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={tolerate}
            onChange={(event) => setTolerate(event.target.checked)}
          />
          Tolerate dedicated=gpu
        </label>
      </div>
      <div className="row">
        <button type="button" className="btn btn-primary" onClick={schedule}>
          Schedule pod
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setNodes(START_NODES);
            setReport(["Cluster reset."]);
          }}
        >
          Reset cluster
        </button>
      </div>
      <ol className="log" aria-live="polite">
        {report.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ol>
    </div>
  );
}

const topic: Topic = {
  slug: "kubernetes-scheduling",
  title: "Kubernetes pod scheduling",
  summary:
    "The scheduler seats pods by resource requests, taints, and other rules. Actual CPU use does not free a reservation.",
  category: "Dev Tools",
  tags: ["kubernetes", "scheduler", "taints", "requests", "pending"],
  order: 4,
  whatItIs: [
    "When you create a pod, it starts Pending with no node. The Kubernetes scheduler picks a node. It filters out nodes that cannot run the pod, scores the nodes that remain, and binds the pod to the winner. The kubelet on that node then starts the containers.",
    "A useful picture is a restaurant host. Pods are parties, nodes are tables, and Pending is the waiting list. The host holds the table size the party reserved, even if the people who sat down are only drinking.",
  ],
  whyItMatters: {
    paragraphs: [
      "A cluster dashboard can show low CPU use while new pods stay Pending with Insufficient cpu. The scheduler adds up requests of pods already on the node and compares that sum with allocatable capacity. Idle usage does not give the reservation back.",
      "Taints and tolerations cause a second common surprise. A taint keeps pods off a node. A matching toleration lets a pod sit there. It does not send the pod there. Affinity or a node selector is what steers the pod.",
    ],
    uses: [
      "Reading kubectl describe pod events when a workload will not start.",
      "Setting CPU and memory requests close to real use so nodes are not reserved empty.",
      "Keeping ordinary pods off GPU or control-plane nodes with taints.",
      "Explaining why adding nodes does not move pods that are already bound.",
    ],
  },
  howItWorks: {
    intro: "Scheduling is filter, then score, then bind. Limits and live usage are not part of seating.",
    steps: [
      {
        title: "Read requests, not usage",
        body: "A pod that requests 1 CPU holds 1 CPU on the node even if it uses 50 millicores. Limits throttle or kill; they do not reserve.",
      },
      {
        title: "Filter nodes",
        body: "Drop nodes with too little unrequested CPU or memory, an untolerated taint, a failed affinity rule, or a volume the node cannot reach.",
      },
      {
        title: "Score what remains",
        body: "Rank feasible nodes, for example to spread replicas or balance requested resources. If filtering left zero nodes, nothing is scored.",
      },
      {
        title: "Bind and start",
        body: "The scheduler writes the node name. The kubelet starts the containers. The scheduler does not later move the pod to a better node.",
      },
      {
        title: "Pending records the reasons",
        body: "If no node fits, the pod stays Pending and the event counts why each node was rejected.",
      },
    ],
  },
  source: {
    postUrl: "https://x.com/RDarrylR/status/2121838191917273335",
    authorUsername: "RDarrylR",
    createdAt: "2026-11-15T05:30:21.000Z",
    fullText:
      "The Kubernetes pod scheduling behaviour is confusing to many people. There are lots of options available to solve different use cases. One key part is that scheduling is based on the resource requests of pods already on a node, not their actual CPU/memory usage. There are other variables involved too though. This article uses some analogies to help explain.\n\nNoah Grinstein looks at the scheduler as a restaurant host stand where pods are groups of people and nodes are the tables. Seating goes by requests rather than usage, so a pod asking for 1 CPU holds that seat while idling at much less. A toleration is described as allowing a tainted table but never pulling a pod there. Check it out if you’re still learning about scheduling with k8s.\n\nhttps://t.co/mt1tGihHE9\n\n#Kubernetes #KubernetesScheduler #PlatformEngineering #SRE",
    linkedResources: [
      {
        label: "Why Your Pod Is Stuck in Pending, Explained With a Restaurant Host Stand",
        url: "https://lckhd.eu/xxT0Yy",
      },
      {
        label: "Image attached to the post",
        url: "https://x.com/RDarrylR/status/2121838191917273335/photo/1",
      },
    ],
  },
  Diagram,
  Demo,
};

export default topic;
