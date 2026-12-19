"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";

const SEARCH_DEBOUNCE_MS = 300;

function searchHref(query: string) {
  return query ? `/search?q=${encodeURIComponent(query)}` : "/search";
}

export function SearchInput({
  className,
  placeholder = "Search all files and folders",
  showSubmit = false,
  onSubmit,
}: {
  className?: string;
  placeholder?: string;
  showSubmit?: boolean;
  onSubmit?: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingWritesRef = useRef<string[]>([]);
  const onSubmitRef = useRef(onSubmit);
  const urlQuery = pathname === "/search" ? (searchParams.get("q") ?? "") : "";
  const [value, setValue] = useState(urlQuery);

  useEffect(() => {
    onSubmitRef.current = onSubmit;
  }, [onSubmit]);

  useEffect(() => {
    const pending = pendingWritesRef.current;

    if (pending[0] === urlQuery) {
      pending.shift();
      return;
    }

    pendingWritesRef.current = [];
    setValue(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    const query = value.trim();

    if (pathname === "/search") {
      if (query === urlQuery.trim()) return;
    } else if (!query) {
      return;
    }

    const timer = window.setTimeout(() => {
      const href = searchHref(query);

      pendingWritesRef.current.push(query);
      if (pathname === "/search") {
        router.replace(href, { scroll: false });
      } else {
        router.push(href);
      }
      onSubmitRef.current?.();
    }, SEARCH_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [pathname, router, urlQuery, value]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = value.trim();

    if (!query && pathname !== "/search") return;

    const href = searchHref(query);

    setValue(query);
    pendingWritesRef.current.push(query);
    if (pathname === "/search") {
      router.replace(href, { scroll: false });
    } else {
      router.push(href);
    }
    onSubmit?.();
  }

  function clear() {
    setValue("");
    if (pathname === "/search") {
      pendingWritesRef.current.push("");
      router.replace("/search", { scroll: false });
    }
  }

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className={cn("flex flex-wrap items-center gap-2", className)}
    >
      <InputGroup className={cn("bg-background", showSubmit && "max-w-md")}>
        <InputGroupAddon>
          <SearchIcon />
        </InputGroupAddon>
        <InputGroupInput
          ref={inputRef}
          name="q"
          type="search"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          maxLength={255}
          autoComplete="off"
          enterKeyHint="search"
          className="[&::-webkit-search-cancel-button]:hidden"
        />
        {value ? (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              aria-label="Clear search"
              onClick={clear}
            >
              <XIcon />
            </InputGroupButton>
          </InputGroupAddon>
        ) : null}
      </InputGroup>
      {showSubmit ? <Button type="submit">Search</Button> : null}
    </form>
  );
}
