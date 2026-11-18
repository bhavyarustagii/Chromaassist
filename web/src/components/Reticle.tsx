import { useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { clampToVideo, moveByKey, type Point, type Size } from '../render/reticle'

interface Props {
  containerRef: RefObject<HTMLElement | null>
  position: Point
  onChange: (p: Point) => void
  /** Current video size, or null before the first frame. */
  getVideoSize: () => Size | null
}

export default function Reticle({ containerRef, position, onChange, getVideoSize }: Props) {
  const dragging = useRef(false)

  const place = (p: Point) => {
    const container = containerRef.current
    const video = getVideoSize()
    if (!container || !video) return onChange({ x: Math.min(1, Math.max(0, p.x)), y: Math.min(1, Math.max(0, p.y)) })
    const rect = container.getBoundingClientRect()
    onChange(clampToVideo(p, video, { w: rect.width, h: rect.height }))
  }

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    dragging.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const container = containerRef.current
    if (!dragging.current || !container) return
    const rect = container.getBoundingClientRect()
    place({ x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height })
  }
  const onPointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    dragging.current = false
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const next = moveByKey(position, e.key, e.shiftKey)
    if (!next) return
    e.preventDefault()
    place(next)
  }

  return (
    <button
      type="button"
      aria-label="Colour reticle. Drag it, or use the arrow keys, to choose which colour to name."
      className="absolute grid size-11 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none place-items-center rounded-full"
      style={{ left: `${position.x * 100}%`, top: `${position.y * 100}%` }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
    >
      {/* White ring with a black outline stays visible on any background; the dot marks the exact point. */}
      <span className="size-8 rounded-full border-[3px] border-white shadow-[0_0_0_2px_#000,inset_0_0_0_2px_#000]" />
      <span className="absolute size-1.5 rounded-full bg-white shadow-[0_0_0_1px_#000]" />
    </button>
  )
}
