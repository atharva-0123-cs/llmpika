import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuiState } from '@assistant-ui/react'
import { AnimatePresence, motion } from 'motion/react'
import { getPet } from '@/lib/pets'
import { usePetStore } from '@/lib/pet-store'
import type { LocalSearchMetadata } from '@/lib/context-sources'
import type { WebSearchMetadata } from '@/lib/web-search'
import { cn } from '@/lib/utils'

const PET_BOX = 104
const PET_SPRITE_MAX = 88
const EDGE = 16
const TOP_PADDING = 72
const BOTTOM_PADDING = 112

type Position = { x: number; y: number }
type Direction = 'left' | 'right' | 'up' | 'down' | null

function clampPosition(x: number, y: number): Position {
  const maxX = Math.max(EDGE, window.innerWidth - PET_BOX - EDGE)
  const maxY = Math.max(
    TOP_PADDING,
    window.innerHeight - PET_BOX - BOTTOM_PADDING,
  )
  return {
    x: Math.min(Math.max(x, EDGE), maxX),
    y: Math.min(Math.max(y, TOP_PADDING), maxY),
  }
}

function defaultPosition(): Position {
  return clampPosition(
    window.innerWidth - PET_BOX - EDGE,
    window.innerHeight - PET_BOX - BOTTOM_PADDING,
  )
}

