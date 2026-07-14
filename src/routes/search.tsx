import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Search as SearchIcon } from "lucide-react";
import { PageTransition } from "@/components/PageTransition";

export const Route = createFileRoute("/search")({ component: SearchPage });

function SearchPage() {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  useEffect(() => {
    if (!q.trim()) return;
    const t = setTimeout(() => {
      nav({ to: "/documents", search: { q } as never });
    }, 400);
    return () => clearTimeout(t);
  }, [q, nav]);

  return (
    <PageTransition>
      <div className="max-w-2xl mx-auto pt-20 text-center">
        <SearchIcon className="w-12 h-12 text-primary mx-auto mb-4" />
        <h1 className="text-2xl font-bold mb-2">Search </h1>
        <p className="text-muted-foreground mb-6">Type a keyword and we'll filter your documents instantly.</p>
        <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search for anything…" className="h-14 text-lg" />
      </div>
    </PageTransition>
  );
}
