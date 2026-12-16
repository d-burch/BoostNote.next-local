import React, { useEffect, useMemo, useRef, useState } from 'react'
import styled from '../../../../lib/styled'
import cc from 'classcat'
import { FoldingProps } from '../../../atoms/FoldingWrapper'
import { ControlButtonProps } from '../../../../lib/types'
import { MenuItem } from '../../../../lib/stores/contextMenu/types'
import SidebarTreeForm from '../atoms/SidebarTreeForm'
import { DraggedTo, onDragLeaveCb, SidebarDragState } from '../../../../lib/dnd'
import SidebarItem from '../atoms/SidebarTreeItem'
import {
  DROP_BORDER_ATTR,
  DROP_IN_ATTR,
  DROP_KEY_ATTR,
  SidebarPointerDragProvider,
  useSidebarPointerDrag,
} from './SidebarPointerDrag'

interface SidebarTreeProps {
  tree: SidebarNavCategory[]
  topRows?: React.ReactNode
}

export type SidebarTreeControl = {
  icon: string
  disabled?: boolean
  onClick: (event: React.MouseEvent) => void
  onContextMenu?: (event: React.MouseEvent) => void
}
export type SidebarTreeChildRow = SidebarNavRow & Partial<SidebarFoldingNavRow>

export interface SidebarNavCategory {
  label: string
  title: string
  folded: boolean
  controls?: SidebarNavControls[]
  hidden: boolean
  toggleHidden: () => void
  folding?: FoldingProps
  rows: SidebarTreeChildRow[]
  contextControls?: MenuItem[]
  footer?: React.ReactNode
  lastCategory?: boolean
  drag?: {
    onDragStart: () => void
    onDragEnd: () => void
    onDrop: () => void
  }
}

type SidebarFoldingNavRow = SidebarNavRow & {
  folded: boolean
  folding: FoldingProps
  rows: SidebarTreeChildRow[]
}

interface SidebarNavRow {
  id: string
  emoji?: string
  defaultIcon?: string
  label: string
  depth: number
  href?: string
  active?: boolean
  navigateTo?: () => void
  controls?: SidebarNavControls[]
  contextControls?: MenuItem[]
  dropIn?: boolean
  dropAround?: boolean
  onDragStart?: () => void
  onDrop?: (position?: SidebarDragState) => void
  onDragEnd?: () => void
}

export type SidebarNavControls =
  | ControlButtonProps
  | {
      disabled?: boolean
      icon: string
      onClick: undefined
      placeholder: string
      create: (title: string) => Promise<void>
    }

const SidebarTree = ({ tree, topRows }: SidebarTreeProps) => {
  const [draggingCategory, setDraggingCategory] = useState(false)

  return (
    <SidebarPointerDragProvider>
      <SidebarTreeContainer topRows={topRows}>
        <div className='sidebar__tree__scroller'>
          {tree.map((category, i) => {
            if (category.hidden) {
              return null
            }

            return (
              <SidebarCategory
                category={{
                  ...category,
                  lastCategory: i === tree.length - 1,
                }}
                draggingCategory={draggingCategory}
                setDraggingCategory={setDraggingCategory}
                key={`sidebar__category__${i}`}
              />
            )
          })}
        </div>
      </SidebarTreeContainer>
    </SidebarPointerDragProvider>
  )
}

const SidebarTreeContainer = ({
  topRows,
  children,
}: {
  topRows?: React.ReactNode
  children: React.ReactNode
}) => {
  const { draggedKey } = useSidebarPointerDrag()
  return (
    <Container
      className={cc([
        'sidebar__tree',
        draggedKey != null && 'sidebar__tree--dragging',
      ])}
    >
      <div className='sidebar__tree__wrapper'>
        {topRows != null && (
          <div className='sidebar__tree__rows--top'>{topRows}</div>
        )}
        {children}
      </div>
    </Container>
  )
}

