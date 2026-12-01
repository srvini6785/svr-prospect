export type NodeKind = 'trigger' | 'condition' | 'action' | 'approval';
export interface WorkflowNode { id: string; kind: NodeKind; config: Record<string, unknown>; }
export interface WorkflowEdge { from: string; to: string; }
export interface WorkflowDef { nodes: WorkflowNode[]; edges: WorkflowEdge[]; }

export function validateGraph(def: WorkflowDef): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const ids = new Set(def.nodes.map(n => n.id));
  for (const e of def.edges) {
    if (!ids.has(e.from) || !ids.has(e.to)) errors.push(`edge references unknown node ${e.from}->${e.to}`);
  }
  // cycle detection
  const adj = new Map<string, string[]>();
  for (const n of def.nodes) adj.set(n.id, []);
  for (const e of def.edges) adj.get(e.from)?.push(e.to);
  const color = new Map<string, number>();
  function dfs(u: string): boolean {
    color.set(u, 1);
    for (const v of adj.get(u) ?? []) {
      if (color.get(v) === 1) return true;
      if (color.get(v) === 0 && dfs(v)) return true;
    }
    color.set(u, 2);
    return false;
  }
  for (const n of def.nodes) { color.set(n.id, 0); }
  for (const n of def.nodes) { if (color.get(n.id) === 0 && dfs(n.id)) { errors.push('cycle detected'); break; } }
  return { ok: errors.length === 0, errors };
}
