"use client";

import { FormEvent, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function SearchForm({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [isPending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = username.trim();
    if (!value) return;

    startTransition(() => {
      router.push(`/user/${encodeURIComponent(value)}`);
    });
  }

  return (
    <form
      onSubmit={onSubmit}
      className={compact ? "flex w-full gap-2" : "flex w-full flex-col gap-3 sm:flex-row"}
    >
      <Input
        value={username}
        onChange={(event) => setUsername(event.target.value)}
        placeholder="GitHub username"
        className="font-mono"
        aria-label="GitHub username"
      />
      <Button type="submit" disabled={isPending} className="shrink-0 gap-2">
        <Search className="h-4 w-4" aria-hidden="true" />
        Scan
      </Button>
    </form>
  );
}
