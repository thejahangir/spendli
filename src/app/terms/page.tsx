import type { Metadata } from "next";
import { PolicyPage } from "@/components/about/policy-page";
import { TERMS, TERMS_BRIEF } from "@/lib/about";

export const metadata: Metadata = {
  title: "Terms of Use - Spendli",
  description: "The simple rules for using Spendli.",
};

export default function TermsPage() {
  return (
    <PolicyPage
      title="Terms of Use"
      brief={TERMS_BRIEF}
      parts={TERMS}
      other={{ href: "/privacy", label: "Privacy Policy" }}
    />
  );
}