const SidebarCategory = ({
  category,
  draggingCategory,
  setDraggingCategory,
}: {
  category: SidebarNavCategory
  draggingCategory: boolean
  setDraggingCategory: React.Dispatch<React.SetStateAction<boolean>>
}) => {
  const [creationFormIsOpened, setCreationFormIsOpened] = useState(false)
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [placeholder, setPlaceholder] = useState('')
  const creationCallbackRef = useRef<((val: string) => Promise<void>) | null>(
    null
  )
  const [draggedOver, setDraggedOver] = useState(false)
  const dragRef = useRef<HTMLDivElement>(null)

  const controls = useMemo(
    () =>
      (category.controls || []).map((control) => {
        if (control.onClick != null) {
          return control
        }

        return {
          icon: control.icon,
          disabled: control.disabled,
          onClick: () => {
            if (category.folded) {
              category.folding?.toggle()
            }
            setPlaceholder(control.placeholder)
            setCreationFormIsOpened(true)
            setShowCreateForm(true)
            creationCallbackRef.current = control.create
          },
        }
      }) as ControlButtonProps[],
    [
      category.controls,
      category.folded,
      category.folding,
      creationCallbackRef,
      setCreationFormIsOpened,
    ]
  )

  const content = (
    <React.Fragment>
      <SidebarItem
        className={cc([
          'sidebar__category',
          category.lastCategory && 'sidebar__category--last',
          !category.folded && 'sidebar__category--open',
        ])}
        isCategory={true}
        id={`category-${category.label}`}
        label={category.title || category.label}
        labelClick={category.folding?.toggle}
        folding={category.folding}
        folded={category.folded}
        controls={controls}
        contextControls={category.contextControls}
        depth={-1}
      />
      {!category.folded && (
        <div
          className={cc([
            'sidebar__category__items',
            creationFormIsOpened && `sidebar__category__items--silenced`,
          ])}
        >
          {showCreateForm && (
            <SidebarTreeForm
              placeholder={placeholder}
              close={() => {
                setCreationFormIsOpened(false)
                setShowCreateForm(false)
              }}
              createCallback={creationCallbackRef.current}
            />
          )}
          {category.rows.map((row, i) => (
            <SidebarNestedTreeRow
              isLastRow={i === category.rows.length - 1}
              row={row}
              key={row.id}
              prefix={category.label}
              setCreationFormIsOpened={setCreationFormIsOpened}
              draggingCategory={draggingCategory}
            />
          ))}
          {category.footer}
        </div>
      )}
    </React.Fragment>
  )

  if (category.drag == null) {
    return (
      <div
        className={cc([
          'sidebar__category__wrapper',
          !category.folded && 'sidebar__category__wrapper--open',
        ])}
      >
        {content}
      </div>
    )
  }

  return (
    <div
      draggable={true}
      className={cc([
        'sidebar__category__wrapper',
        draggedOver && 'sidebar__category__wrapper--draggedOver',
        !category.folded && 'sidebar__category__wrapper--open',
      ])}
      onDragStart={(event) => {
        event.stopPropagation()
        setDraggingCategory(true)
        category.drag!.onDragStart()
      }}
      onDragLeave={(event) => {
        onDragLeaveCb(event, dragRef, () => {
          setDraggedOver(false)
        })
      }}
      onDragEnd={() => {
        category.drag!.onDragEnd()
      }}
      onDragOver={(event) => {
        event.preventDefault()
        event.stopPropagation()
        setDraggedOver(true)
      }}
      onDrop={(event) => {
        event.stopPropagation()
        category.drag!.onDrop()
        setDraggedOver(false)
      }}
    >
      {content}
    </div>
  )
}

const SidebarNestedTreeRow = ({
  isLastRow,
  row,
  prefix,
  setCreationFormIsOpened,
  draggingCategory,
}: {
  isLastRow: boolean
  row: SidebarTreeChildRow
  prefix?: string
  setCreationFormIsOpened: React.Dispatch<React.SetStateAction<boolean>>
  draggingCategory: boolean
}) => {
  const { draggedKey, target, registerRow, startDrag } = useSidebarPointerDrag()
  const dropKey = `${prefix}-${row.id}`
  const draggingItem = draggedKey != null
  const draggedOver =
    target != null && target.key === dropKey ? target.position : undefined
  const isDragged = draggedKey === dropKey

  useEffect(() => registerRow(dropKey, row), [registerRow, dropKey, row])
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [placeholder, setPlaceholder] = useState('')
  const creationCallbackRef = useRef<((val: string) => Promise<void>) | null>(
    null
  )

  const controls = useMemo(
    () =>
      (row.controls || []).map((control) => {
        if (control.onClick != null) {
          return control
        }

        return {
          icon: control.icon,
          disabled: control.disabled,
          onClick: () => {
            if (row.folding != null) {
              row.folding.unfold()
            }
            setPlaceholder(control.placeholder)
            setCreationFormIsOpened(true)
            setShowCreateForm(true)
            creationCallbackRef.current = control.create
          },
        }
      }) as ControlButtonProps[],
    [row.controls, row.folding, creationCallbackRef, setCreationFormIsOpened]
  )

  return (
    <div className='sidebar__drag__zone__wrapper'>
      {draggingItem && row.dropAround && (
        <div
          className={cc([
            'sidebar__drag__zone__border',
            draggedOver === DraggedTo.beforeItem &&
              'sidebar__drag__zone__border--active',
          ])}
          {...{
            [DROP_KEY_ATTR]: dropKey,
            [DROP_BORDER_ATTR]: DraggedTo.beforeItem,
          }}
        />
      )}
      <div
        className={cc([
          'sidebar__drag__zone',
          isDragged && 'sidebar__drag__zone--dragged',
          !draggingCategory &&
            draggedOver === DraggedTo.insideFolder &&
            `sidebar__drag__zone--dragged-over`,
        ])}
        onMouseDown={(event) => startDrag(event, dropKey, row)}
        {...{
          [DROP_KEY_ATTR]: dropKey,
          [DROP_IN_ATTR]: row.dropIn ? 'true' : 'false',
        }}
        key={row.id}
      >
        <SidebarItem
          key={row.id}
          id={`${prefix}-tree-item-${row.id}`}
          label={row.label}
          labelHref={row.href}
          labelClick={row.navigateTo}
          folding={row.folding}
          folded={row.folded}
          depth={row.depth}
          emoji={row.emoji}
          defaultIcon={row.defaultIcon}
          controls={controls}
          contextControls={row.contextControls}
          active={row.active}
        />
        {showCreateForm && (
          <SidebarTreeForm
            placeholder={placeholder}
            close={() => {
              setCreationFormIsOpened(false)
              setShowCreateForm(false)
            }}
            createCallback={creationCallbackRef.current}
          />
        )}
        {!row.folded &&
          (row.rows || []).map((child, i) => (
            <SidebarNestedTreeRow
              isLastRow={i === (row.rows || []).length - 1}
              row={child}
              key={`${prefix}-${child.id}`}
              prefix={prefix}
              setCreationFormIsOpened={setCreationFormIsOpened}
              draggingCategory={draggingCategory}
            />
          ))}
      </div>
      {draggingItem && row.dropAround && isLastRow && (
        <div
          className={cc([
            'sidebar__drag__zone__border sidebar__drag__zone__border--bottom',
            draggedOver === DraggedTo.afterItem &&
              'sidebar__drag__zone__border--active',
          ])}
          {...{
            [DROP_KEY_ATTR]: dropKey,
            [DROP_BORDER_ATTR]: DraggedTo.afterItem,
          }}
        />
      )}
    </div>
  )
}

