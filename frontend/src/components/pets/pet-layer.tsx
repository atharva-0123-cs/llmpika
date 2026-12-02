import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuiState } from '@assistant-ui/react'
import {
  IconBolt,
  IconDroplet,
  IconFlame,
  IconGhost2,
  IconLeaf,
  IconStar,
} from '@tabler/icons-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { getPet, type PetDefinition, type PetType } from '@/lib/pets'
import { usePetStore } from '@/lib/pet-store'
import type { WebSearchMetadata } from '@/lib/web-search'
import { cn } from '@/lib/utils'

const PET_BOX = 104
const PET_SPRITE_MAX = 88
const EDGE = 16
const TOP_PADDING = 72
const BOTTOM_PADDING = 112
const ATTACK_CLICKS = 10
const CLICK_WINDOW_MS = 1_500
const ATTACK_DURATION_MS = 1_500
const POWER_ICONS = {
  Electric: IconBolt,
  Grass: IconLeaf,
  Fire: IconFlame,
  Water: IconDroplet,
  Normal: IconStar,
  Ghost: IconGhost2,
} satisfies Record<PetType, typeof IconBolt>
const POWER_PARTICLES = Array.from({ length: 14 }, (_, index) => index)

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

function PetPowerEffect({ pet, burst }: { pet: PetDefinition; burst: number }) {
  const reducedMotion = useReducedMotion()
  const Icon = POWER_ICONS[pet.type]

  return (
    <motion.div
      key={burst}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.12 }}
      className="pointer-events-none absolute inset-[-32px] z-10"
    >
      <motion.span
        className="absolute inset-0 rounded-full blur-xl"
        style={{
          background: `radial-gradient(circle, ${pet.accent}70, transparent 70%)`,
        }}
        initial={{ opacity: 0, scale: 0.35 }}
        animate={{ opacity: [0, 0.95, 0], scale: [0.35, 1.5, 2.1] }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
      />
      <motion.span
        className="absolute inset-3 rounded-full border-[3px]"
        style={{ borderColor: pet.accent }}
        initial={{ opacity: 0.9, scale: 0.2 }}
        animate={{ opacity: 0, scale: 2.4 }}
        transition={{ duration: 0.65, ease: 'easeOut' }}
      />
      <motion.div
        className="absolute inset-0 flex items-center justify-center"
        initial={{ opacity: 0, scale: 0.4, rotate: -20 }}
        animate={{ opacity: [0, 1, 0], scale: [0.4, 1.3, 1.7], rotate: 20 }}
        transition={{ duration: 0.7, ease: 'easeOut' }}
      >
        <Icon
          className="size-14"
          stroke={2.4}
          style={{
            color: pet.accent,
            filter: `drop-shadow(0 0 10px ${pet.accent})`,
          }}
        />
      </motion.div>
      {!reducedMotion &&
        POWER_PARTICLES.map((index) => {
          const angle = (index / POWER_PARTICLES.length) * Math.PI * 2
          const distance = 44 + (index % 4) * 14
          return (
            <motion.span
              key={index}
              className="absolute top-1/2 left-1/2"
              style={{ color: pet.accent }}
              initial={{ opacity: 1, scale: 0.35, x: 0, y: 0, rotate: 0 }}
              animate={{
                opacity: 0,
                scale: 1.15,
                x: Math.cos(angle) * distance,
                y: Math.sin(angle) * distance,
                rotate: (angle * 180) / Math.PI + 180,
              }}
              transition={{
                duration: 0.55 + (index % 5) * 0.05,
                ease: 'easeOut',
              }}
            >
              <Icon
                className="size-4"
                stroke={2.5}
                style={{ filter: `drop-shadow(0 0 4px ${pet.accent})` }}
              />
            </motion.span>
          )
        })}
    </motion.div>
  )
}

export function PetLayer() {
  const petId = usePetStore((state) => state.petId)
  const visible = usePetStore((state) => state.visible)
  const pet = getPet(petId)

  const isRunning = useAuiState((state) => state.thread.isRunning)
  const searching = useAuiState((state) => {
    for (let index = state.thread.messages.length - 1; index >= 0; index -= 1) {
      const web = state.thread.messages[index]?.metadata.custom
        ?.webSearch as WebSearchMetadata | undefined
      if (web?.status === 'searching') return true
    }
    return false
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
  const [attacking, setAttacking] = useState(false)
  const [attackBurst, setAttackBurst] = useState(0)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
    moved: boolean
  } | null>(null)
  const reactionTimer = useRef<number | null>(null)
  const attackTimer = useRef<number | null>(null)
  const clickCount = useRef(0)
  const lastClickAt = useRef(0)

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
      if (attackTimer.current !== null) {
        window.clearTimeout(attackTimer.current)
      }
    }
  }, [])

  useEffect(() => {
    clickCount.current = 0
    lastClickAt.current = 0
    setAttacking(false)
    if (attackTimer.current !== null) {
      window.clearTimeout(attackTimer.current)
      attackTimer.current = null
    }
  }, [petId])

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

  const triggerClick = useCallback(() => {
    if (attackTimer.current !== null) return

    const now = Date.now()
    if (now - lastClickAt.current > CLICK_WINDOW_MS) {
      clickCount.current = 0
    }
    lastClickAt.current = now
    clickCount.current += 1

    if (clickCount.current > ATTACK_CLICKS) {
      clickCount.current = 0
      setAttacking(true)
      setAttackBurst((burst) => burst + 1)
      setPulse((value) => value + 1)
      attackTimer.current = window.setTimeout(() => {
        setAttacking(false)
        attackTimer.current = null
      }, ATTACK_DURATION_MS)
      return
    }

    react(pet.cry)
  }, [pet.cry, react])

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
      triggerClick()
    }
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ' || event.repeat) return
    event.preventDefault()
    triggerClick()
  }

  const mode = attacking
    ? 'attack'
    : dragging
      ? 'dragging'
      : failed
        ? 'failed'
        : isRunning
          ? searching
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
    (attacking ? `${pet.power}!` : reaction) ??
    (failed ? 'Oops!' : isRunning ? 'Thinking…' : null)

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
    attack: {
      animate: {
        scale: [1, 1.2, 0.94, 1.08, 1],
        rotate: [0, -10, 8, -5, 0],
        y: [0, -12, 3, 0, 0],
      },
      transition: { duration: 0.7, ease: 'easeOut' as const },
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
      aria-label={`${pet.name}, a ${pet.type}-type Pokémon pet. Click repeatedly to use ${pet.power}, drag to move, or press Enter to say hi.`}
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

      <AnimatePresence>
        {attacking && (
          <PetPowerEffect key={attackBurst} pet={pet} burst={attackBurst} />
        )}
      </AnimatePresence>
    </div>
  )
}
