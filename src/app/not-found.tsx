import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F4F6F8] px-6 text-center text-[#000000]">
      <h1 className="text-2xl font-medium">Page not found</h1>
      <p className="mt-2 text-sm text-[#000000]/75">
        This page does not exist, or it has moved.
      </p>
      <Link href="/" className={buttonVariants({ className: "mt-6" })}>
        Open Spendli
      </Link>
    </main>
  );
}
