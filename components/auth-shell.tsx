import * as React from "react";
import Link from "next/link";
import { Check, Sparkles } from "lucide-react";

const HIGHLIGHTS = [
  "Scored leads from LinkedIn, YouTube, Reddit, and the open web",
  "Verified emails and WhatsApp numbers, ready to contact",
  "Pipeline, campaigns, and analytics in one workspace",
];

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh bg-background">
      <aside className="relative hidden w-[46%] max-w-[620px] flex-col justify-between overflow-hidden border-r border-border bg-sidebar p-10 lg:flex">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.55]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 18% 12%, color-mix(in oklab, var(--brand) 14%, transparent), transparent 42%), radial-gradient(circle at 82% 78%, color-mix(in oklab, var(--brand) 9%, transparent), transparent 45%)",
          }}
        />

        <div className="relative">
          <Link href="/" className="inline-flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-[13px] font-bold text-primary-foreground">
              N
            </span>
            <span className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">
              NicheLeads
            </span>
          </Link>
        </div>

        <div className="relative max-w-md space-y-7">
          <div className="space-y-3">
            <h1 className="text-[30px] font-semibold leading-[1.15] tracking-[-0.03em] text-foreground">
              Find the clients who are already looking for you.
            </h1>
            <p className="text-[13px] leading-6 text-muted-foreground">
              NicheLeads turns niche signals across the web into a clean,
              contactable list — so you can spend your time on conversations,
              not tabs.
            </p>
          </div>

          <ul className="space-y-2.5">
            {HIGHLIGHTS.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 text-[12.5px] leading-5 text-muted-foreground"
              >
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
                  <Check className="h-2.5 w-2.5" strokeWidth={2.5} />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-[11px] text-muted-foreground/70">
          Built for agencies, consultants, and creators who sell their craft.
        </p>
      </aside>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-[380px] space-y-6">{children}</div>
      </main>
    </div>
  );
}