export function PetLayer() {
  const petId = usePetStore((state) => state.petId)
  const visible = usePetStore((state) => state.visible)
  const pet = getPet(petId)

  const isRunning = useAuiState((state) => state.thread.isRunning)
  const searchQuery = useAuiState((state) => {
    for (let index = state.thread.messages.length - 1; index >= 0; index -= 1) {
      const custom = state.thread.messages[index]?.metadata.custom
      const web = custom?.webSearch as WebSearchMetadata | undefined
      if (web?.status === 'searching') return web.query
      const local = custom?.localSearch as LocalSearchMetadata | undefined
      if (local?.status === 'searching') return local.query
    }
    return null
  })
  const failed = useAuiState((state) => {
    const last = state.thread.messages.at(-1)
    return (
      last?.role === 'assistant' &&
      last.status.type === 'incomplete' &&
      last.status.reason === 'error'
    )
  })

  const [position, setPosition] = useState<Position>(defaultPosition)
  const [dragging, setDragging] = useState(false)
  const [direction, setDirection] = useState<Direction>(null)
  const [reaction, setReaction] = useState<string | null>(null)
  const [pulse, setPulse] = useState(0)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
    moved: boolean
  } | null>(null)
  const reactionTimer = useRef<number | null>(null)

  useEffect(() => {
    const onResize = () => {
      setPosition((current) => clampPosition(current.x, current.y))
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    return () => {
      if (reactionTimer.current !== null) {
        window.clearTimeout(reactionTimer.current)
      }
    }
  }, [])

  const react = useCallback((label: string) => {
    setReaction(label)
    setPulse((value) => value + 1)
    if (reactionTimer.current !== null) {
      window.clearTimeout(reactionTimer.current)
    }
    reactionTimer.current = window.setTimeout(() => {
      setReaction(null)
      reactionTimer.current = null
    }, 1_300)
  }, [])

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: position.x,
      originY: position.y,
      moved: false,
    }
    setDragging(true)
    setDirection(null)
  }

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return

    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      drag.moved = true
    }
    if (!drag.moved) return

    setPosition(clampPosition(drag.originX + dx, drag.originY + dy))
    if (Math.abs(dx) > Math.abs(dy) * 1.1) {
      setDirection(dx < 0 ? 'left' : 'right')
    } else if (Math.abs(dy) > Math.abs(dx) * 1.1) {
      setDirection(dy < 0 ? 'up' : 'down')
    }
  }

  const finishDrag = (
    event: React.PointerEvent<HTMLDivElement>,
    allowReaction: boolean,
  ) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    dragRef.current = null
    setDragging(false)
    setDirection(null)
    if (allowReaction && !drag.moved) {
      react(pet.cry)
    }
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    react(pet.cry)
  }

  const mode = dragging
    ? 'dragging'
    : failed
      ? 'failed'
      : isRunning
        ? searchQuery
          ? 'review'
          : 'running'
        : 'idle'

  const scale = Math.min(
    PET_SPRITE_MAX / pet.sprite.width,
    PET_SPRITE_MAX / pet.sprite.height,
  )
  const width = Math.round(pet.sprite.width * scale)
  const height = Math.round(pet.sprite.height * scale)

  const statusLabel =
    reaction ??
    (failed
      ? 'Oops!'
      : isRunning
        ? searchQuery
          ? `Searching “${searchQuery.length > 22 ? `${searchQuery.slice(0, 21)}…` : searchQuery}”`
          : 'Thinking…'
        : null)

  const motionProps = {
    idle: {
      animate: {
        y: [0, -3, 0],
        rotate: [0, 1.2, 0, -1.2, 0],
      },
      transition: {
        duration: 2.6,
        repeat: Infinity,
        ease: 'easeInOut' as const,
      },
    },
    running: {
      animate: { y: [0, -7, 0], rotate: [-2, 2, -2], scale: [1, 1.05, 1] },
      transition: {
        duration: 0.55,
        repeat: Infinity,
        ease: 'easeInOut' as const,
      },
    },
    review: {
      animate: { y: [0, -2, 0], rotate: [0, -4, 4, 0], scale: [1, 1.06, 1] },
      transition: {
        duration: 0.9,
        repeat: Infinity,
        ease: 'easeInOut' as const,
      },
    },
    failed: {
      animate: { x: [0, -3, 3, -3, 3, 0], rotate: [0, -5, 5, 0] },
      transition: {
        duration: 0.45,
        repeat: Infinity,
        repeatDelay: 0.8,
        ease: 'easeInOut' as const,
      },
    },
    dragging: {
      animate: {
        scale: 1.12,
        rotate:
          direction === 'left'
            ? -8
            : direction === 'right'
              ? 8
              : direction === 'up'
                ? -3
                : 3,
      },
      transition: { type: 'spring' as const, stiffness: 420, damping: 28 },
    },
  }

  if (!visible) return null

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${pet.name}, a ${pet.type}-type Pokémon pet. Drag to move, or press Enter to say hi.`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => finishDrag(event, true)}
      onPointerCancel={(event) => finishDrag(event, false)}
      onKeyDown={onKeyDown}
      onDragStart={(event) => event.preventDefault()}
      className="fixed top-0 left-0 z-25 touch-none outline-none select-none"
      style={{
        width: PET_BOX,
        height: PET_BOX,
        transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
        cursor: dragging ? 'grabbing' : 'grab',
        willChange: 'transform',
      }}
    >
      <div className="pointer-events-none absolute inset-0 flex items-end justify-center">
        <span
          className="h-9 w-16 rounded-full opacity-25 blur-lg"
          style={{ background: pet.accent }}
        />
      </div>

      <AnimatePresence>
        {pulse > 0 && (
          <motion.span
            key={pulse}
            initial={{ opacity: 0.7, scale: 0.45 }}
            animate={{ opacity: 0, scale: 1.6 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
            className="pointer-events-none absolute inset-2 rounded-full border-2"
            style={{ borderColor: pet.accent }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {statusLabel && (
          <motion.div
            initial={{ opacity: 0, y: 4, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -3, scale: 0.9 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="bg-background/95 absolute -top-8 left-1/2 -translate-x-1/2 rounded-full border px-2.5 py-1 text-[10px] font-medium whitespace-nowrap shadow-sm backdrop-blur"
            style={{ color: pet.accent }}
          >
            {statusLabel}
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        className={cn(
          'relative flex h-full w-full items-center justify-center will-change-transform',
        )}
        animate={motionProps[mode].animate}
        transition={motionProps[mode].transition}
      >
        <img
          src={pet.sprite.url}
          alt=""
          width={width}
          height={height}
          draggable={false}
          className="drop-shadow-[0_8px_10px_rgba(0,0,0,0.35)]"
          style={{ imageRendering: pet.sprite.pixelated ? 'pixelated' : 'auto' }}
        />
      </motion.div>
    </div>
  )
}
