"use client";

import { Fragment, useState } from "react";
import {
  POLICIES,
  PolicyDialog,
  type Policy,
} from "@/components/about/policy-text";

/** "By creating an account, you agree to ...", with both texts one tap away */
export function PolicyLine() {
  const [reading, setReading] = useState<Policy | null>(null);
  return (
    <>
      By creating an account, you agree to the{" "}
      {(["terms", "privacy"] as const).map((policy, i) => (
        <Fragment key={policy}>
          {i > 0 && " and "}
          <button
            type="button"
            onClick={() => setReading(policy)}
            className="-my-3 py-3 font-medium text-[#390099] underline underline-offset-2"
          >
            {POLICIES[policy].title}
          </button>
        </Fragment>
      ))}
      .
      {reading && (
        <PolicyDialog policy={reading} onClose={() => setReading(null)} />
      )}
    </>
  );
}
