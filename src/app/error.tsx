"use client";

import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Spendli page error:", error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F6F8] px-6 text-center text-[#000000]">
      <div className="w-full max-w-md rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] p-6 shadow-sm">
        <p className="text-lg font-medium text-[#000000]">
          Something went wrong
        </p>
        <p className="mt-2 text-sm font-normal text-[#ff0054]">
          {error.message || "Please refresh the page and try again."}
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="mt-5 min-h-[48px] rounded-xl bg-[#390099] px-5 py-2.5 text-sm font-medium text-[#FFFFFF] hover:bg-[#2a0073]"
        >
          Try Again
        </button>
      </div>
    </div>
  );
}
