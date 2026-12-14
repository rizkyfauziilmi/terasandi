import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-sm font-medium text-muted-foreground">404</p>
      <h1 className="font-heading text-2xl leading-snug font-semibold">
        Page not found
      </h1>
      <p className="max-w-sm text-sm text-balance text-muted-foreground">
        This page does not exist, or you do not have access to it.
      </p>
      <Button
        variant="outline"
        size="sm"
        nativeButton={false}
        render={<Link href="/" />}
      >
        Back to My drive
      </Button>
    </main>
  );
}
