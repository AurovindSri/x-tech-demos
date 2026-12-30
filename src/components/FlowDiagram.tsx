type Node = {
  id: string;
  label: string;
  x: number;
  y: number;
};

type Edge = {
  from: string;
  to: string;
};

export function FlowDiagram({
  nodes,
  edges,
  activeIds,
  caption,
}: {
  nodes: Node[];
  edges: Edge[];
  activeIds: string[];
  caption: string;
}) {
  const byId = new Map(nodes.map((node) => [node.id, node]));

  return (
    <svg viewBox="0 0 420 260" role="img" aria-label={caption}>
      {edges.map((edge) => {
        const from = byId.get(edge.from);
        const to = byId.get(edge.to);
        if (!from || !to) return null;
        const active = activeIds.includes(edge.from) && activeIds.includes(edge.to);
        return (
          <line
            key={`${edge.from}-${edge.to}`}
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            stroke={active ? "var(--accent)" : "var(--line)"}
            strokeWidth={active ? 3 : 2}
          />
        );
      })}
      {nodes.map((node) => {
        const active = activeIds.includes(node.id);
        return (
          <g key={node.id}>
            <rect
              x={node.x - 52}
              y={node.y - 18}
              width="104"
              height="36"
              rx="10"
              fill={active ? "var(--accent)" : "var(--bg-elev)"}
              stroke={active ? "var(--accent)" : "var(--line)"}
            />
            <text
              x={node.x}
              y={node.y + 4}
              textAnchor="middle"
              fontSize="11"
              fontFamily="Source Sans 3, sans-serif"
              fill={active ? "var(--accent-ink)" : "var(--ink)"}
            >
              {node.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
