import Link from "next/link";
import type { ReactNode } from "react";

import { Brand } from "@/components/brand";
import { ModeToggle } from "@/components/mode-toggle";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="flex items-center justify-between border-b px-4 py-2">
        <Link href="/" className="flex max-w-full min-w-0">
          <Brand />
        </Link>
        <ModeToggle />
      </header>
      {children}
    </>
  );
}
