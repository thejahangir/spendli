import type { ReactNode } from "react";
import { PhotoCarousel } from "@/components/auth/photo-carousel";
import { BellRing, PieChart, ShoppingCart } from "lucide-react";

const POINTS = [
  {
    text: "See where the money goes",
    short: "See your spends",
    detail: "Every spend in one place, from milk to school fees.",
    Icon: PieChart,
    color: "bg-[#390099]",
    picture: <Bars />,
  },
  {
    text: "Never miss a bill",
    short: "Never miss a bill",
    detail: "Rent, electricity, phone. See what is due next, and when.",
    Icon: BellRing,
    color: "bg-[#9e0059]",
    picture: <DueDay />,
  },
  {
    text: "Share one shopping list",
    short: "Shop together",
    detail: "Anyone at home can add to it, and everyone sees it right away.",
    Icon: ShoppingCart,
    color: "bg-[#ff5400]",
    picture: <Ticks />,
  },
];

/* Small pictures beside each line. Only for looks, so never read out. */

function Bars() {
  return (
    <span className="flex h-9 items-end gap-1">
      {["h-4", "h-6", "h-3", "h-9"].map((height, i) => (
        <span
          key={height}
          className={`w-1.5 rounded-full ${height} ${
            i === 3 ? "bg-[#9e0059]" : "bg-[#9e0059]/25 dark:!bg-white/25"
          }`}
        />
      ))}
    </span>
  );
}

function DueDay() {
  return (
    <span className="flex h-10 w-9 flex-col overflow-hidden rounded-lg border border-[#9e0059]/30 text-center dark:!border-white/30">
      <span className="h-2.5 bg-[#9e0059]" />
      <span className="flex flex-1 items-center justify-center text-sm font-medium">
        5
      </span>
    </span>
  );
}

function Ticks() {
  return (
    <span className="flex flex-col gap-1.5">
      {["w-5", "w-3.5", "w-5"].map((width, i) => (
        <span key={i} className="flex items-center gap-1.5">
          <span
            className={`h-2 w-2 rounded-full ${
              i < 2
                ? "bg-[#9e0059]"
                : "border border-[#9e0059]/50 dark:!border-white/50"
            }`}
          />
          <span
            className={`h-1 rounded-full bg-[#9e0059]/25 dark:!bg-white/25 ${width}`}
          />
        </span>
      ))}
    </span>
  );
}

interface AuthLayoutProps {
  title: string;
  /** On a phone, also say what Spendli does. A wide screen always has room. */
  showPoints?: boolean;
  children: ReactNode;
}

/** A coloured welcome, with a white card below it, or beside it on a wide screen */
export function AuthLayout({ title, showPoints, children }: AuthLayoutProps) {
  return (
    <main className="flex overflow-x-clip min-h-dvh w-full flex-col bg-[#F8F9FA] text-[#000000] md:items-center md:justify-center md:p-4">
      <div className="flex flex-1 flex-col md:grid md:min-h-[560px] md:flex-none md:w-full md:max-w-4xl md:grid-cols-2 md:overflow-hidden md:rounded-[28px] md:shadow-[0_20px_50px_-20px_rgba(57,0,153,0.35)]">
        <div className="bg-gradient-to-br from-[#390099] via-[#9e0059] to-[#ff5400] px-5 pb-14 pt-5 text-center max-md:[@media(max-height:640px)]:pt-3 text-[#FFFFFF] md:flex md:flex-col md:justify-center md:p-10 md:text-left">
          <span className="inline-block rounded-2xl bg-white px-4 py-1.5 max-md:[@media(max-height:580px)]:hidden md:self-start md:py-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/logo-spendli.png"
              alt="Spendli"
              className="h-auto w-[120px] md:w-[130px]"
            />
          </span>
          <h1 className="mt-3 break-words text-2xl font-medium leading-tight md:mt-8 md:text-3xl">
            {title}
          </h1>
          <p className="mt-1 text-sm text-white/90 max-md:[@media(max-height:640px)]:hidden md:text-base">
            Simple household expenses for the whole family
          </p>
          <ul className="mt-10 hidden space-y-6 md:block">
            {POINTS.map(({ text, detail, Icon }) => (
              <li key={text} className="flex items-start gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/20">
                  <Icon className="h-5 w-5" />
                </span>
                <span>
                  <span className="block font-medium">{text}</span>
                  <span className="mt-0.5 block text-sm leading-relaxed text-white/90">
                    {detail}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-4 md:block md:max-w-none md:p-0">
          <div className="-mt-10 rounded-[22px] border border-[#E6EAF0] bg-[#FFFFFF] tint-purple p-5 shadow-[0_8px_24px_-8px_rgba(15,23,42,0.15)] md:mt-0 md:flex md:h-full md:flex-col md:justify-center md:rounded-none md:border-0 md:p-10 md:shadow-none">
            {children}
          </div>
          {showPoints && (
            // Takes only the room that is left, so the page never scrolls for it
            <section className="relative min-h-0 flex-1 md:hidden">
              {/* Browsers only measure it right when it is placed like this */}
              <div className="welcome-room absolute -bottom-4 left-1/2 top-0 flex w-screen -translate-x-1/2 flex-col">
                <div className="mx-auto w-full max-w-md shrink-0 px-4">
                  <h2 className="welcome-title px-1 pt-5 text-xl font-medium leading-7">
                    Your home&apos;s money,{" "}
                    <span className="text-[#9e0059]">made simple</span>
                  </h2>
                  <ul className="welcome-rows mt-3 divide-y divide-[#E6EAF0] rounded-[22px] border border-[#E6EAF0] bg-[#FFFFFF] tint-purple px-4 dark:!divide-white/10">
                    {POINTS.map(({ text, detail, Icon, color, picture }) => (
                      <li
                        key={text}
                        className="flex items-center gap-3.5 py-2.5"
                      >
                        <span
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[#FFFFFF] ${color}`}
                        >
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-medium leading-snug">
                            {text}
                          </span>
                          <span className="mt-0.5 block text-[13px] leading-snug text-[#000000]/75">
                            {detail}
                          </span>
                        </span>
                        <span
                          aria-hidden
                          className="hidden w-10 shrink-0 justify-center min-[380px]:flex"
                        >
                          {picture}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <ul className="welcome-short grid grid-cols-3 gap-2 pt-4">
                    {POINTS.map(({ short, Icon, color }) => (
                      <li
                        key={short}
                        className="flex flex-col items-center gap-1.5 text-center text-xs font-medium leading-tight"
                      >
                        <span
                          className={`flex h-10 w-10 items-center justify-center rounded-2xl text-[#FFFFFF] ${color}`}
                        >
                          <Icon className="h-[18px] w-[18px]" />
                        </span>
                        {short}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="welcome-photos mx-auto mt-3 min-h-0 w-full max-w-md flex-1 px-4 pb-4">
                  <div className="h-full max-h-[240px]">
                    <PhotoCarousel />
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
