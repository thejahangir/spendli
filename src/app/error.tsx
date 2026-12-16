"use client";

import { buttonVariants } from "@/components/ui/button";
import { useEffect } from "react";
import { reportError } from "@/lib/use-usage";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Spendli page error:", error);
    reportError(error.message);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F6F8] px-6 text-center text-[#000000]">
      <div className="w-full max-w-md rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] tint-purple p-6 shadow-sm">
        <p className="text-lg font-medium text-[#000000]">
          Something went wrong
        </p>
        <p className="mt-2 text-sm font-normal text-[#ff0054]">
          {error.message || "Please refresh the page and try again."}
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className={buttonVariants({ className: "mt-5" })}
        >
          Try Again
        </button>
      </div>
    </div>
  );
}
