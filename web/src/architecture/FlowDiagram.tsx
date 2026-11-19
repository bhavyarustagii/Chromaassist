import { NODE_H, NODE_W, ZONES, type Flow, type FlowStep } from './flows'
import { edgeGeometry, nodeCentre, type Point } from './geometry'

export interface PacketLook {
  colour: string
  label: string
  shape: NonNullable<FlowStep['packet']>
}

interface Props {
  flow: Flow
  stepIndex: number
  /** 0..1: how far the packet has travelled along the arrow into the current step. */
  travel: number
  packet: PacketLook
  onSelectNode(nodeId: string): void
}

const PACKET_SIZE = 18

function PacketShape({ look, at }: { look: PacketLook; at: Point }) {
  const common = { fill: look.colour, stroke: '#ffffff', strokeWidth: 2 }
  const s = PACKET_SIZE
  switch (look.shape) {
    case 'frame':
      return <rect x={at.x - 15} y={at.y - 8.5} width={30} height={17} rx={3} {...common} />
    case 'brightness':
      return <circle cx={at.x} cy={at.y} r={s / 2} {...common} />
    case 'record':
      return <rect x={at.x - 8} y={at.y - 8} width={16} height={16} rx={2} transform={`rotate(45 ${at.x} ${at.y})`} {...common} />
    default:
      return <rect x={at.x - s / 2} y={at.y - s / 2} width={s} height={s} rx={4} {...common} />
  }
}

/** The clickable diagram: boxes are nodes, arrows carry the packet that shows the data moving. */
export default function FlowDiagram({ flow, stepIndex, travel, packet, onSelectNode }: Props) {
  const step = flow.steps[stepIndex]
  const byId = new Map(flow.nodes.map((n) => [n.id, n]))
  const visited = new Set(flow.steps.slice(0, stepIndex + 1).map((s) => s.node))
  const usedEdges = new Set<string>()
  for (const s of flow.steps.slice(0, stepIndex + 1)) if (s.from) usedEdges.add(`${s.from}>${s.node}`)
  const activeEdge = step.from ? `${step.from}>${step.node}` : null

  const here = byId.get(step.node)
  const origin = step.from ? byId.get(step.from) : undefined
  let at: Point = { x: 0, y: 0 }
  if (here) {
    const dest = nodeCentre(here)
    if (origin) at = edgeGeometry(origin, here).at(travel)
    else at = { x: dest.x, y: here.y - 2 }
  }

  return (
    <svg viewBox={`0 0 ${flow.width} ${flow.height}`} className="block h-auto w-full min-w-[56rem]" role="group" aria-label={`${flow.label} diagram`}>
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#a9b8cb" />
        </marker>
        <marker id="arrow-on" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#ffffff" />
        </marker>
      </defs>

      {flow.edges.map((e) => {
        const a = byId.get(e.from)
        const b = byId.get(e.to)
        if (!a || !b) return null
        const key = `${e.from}>${e.to}`
        const g = edgeGeometry(a, b)
        const active = key === activeEdge
        const used = usedEdges.has(key)
        return (
          <g key={key} data-edge={key} data-state={active ? 'active' : used ? 'used' : 'idle'}>
            <path
              d={g.d}
              fill="none"
              stroke={active ? '#ffffff' : used ? '#a9b8cb' : '#4a5a70'}
              strokeWidth={active ? 3 : 2}
              strokeDasharray={e.dashed ? '6 5' : undefined}
              markerEnd={active ? 'url(#arrow-on)' : 'url(#arrow)'}
            />
            {e.label && (
              <text x={g.mid.x} y={g.mid.y - 6} textAnchor="middle" fontSize={11} fill="#a9b8cb" stroke="#0d1420" strokeWidth={4} paintOrder="stroke">
                {e.label}
              </text>
            )}
          </g>
        )
      })}

      {flow.nodes.map((n) => {
        const zone = ZONES[n.zone]
        const active = n.id === step.node
        const first = flow.steps.findIndex((s) => s.node === n.id)
        return (
          <g
            key={n.id}
            role="button"
            tabIndex={0}
            aria-label={`${n.label}. ${zone.label}. Show the step`}
            aria-current={active ? 'step' : undefined}
            data-node={n.id}
            data-active={active}
            className="cursor-pointer"
            onClick={() => onSelectNode(n.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onSelectNode(n.id)
              }
            }}
          >
            <rect
              x={n.x}
              y={n.y}
              width={NODE_W}
              height={NODE_H}
              rx={14}
              fill={active ? '#1e2a3d' : '#131c2b'}
              stroke={zone.colour}
              strokeWidth={active ? 4 : 2}
              strokeDasharray={n.zone === 'gpu' ? '2 0' : n.zone === 'server' ? '8 3' : n.zone === 'storage' ? '3 3' : undefined}
              opacity={visited.has(n.id) || first < 0 ? 1 : 0.72}
            />
            <text x={n.x + NODE_W / 2} y={n.y + 27} textAnchor="middle" fontSize={14} fontWeight={600} fill="#e9eef5">{n.label}</text>
            <text x={n.x + NODE_W / 2} y={n.y + 46} textAnchor="middle" fontSize={11} fill="#a9b8cb">{n.sub}</text>
          </g>
        )
      })}

      {here && (
        <g data-packet={packet.shape} pointerEvents="none">
          <PacketShape look={packet} at={at} />
          <text x={at.x} y={at.y - 16} textAnchor="middle" fontSize={11} fontWeight={600} fill="#ffffff" stroke="#0d1420" strokeWidth={4} paintOrder="stroke">
            {packet.label}
          </text>
        </g>
      )}
    </svg>
  )
}
