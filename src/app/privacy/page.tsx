import type { Metadata } from "next";
import { PolicyPage } from "@/components/about/policy-page";
import { PRIVACY, PRIVACY_BRIEF } from "@/lib/about";

export const metadata: Metadata = {
  title: "Privacy Policy - Spendli",
  description: "What Spendli keeps about you, who can see it, and your choices.",
};

export default function PrivacyPage() {
  return (
    <PolicyPage
      title="Privacy Policy"
      brief={PRIVACY_BRIEF}
      parts={PRIVACY}
      other={{ href: "/terms", label: "Terms of Use" }}
    />
  );
}
