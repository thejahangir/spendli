"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

const EASING = "cubic-bezier(0.4, 0, 0.2, 1)";
/** Room kept for the app header when a long list closes */
const TOP_SPACE = 96;

interface Frame {
  height: number;
  margin: number;
  opacity: number;
}

function readFrame(el: HTMLElement): Frame {
  const style = getComputedStyle(el);
  return {
    height: el.getBoundingClientRect().height,
    margin: parseFloat(style.marginTop) || 0,
    opacity: Number(style.opacity),
  };
}

/** No height, no margin, and it also takes back the parent's gap */
function closedFrame(el: HTMLElement): Frame {
  const parent = el.parentElement && getComputedStyle(el.parentElement);
  const hasGap = parent && /flex|grid/.test(parent.display);
  return {
    height: 0,
    margin: hasGap ? -(parseFloat(parent.rowGap) || 0) : 0,
    opacity: 0,
  };
}

function scrollParent(el: HTMLElement): Element {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    if (
      /auto|scroll/.test(getComputedStyle(p).overflowY) &&
      p.scrollHeight > p.clientHeight
    ) {
      return p;
    }
  }
  return document.scrollingElement ?? document.documentElement;
}

/** Runs one height change at a time. A new one starts from where the last is. */
function useHeightMotion() {
  const ref = useRef<HTMLElement | null>(null);
  const running = useRef<Animation | null>(null);

  const stop = useCallback(() => {
    if (running.current) {
      running.current.onfinish = null;
      running.current.cancel();
      running.current = null;
    }
    ref.current?.style.removeProperty("overflow");
  }, []);

  const play = useCallback(
    (from: Frame, to: Frame, onDone?: () => void) => {
      const el = ref.current;
      stop();
      const distance = Math.abs(from.height - to.height);
      if (
        !el?.animate ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        (distance < 1 && from.opacity === to.opacity)
      ) {
        onDone?.();
        return;
      }
      el.style.overflow = "hidden";
      // "clip" keeps sticky day labels in place. Old browsers ignore it.
      el.style.overflow = "clip";
      const motion = el.animate(
        [from, to].map((f) => ({
          height: `${f.height}px`,
          marginTop: `${f.margin}px`,
          opacity: f.opacity,
        })),
        {
          duration: Math.min(450, 280 + distance * 0.2),
          easing: EASING,
          // Holds the last frame until React has taken the content away
          fill: "forwards",
        }
      );
      running.current = motion;
      motion.onfinish = () => {
        if (onDone) onDone();
        else stop();
      };
    },
    [stop]
  );

  useEffect(() => stop, [stop]);
  return { ref, play, stop };
}

interface CollapseProps {
  open: boolean;
  children: ReactNode;
  className?: string;
  id?: string;
  /** Use "li" inside a list */
  as?: "div" | "li";
}

/**
 * A part that opens and closes smoothly. Once closed, its content is gone from
 * the page, so it cannot be reached by keyboard or read out.
 */
export function Collapse({
  open,
  children,
  className,
  id,
  as: Tag = "div",
}: CollapseProps) {
  const [shown, setShown] = useState(open);
  // What was inside stays visible while it closes
  const [kept, setKept] = useState(children);
  const before = useRef(open);
  const { ref, play, stop } = useHeightMotion();

  if (open && !shown) setShown(true);
  if (open && kept !== children) setKept(children);

  useLayoutEffect(() => {
    if (before.current === open) return;
    before.current = open;
    const el = ref.current;
    if (!el) return;
    const now = readFrame(el);
    const wasMoving = el.style.overflow !== "";
    stop();
    if (open) play(wasMoving ? now : closedFrame(el), readFrame(el));
    else play(now, closedFrame(el), () => setShown(false));
  }, [open, play, stop, ref]);

  if (!shown) return null;
  return (
    <Tag
      ref={(node: HTMLElement | null) => {
        ref.current = node;
      }}
      id={id}
      inert={!open}
      className={cn("flow-root", className)}
    >
      {open ? children : kept}
    </Tag>
  );
}

interface SmoothListProps {
  /** True shows everything, false only the first few */
  all: boolean;
  children: (all: boolean) => ReactNode;
  className?: string;
}

/**
 * A "Show all / Show less" list. The first few always stay, the rest slide in
 * and out below them.
 */
export function SmoothList({ all, children, className }: SmoothListProps) {
  const [full, setFull] = useState(all);
  // For a moment, the short list is also laid out unseen, to find the height
  // to close down to
  const [measuring, setMeasuring] = useState(false);
  const shortRef = useRef<HTMLDivElement>(null);
  const opensFrom = useRef<Frame | null>(null);
  const closing = useRef(false);
  const { ref, play, stop } = useHeightMotion();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (all) {
      if (!full) {
        opensFrom.current = readFrame(el);
        setFull(true);
      } else if (closing.current || opensFrom.current) {
        const start = opensFrom.current ?? readFrame(el);
        closing.current = false;
        opensFrom.current = null;
        stop();
        play(start, readFrame(el));
      }
      return;
    }

    if (full && !closing.current) {
      closing.current = true;
      setMeasuring(true);
    } else if (measuring && shortRef.current) {
      const start = readFrame(el);
      const end = {
        ...start,
        height: shortRef.current.getBoundingClientRect().height,
      };
      const bottom = el.getBoundingClientRect().bottom;
      const scroller = scrollParent(el);
      const top =
        scroller === document.scrollingElement
          ? 0
          : scroller.getBoundingClientRect().top;
      setMeasuring(false);
      play(start, end, () => {
        closing.current = false;
        setFull(false);
      });

      // A long list would leave its button far above the screen, so the page
      // moves along and the button stays under the finger
      if (bottom - (start.height - end.height) < top + TOP_SPACE) {
        const follow = () => {
          if (!el.isConnected) return;
          scroller.scrollTop += el.getBoundingClientRect().bottom - bottom;
          if (closing.current) requestAnimationFrame(follow);
        };
        requestAnimationFrame(follow);
      }
    }
  }, [all, full, measuring, play, stop, ref]);

  // The last frame is let go only after the short list is in place
  useLayoutEffect(() => {
    if (!full) stop();
  }, [full, stop]);

  return (
    <div
      ref={(node) => {
        ref.current = node;
      }}
      className={cn("relative flow-root", className)}
    >
      {children(full)}
      {measuring && (
        <div
          ref={shortRef}
          aria-hidden
          inert
          className={cn(
            "invisible absolute inset-x-0 top-0 flow-root",
            className
          )}
        >
          {children(false)}
        </div>
      )}
    </div>
  );
}
