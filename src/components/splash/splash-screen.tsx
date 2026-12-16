"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Heart, IndianRupee, ReceiptText, ShoppingBag } from "lucide-react";
import { SPLASH_SEEN_KEY } from "@/lib/splash";
import styles from "./splash.module.css";

/** When loading takes this long, the person is told about it */
const SLOW_AFTER = 7000;
const LONGEST_WAIT = 2500;

/** Small parts of home life that fly into the house */
const THINGS = [
  { Icon: IndianRupee, place: styles.thing1 },
  { Icon: ShoppingBag, place: styles.thing2 },
  { Icon: ReceiptText, place: styles.thing3 },
  { Icon: Heart, place: styles.thing4 },
];

function seenBefore() {
  try {
    const seen = window.sessionStorage.getItem(SPLASH_SEEN_KEY) !== null;
    window.sessionStorage.setItem(SPLASH_SEEN_KEY, "1");
    return seen;
  } catch {
    return false;
  }
}

/**
 * Covers the app on phones while it opens. It is part of the first page the
 * server sends, so it moves before the app itself is ready.
 */
export function SplashScreen({ ready }: { ready: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<"shown" | "leaving" | "gone">("shown");
  const [slow, setSlow] = useState(false);

  // Pulling down loads the page again. That is not opening Spendli, so the
  // grey boxes of the page are enough.
  useLayoutEffect(() => {
    try {
      if (window.sessionStorage.getItem(SPLASH_SEEN_KEY)) setStage("gone");
    } catch {
      // Then they see it
    }
  }, []);

  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER);
    return () => clearTimeout(timer);
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    const leave = () => setStage((now) => (now === "shown" ? "leaving" : now));
    const drawing = seenBefore()
      ? // Only opened again, so nobody has to wait for the drawing
        []
      : (ref.current?.getAnimations?.({ subtree: true }) ?? []).filter(
          (a) => a.effect?.getComputedTiming().endTime !== Infinity
        );
    void Promise.allSettled(drawing.map((a) => a.finished)).then(leave);
    // Never keeps anyone out, even if a phone stops the drawing halfway
    const timer = setTimeout(leave, LONGEST_WAIT);
    return () => clearTimeout(timer);
  }, [ready]);

  useEffect(() => {
    if (stage !== "leaving") return;
    const timer = setTimeout(() => setStage("gone"), 560);
    return () => clearTimeout(timer);
  }, [stage]);

  if (stage === "gone") return null;

  return (
    <div
      ref={ref}
      role="status"
      aria-label="Opening Spendli"
      className={`${styles.splash} ${stage === "leaving" ? styles.leaving : ""}`}
    >
      <div aria-hidden className={styles.glow} />

      <div className={styles.stage}>
        <div aria-hidden className={styles.mark}>
          <span className={styles.ring} />
          {THINGS.map(({ Icon, place }) => (
            <span key={place} className={`${styles.thing} ${place}`}>
              <Icon />
            </span>
          ))}
          <svg viewBox="0 0 585 575" fill="none" className={styles.house}>
            <defs>
              <linearGradient id="splash-leaf" x1="0" y1="1" x2="1" y2="0">
                <stop stopColor="#ff5400" />
                <stop offset="1" stopColor="#ffa63d" />
              </linearGradient>
            </defs>
            <g
              stroke="#ffffff"
              strokeWidth="44"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path
                pathLength={1}
                className={styles.roof}
                d="M39 258 292 45 546 258"
              />
              <path
                pathLength={1}
                className={styles.body}
                d="M92 225V485Q92 533 140 533H290C338 533 369 502 369 458C369 408 330 392 290 375C250 358 216 338 216 298C216 256 248 227 292 227C328 227 355 246 367 279"
              />
              <path pathLength={1} className={styles.wall} d="M493 225V306" />
            </g>
            <path
              className={styles.leaf}
              fill="url(#splash-leaf)"
              fillRule="evenodd"
              d="M397 425C423 382 468 358 530 359Q556 359 556 385C556 490 500 554 385 554H345C382 536 403 500 403 458Q403 440 397 425ZM408 497C414 435 446 394 521 394C518 470 480 512 420 519C436 492 452 470 471 447Q473 440 463 442C442 452 424 476 408 497Z"
            />
          </svg>
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/splash/name.webp"
          alt="Spendli"
          width={560}
          height={169}
          className={styles.name}
        />
        <p className={styles.line}>
          Simple household expenses for the whole family
        </p>
      </div>

      <div className={styles.foot}>
        <span aria-hidden className={styles.bar} />
        <p className={styles.slow}>
          {slow && !ready && "Still opening. Please check your internet."}
        </p>
      </div>
    </div>
  );
}
