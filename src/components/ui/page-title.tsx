import type { ReactNode } from "react";

interface PageTitleProps {
  title: string;
  /** One short line about what the page is for */
  detail: string;
  /** A button on the right */
  children?: ReactNode;
}

/** The top of every page, except Home, My Profile and About Spendli */
export function PageTitle({ title, detail, children }: PageTitleProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-xl font-medium text-[#000000]">{title}</h2>
        <p className="text-sm text-[#000000]/75">{detail}</p>
      </div>
      {children}
    </div>
  );
}
