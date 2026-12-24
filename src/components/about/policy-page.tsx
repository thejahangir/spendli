import Link from "next/link";
import { ABOUT, POLICY_DATE, type TextPart } from "@/lib/about";

interface PolicyPageProps {
  title: string;
  brief: string[];
  parts: TextPart[];
  /** The other of the two pages */
  other: { href: string; label: string };
}

/** The same text as in the app, on a page that opens without logging in */
export function PolicyPage({ title, brief, parts, other }: PolicyPageProps) {
  return (
    <div className="min-h-screen bg-[#F4F6F8] text-[#000000]">
      <header className="border-b border-[#DFE3E8] bg-[#FFFFFF]">
        <div className="mx-auto max-w-2xl px-4 py-3 sm:px-6">
          <Link href="/" className="inline-flex min-h-[44px] items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/logo-spendli.png"
              alt="Spendli"
              className="h-auto w-[120px]"
            />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-medium">{title}</h1>
          <p className="mt-1 text-sm text-[#000000]/75">
            Spendli helps families keep track of their spends, budgets, bills
            and shopping lists. Last changed: {POLICY_DATE}
          </p>
        </div>

        <section className="rounded-2xl bg-[#390099]/10 p-5">
          <h2 className="text-base font-medium text-[#390099]">In brief</h2>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
            {brief.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>

        {parts.map((part) => (
          <section key={part.title} className="space-y-2">
            <h2 className="text-base font-medium">{part.title}</h2>
            {part.text.map((line) => (
              <p key={line} className="text-sm leading-relaxed">
                {line}
              </p>
            ))}
          </section>
        ))}

        <section className="space-y-2">
          <h2 className="text-base font-medium">Write to us</h2>
          <p className="text-sm">
            <a
              href={`mailto:${ABOUT.email}`}
              className="font-medium text-[#390099] underline underline-offset-2"
            >
              {ABOUT.email}
            </a>
          </p>
        </section>
      </main>

      <footer className="border-t border-[#DFE3E8]">
        <div className="mx-auto max-w-2xl px-4 py-5 text-sm sm:px-6">
          <nav className="flex gap-6 font-medium text-[#390099]">
            <Link href="/" className="py-3">
              Open Spendli
            </Link>
            <Link href={other.href} className="py-3">
              {other.label}
            </Link>
          </nav>
          <p className="mt-2 text-xs text-[#000000]/75">
            © {ABOUT.year} {ABOUT.company}. {ABOUT.credit}
          </p>
        </div>
      </footer>
    </div>
  );
}
