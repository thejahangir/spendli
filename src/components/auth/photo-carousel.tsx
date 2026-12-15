"use client";

import { useEffect, useRef, useState } from "react";

const NEXT_AFTER_MS = 5000;

/** Copyright-free (CC0) photos, found through openverse.org */
const SLIDES = [
  {
    photo: "/login/family.webp",
    title: "Everyone at home can join in",
    detail: "Each person adds their own spends.",
    position: "50% 30%",
  },
  {
    photo: "/login/market.webp",
    title: "Just ask Spendli",
    detail: "“How much did we spend on vegetables?”",
    position: "50% 50%",
  },
  {
    photo: "/login/calendar.webp",
    title: "Your week in one minute",
    detail: "A short summary is ready every Sunday.",
    position: "50% 50%",
  },
  {
    photo: "/login/savings.webp",
    title: "A budget for each part of home",
    detail: "See how much is left before you spend.",
    position: "50% 40%",
  },
];

/** Photos with a line about Spendli. They change by themselves, or by swiping. */
export function PhotoCarousel() {
  const rowRef = useRef<HTMLUListElement>(null);
  const [now, setNow] = useState(0);
  const [moves, setMoves] = useState(false);
  const [held, setHeld] = useState(false);

  // Stays still for people who asked their phone for less movement
  useEffect(() => {
    setMoves(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  function show(index: number) {
    const row = rowRef.current;
    row?.scrollTo({ left: index * row.clientWidth, behavior: "smooth" });
  }

  useEffect(() => {
    if (!moves || held) return;
    // Again and again, as the photos may be hidden on a short page at first
    const timer = setInterval(
      () => show((now + 1) % SLIDES.length),
      NEXT_AFTER_MS
    );
    return () => clearInterval(timer);
  }, [moves, held, now]);

  return (
    <section
      aria-label="About Spendli"
      className="relative h-full overflow-hidden rounded-[22px] bg-[#390099]"
    >
      <ul
        ref={rowRef}
        // Waits while a finger is on it
        onPointerDown={() => setHeld(true)}
        onPointerUp={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
        onPointerLeave={() => setHeld(false)}
        onScroll={(e) => {
          const { scrollLeft, clientWidth } = e.currentTarget;
          if (clientWidth) setNow(Math.round(scrollLeft / clientWidth));
        }}
        className="flex h-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {SLIDES.map(({ photo, title, detail, position }) => (
          <li
            key={photo}
            className="relative h-full w-full shrink-0 snap-start"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photo}
              alt=""
              loading="lazy"
              draggable={false}
              className="absolute inset-0 h-full w-full object-cover"
              style={{ objectPosition: position }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1b0047]/95 via-[#1b0047]/45 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 px-4 pb-3 pr-20 text-white">
              <p className="text-[15px] font-medium leading-snug">{title}</p>
              <p className="text-[13px] leading-snug text-white/90">{detail}</p>
            </div>
          </li>
        ))}
      </ul>

      <div
        aria-hidden
        className="pointer-events-none absolute bottom-4 right-4 flex gap-1.5"
      >
        {SLIDES.map(({ photo }, i) => (
          <span
            key={photo}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              i === now ? "w-4 bg-white" : "w-1.5 bg-white/50"
            }`}
          />
        ))}
      </div>
    </section>
  );
}
