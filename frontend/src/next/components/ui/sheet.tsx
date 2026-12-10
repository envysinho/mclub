"use client"

import * as React from "react"
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog"

import { cn } from "@/lib/utils"
import { Button } from "@/next/components/ui/button"
import { XIcon } from "@/next/components/icons"
import { useIsMobile } from "@/next/hooks/use-mobile"

function Sheet({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Root>) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}

function SheetPortal({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Portal>) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />;
}

function SheetOverlay({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Backdrop>) {
  return (
    <SheetPrimitive.Backdrop
      data-slot="sheet-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-black/10 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-xs",
        className
      )}
      {...props} />
  );
}

const DRAG_CLOSE_DISTANCE = 110
const DRAG_CLOSE_VELOCITY = 0.6 // px per ms: a quick flick closes even if it is short

/**
 * The grabber at the top of a "card" sheet: drag it down to close the sheet, like iOS.
 * Moves the popup with the finger; on release it either closes or springs back.
 */
function SheetGrabber() {
  const closeRef = React.useRef<HTMLButtonElement>(null)
  const drag = React.useRef<{ startY: number; startTime: number; dy: number; popup: HTMLElement } | null>(null)

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const popup = event.currentTarget.closest<HTMLElement>('[data-slot="sheet-content"]')
    if (!popup || (event.pointerType === "mouse" && event.button !== 0)) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { startY: event.clientY, startTime: performance.now(), dy: 0, popup }
    popup.style.transition = "none"
  }

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current) return
    // Only downwards; pulling up gives a little resistance instead of moving freely.
    const raw = event.clientY - current.startY
    current.dy = raw > 0 ? raw : raw / 6
    current.popup.style.translate = `0 ${current.dy}px`
  }

  const onPointerEnd = () => {
    const current = drag.current
    if (!current) return
    drag.current = null
    const velocity = current.dy / Math.max(1, performance.now() - current.startTime)
    current.popup.style.transition = ""
    if (current.dy > DRAG_CLOSE_DISTANCE || (current.dy > 20 && velocity > DRAG_CLOSE_VELOCITY)) {
      current.popup.style.translate = "0 100%"
      closeRef.current?.click()
    } else {
      current.popup.style.translate = ""
    }
  }

  return (
    <>
      <div
        aria-hidden="true"
        className="-mb-2 flex h-6 w-full shrink-0 cursor-grab touch-none justify-center pt-2 active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        <span className="h-1.5 w-10 rounded-full bg-foreground/20" />
      </div>
      <SheetPrimitive.Close ref={closeRef} hidden tabIndex={-1} aria-hidden="true" />
    </>
  )
}

function SheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  presentation = "panel",
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Popup> & {
  side?: "top" | "right" | "bottom" | "left";
  showCloseButton?: boolean;
  presentation?: "panel" | "card";
}) {
  // "card": an iOS glass sheet that rises from the bottom with rounded top corners (contact card).
  //   On computers and tablets in landscape: same sheet, centered at about half the width, still attached to the bottom edge.
  // "panel": on phones/tablets, side panels become full-screen sheets that slide up from the bottom.
  const isMobile = useIsMobile()
  const isCard = presentation === "card"
  const isFullScreen = !isCard && isMobile && side === "right"
  const resolvedSide = isCard || isFullScreen ? "bottom" : side

  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Popup
        data-slot="sheet-content"
        data-side={resolvedSide}
        className={cn(
          "fixed z-50 flex flex-col gap-4 bg-popover bg-clip-padding text-sm text-popover-foreground shadow-lg transition duration-200 ease-in-out data-ending-style:opacity-0 data-starting-style:opacity-0 data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:border-t data-[side=bottom]:data-ending-style:translate-y-[2.5rem] data-[side=bottom]:data-starting-style:translate-y-[2.5rem] data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=left]:data-ending-style:translate-x-[-2.5rem] data-[side=left]:data-starting-style:translate-x-[-2.5rem] data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=right]:data-ending-style:translate-x-[2.5rem] data-[side=right]:data-starting-style:translate-x-[2.5rem] data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:border-b data-[side=top]:data-ending-style:translate-y-[-2.5rem] data-[side=top]:data-starting-style:translate-y-[-2.5rem] data-[side=left]:sm:max-w-sm data-[side=right]:sm:max-w-sm",
          isCard &&
            "glass-sheet max-h-[88dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[2rem] lg:mx-auto lg:max-w-[clamp(34rem,50vw,44rem)] border-t-0 data-[side=bottom]:border-t-0 pb-[env(safe-area-inset-bottom)] text-foreground shadow-none duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] data-starting-style:opacity-100 data-ending-style:opacity-100 data-[side=bottom]:data-starting-style:translate-y-full data-[side=bottom]:data-ending-style:translate-y-full",
          className,
          isFullScreen &&
            "h-[100dvh] max-h-[100dvh] w-full max-w-none overflow-y-auto border-t-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:max-w-none data-[side=bottom]:data-starting-style:translate-y-full data-[side=bottom]:data-ending-style:translate-y-full"
        )}
        {...props}>
        {isCard && <SheetGrabber />}
        {children}
        {showCloseButton && (
          <SheetPrimitive.Close
            data-slot="sheet-close"
            render={
              <Button
                variant="ghost"
                className={cn(
                  "absolute right-3 rounded-full bg-muted/60 hover:bg-muted",
                  isCard ? "top-4 bg-foreground/8 hover:bg-foreground/12" : "top-[calc(env(safe-area-inset-top)+0.75rem)]"
                )}
                size="icon-sm"
              />
            }>
            <XIcon />
            <span className="sr-only">Close</span>
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Popup>
    </SheetPortal>
  );
}

function SheetHeader({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-0.5 p-4", className)}
      {...props} />
  );
}

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn("font-heading text-base font-medium text-foreground", className)}
      {...props} />
  );
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props} />
  );
}

export {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
}