export default SidebarTree

const Container = styled.div`
  display: flex;
  flex-direction: column;

  .sidebar__category__wrapper--draggedOver {
    background: ${({ theme }) => theme.colors.background.quaternary};
  }

  .sidebar__tree__rows--top {
    margin: ${({ theme }) => theme.sizes.spaces.sm}px 13px !important;
    > div {
      width: 100%;
    }
  }

  .sidebar__header {
    padding: ${({ theme }) => theme.sizes.spaces.sm}px
      ${({ theme }) => theme.sizes.spaces.df}px 0
      ${({ theme }) => theme.sizes.spaces.df}px;
  }

  .sidebar__tree__viewbtn {
    width: 24px;
  }

  .sidebar__tree__wrapper {
    display: flex;
    flex-direction: column;
  }

  .sidebar__tree__scroller {
    padding: ${({ theme }) => theme.sizes.spaces.sm}px 0
      ${({ theme }) => theme.sizes.spaces.md}px 0;
    flex: 1 1 auto;
  }

  .sidebar__category {
    flex: 0 0 auto;
    border: none;
  }

  .sidebar__category__wrapper + .sidebar__category__wrapper {
    margin-top: ${({ theme }) => theme.sizes.spaces.sm}px;
  }

  .sidebar__category__items {
    padding: 4px 0;
  }

  .sidebar__category__items--silenced .sidebar__tree__item {
    opacity: 0.4;
  }

  .sidebar__drag__zone__wrapper {
    position: relative;
  }

  &.sidebar__tree--dragging,
  &.sidebar__tree--dragging * {
    cursor: grabbing !important;
  }

  .sidebar__drag__zone {
    user-select: none;

    &.sidebar__drag__zone--dragged {
      opacity: 0.5;
    }

    &.sidebar__drag__zone--dragged-over {
      background-color: rgba(47, 111, 151, 0.6) !important;

      .sidebar__tree__item {
        background: none !important;
      }
    }
  }

  .sidebar__category:not(.sidebar__category--last):not(.sidebar__category--open) {
    border-bottom-color: ${({ theme }) => theme.colors.border.main} !important;
  }

  .sidebar__category__wrapper--open + .sidebar__category__wrapper {
    .sidebar__category {
      border-top-color: ${({ theme }) => theme.colors.border.main} !important;
    }
  }

  .sidebar__drag__zone__border {
    height: 16px;
    width: 100%;
    position: absolute;
    top: -8px;
    z-index: 20;

    &::after {
      content: '';
      height: 2px;
      background: none;
      width: 100%;
      display: block;
      position: relative;
      top: 7px;
    }

    &.sidebar__drag__zone__border--bottom {
      top: auto;
      bottom: -8px;
    }

    &.sidebar__drag__zone__border--active::after {
      background-color: rgba(47, 111, 151, 0.6) !important;
    }
  }
`
