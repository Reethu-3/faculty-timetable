import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password — Faculty Timetable Allocator" },
      { name: "description", content: "Choose a new password for your Faculty Timetable Allocator account." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Set a new password — Faculty Timetable Allocator" },
      { property: "og:description", content: "Choose a new password for your Faculty Timetable Allocator account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState<"checking" | "yes" | "no">("checking");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const fromLink = window.location.hash.includes("type=recovery");
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (fromLink && session)) setReady("yes");
    });
    void supabase.auth.getSession().then(({ data: s }) => {
      setReady((r) => (r === "yes" ? r : s.session && fromLink ? "yes" : fromLink ? "checking" : "no"));
    });
    const t = setTimeout(() => setReady((r) => (r === "checking" ? "no" : r)), 6000);
    return () => {
      clearTimeout(t);
      data.subscription.unsubscribe();
    };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Password updated.");
    void navigate({ to: "/dashboard" });
  }

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <header className="mx-auto w-full max-w-6xl px-5 py-5">
        <Link to="/" aria-label="Faculty Timetable Allocator home">
          <Brand />
        </Link>
      </header>
      <main className="flex flex-1 items-start justify-center px-5 pt-10">
        <div className="w-full max-w-sm rounded-xl border bg-card p-6 shadow-sm">
          <h1 className="text-2xl font-semibold">Set a new password</h1>
          {ready === "checking" && <p className="mt-3 text-sm text-muted-foreground">Checking your link…</p>}
          {ready === "no" && (
            <>
              <p className="mt-3 text-sm text-muted-foreground">
                This link is no longer valid. Request a new one from the sign-in page.
              </p>
              <Button asChild variant="outline" className="mt-5 w-full">
                <Link to="/auth">Back to sign in</Link>
              </Button>
            </>
          )}
          {ready === "yes" && (
            <form onSubmit={submit} className="mt-5 grid gap-4">
              <div className="grid gap-1.5">
                <Label htmlFor="new-password">New password</Label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={busy}>
                {busy && <Loader2 className="animate-spin" />}
                Save password
              </Button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
