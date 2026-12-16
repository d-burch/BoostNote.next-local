import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { DraggedTo } from '../../../../lib/dnd'

/**
 * Mouse-event based drag and drop for sidebar tree rows.
 *
 * The sidebar used to rely on native HTML5 drag and drop. On Linux under
 * XWayland (e.g. KDE Plasma on Wayland) the OS drag session never delivers
 * `drag` / `dragover` / `drop` events back to the app, so nothing could be
 * dropped. Plain mouse events work the same on every platform.
 */

export interface SidebarDropTarget {
  key: string
  position: DraggedTo
}

export interface SidebarDraggableRow {
  dropIn?: boolean
  onDragStart?: () => void
  onDrop?: (position?: DraggedTo) => void
  onDragEnd?: () => void
}

interface SidebarPointerDragContextValue {
  draggedKey: string | null
  target: SidebarDropTarget | null
  registerRow: (key: string, row: SidebarDraggableRow) => () => void
  startDrag: (
    event: React.MouseEvent<HTMLElement>,
    key: string,
    row: SidebarDraggableRow
  ) => void
}

const noop = () => undefined

const SidebarPointerDragContext = createContext<SidebarPointerDragContextValue>(
  {
    draggedKey: null,
    target: null,
    registerRow: () => noop,
    startDrag: noop,
  }
)

export const DROP_KEY_ATTR = 'data-sidebar-drop-key'
export const DROP_IN_ATTR = 'data-sidebar-drop-in'
export const DROP_BORDER_ATTR = 'data-sidebar-drop-border'

const DRAG_THRESHOLD_PX = 5

function findDropTarget(
  x: number,
  y: number,
  draggedElement: HTMLElement
): SidebarDropTarget | null {
  const element = document.elementFromPoint(x, y)
  if (element == null) {
    return null
  }

  // Thin "before / after" borders are only rendered in manual sort mode
  const border = element.closest<HTMLElement>(`[${DROP_BORDER_ATTR}]`)
  if (border != null) {
    const key = border.getAttribute(DROP_KEY_ATTR)
    if (key == null || draggedElement.contains(border)) {
      return null
    }
    return {
      key,
      position: Number(border.getAttribute(DROP_BORDER_ATTR)) as DraggedTo,
    }
  }

  // Closest folder: hovering a note inside a folder drops into that folder
  const zone = element.closest<HTMLElement>(`[${DROP_IN_ATTR}="true"]`)
  if (zone == null) {
    return null
  }
  const key = zone.getAttribute(DROP_KEY_ATTR)
  // Prevent dropping a folder onto itself or into one of its children
  if (key == null || draggedElement.contains(zone)) {
    return null
  }
  return { key, position: DraggedTo.insideFolder }
}

function isSameTarget(
  a: SidebarDropTarget | null,
  b: SidebarDropTarget | null
) {
  if (a == null || b == null) {
    return a === b
  }
  return a.key === b.key && a.position === b.position
}

function suppressNextClick() {
  const suppress = (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
  }
  window.addEventListener('click', suppress, true)
  setTimeout(() => window.removeEventListener('click', suppress, true), 0)
}

export const SidebarPointerDragProvider = ({
  children,
}: {
  children: React.ReactNode
}) => {
  const [draggedKey, setDraggedKey] = useState<string | null>(null)
  const [target, setTarget] = useState<SidebarDropTarget | null>(null)
  const rowsRef = useRef(new Map<string, SidebarDraggableRow>())
  const cleanupRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    return () => {
      if (cleanupRef.current != null) {
        cleanupRef.current()
      }
    }
  }, [])

  const registerRow = useCallback((key: string, row: SidebarDraggableRow) => {
    rowsRef.current.set(key, row)
    return () => {
      if (rowsRef.current.get(key) === row) {
        rowsRef.current.delete(key)
      }
    }
  }, [])

  const startDrag = useCallback(
    (
      event: React.MouseEvent<HTMLElement>,
      key: string,
      row: SidebarDraggableRow
    ) => {
      if (event.button !== 0 || row.onDragStart == null) {
        return
      }
      const pressedElement = event.target as HTMLElement
      if (
        pressedElement.closest(
          '.sidebar__tree__item__control, input, textarea, form'
        ) != null
      ) {
        return
      }
      // Nested rows sit inside their parent folder's zone
      event.stopPropagation()
      if (cleanupRef.current != null) {
        cleanupRef.current()
      }

      const draggedElement = event.currentTarget
      const startX = event.clientX
      const startY = event.clientY
      let started = false
      let currentTarget: SidebarDropTarget | null = null
      const previousBodyCursor = document.body.style.cursor

      const cleanup = () => {
        window.removeEventListener('mousemove', onMouseMove, true)
        window.removeEventListener('mouseup', onMouseUp, true)
        window.removeEventListener('keydown', onKeyDown, true)
        window.removeEventListener('blur', onCancel)
        cleanupRef.current = null
        if (started) {
          document.body.style.cursor = previousBodyCursor
          setDraggedKey(null)
          setTarget(null)
        }
      }

      const finish = (shouldDrop: boolean) => {
        const wasStarted = started
        const dropTarget = currentTarget
        cleanup()
        if (!wasStarted) {
          return
        }
        if (shouldDrop && dropTarget != null) {
          const targetRow = rowsRef.current.get(dropTarget.key)
          if (targetRow != null && targetRow.onDrop != null) {
            targetRow.onDrop(dropTarget.position)
          }
        }
        if (row.onDragEnd != null) {
          row.onDragEnd()
        }
      }

      function onMouseMove(moveEvent: MouseEvent) {
        if (!started) {
          const distance = Math.hypot(
            moveEvent.clientX - startX,
            moveEvent.clientY - startY
          )
          if (distance < DRAG_THRESHOLD_PX) {
            return
          }
          started = true
          const selection = window.getSelection()
          if (selection != null) {
            selection.removeAllRanges()
          }
          document.body.style.cursor = 'grabbing'
          row.onDragStart!()
          setDraggedKey(key)
        }
        moveEvent.preventDefault()
        const nextTarget = findDropTarget(
          moveEvent.clientX,
          moveEvent.clientY,
          draggedElement
        )
        if (!isSameTarget(nextTarget, currentTarget)) {
          currentTarget = nextTarget
          setTarget(nextTarget)
        }
      }

      function onMouseUp(upEvent: MouseEvent) {
        if (started) {
          upEvent.preventDefault()
          suppressNextClick()
        }
        finish(true)
      }

      function onKeyDown(keyEvent: KeyboardEvent) {
        if (keyEvent.key === 'Escape' && started) {
          keyEvent.preventDefault()
          keyEvent.stopPropagation()
          finish(false)
        }
      }

      function onCancel() {
        finish(false)
      }

      window.addEventListener('mousemove', onMouseMove, true)
      window.addEventListener('mouseup', onMouseUp, true)
      window.addEventListener('keydown', onKeyDown, true)
      window.addEventListener('blur', onCancel)
      cleanupRef.current = cleanup
    },
    []
  )

  const value = useMemo(
    () => ({ draggedKey, target, registerRow, startDrag }),
    [draggedKey, target, registerRow, startDrag]
  )

  return (
    <SidebarPointerDragContext.Provider value={value}>
      {children}
    </SidebarPointerDragContext.Provider>
  )
}

export function useSidebarPointerDrag() {
  return useContext(SidebarPointerDragContext)
}
