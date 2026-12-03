"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bot,
  Check,
  ChevronRight,
  CircleCheck,
  Clock,
  Columns3,
  Facebook,
  Globe,
  Instagram,
  Linkedin,
  ListFilter,
  Loader2,
  Mail,
  Pause,
  Play,
  Search,
  Send,
  Sparkles,
  X,
  Youtube,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ScoreBadge } from "@/components/score-badge";
import { useToast } from "@/components/providers";
import { useLeadsStore } from "@/lib/store";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Guided walkthrough: "End-to-End Client Acquisition System"
//
// Four steps (Find → Review → Reach out → Track) with clickable keyboard-
// accessible tabs, a live interactive local-data preview per step, footer
// navigation, session persistence, and a "Take the tour" auto-advance mode.
//
// All demo interactions run on local sample data only.
// Nothing is sent and nothing is saved (except the existing, explicit
// "Load sample workspace data" action, which seeds your own workspace).
// ---------------------------------------------------------------------------

const TOUR_DISMISSED_KEY = "nicheleads:acquisition-tour-dismissed";
const TOUR_STEP_KEY = "nicheleads:acquisition-tour-step";
const AUTO_ADVANCE_MS = 5500;

type StepId = "find" | "review" | "reach-out" | "track";

type Step = {
  id: StepId;
  label: string;
  title: string;
  bullets: [string, string, string];
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  primary: { href: string; label: string };
  secondary?: { href: string; label: string };
};

const STEPS: Step[] = [
  {
    id: "find",
    label: "Find",
    title: "Find qualified prospects",
    bullets: [
      "Search niche, location and company type across web + social sources.",
      "Only keep leads with a verifiable contact and source link.",
      "Every lead gets a 0–100 score and a “why it matched” reason.",
    ],
    icon: Search,
    primary: { href: "/search", label: "Open Lead Search" },
  },
  {
    id: "review",
    label: "Review",
    title: "Review and qualify in your CRM",
    bullets: [
      "Approve discovered leads before they enter your CRM.",
      "Move prospects across New → Contacted → Replied → Meeting Booked → Won.",
      "Notes, tags, follow-ups and full activity history per lead.",
    ],
    icon: Columns3,
    primary: { href: "/leads", label: "Open Leads CRM" },
    secondary: { href: "/pipeline", label: "Open Pipeline" },
  },
  {
    id: "reach-out",
    label: "Reach out",
    title: "Reach out with campaigns",
    bullets: [
      "Personalized templates with {{first_name}} and {{company}} merge fields.",
      "Day 0 → Day 3 → Day 7 sequence, auto-stops when a lead replies.",
      "Your own SMTP, daily caps, unsubscribe + suppression built in.",
    ],
    icon: Mail,
    primary: { href: "/campaigns", label: "Open Campaigns" },
  },
  {
    id: "track",
    label: "Track",
    title: "Track results, automate growth",
    bullets: [
      "Live metrics: leads found, emails sent, opens, replies.",
      "Score distribution shows pipeline quality at a glance.",
      "Autopilot re-runs searches daily or weekly to refill your funnel.",
    ],
    icon: BarChart3,
    primary: { href: "/analytics", label: "Open Analytics" },
    secondary: { href: "/autopilot", label: "Open Autopilot" },
  },
];

const PLATFORM_CHIPS: Array<{
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { label: "Exa AI", icon: Bot },
  { label: "LinkedIn", icon: Linkedin },
  { label: "YouTube", icon: Youtube },
  { label: "Instagram", icon: Instagram },
  { label: "Facebook", icon: Facebook },
  { label: "Reddit", icon: Globe },
  { label: "Tavily Web", icon: Globe },
];

// ---------------------------------------------------------------------------
// Local sample data (never leaves the browser; nothing is saved)
// ---------------------------------------------------------------------------

type SampleLead = {
  id: string;
  name: string;
  companyType: string;
  location: string;
  score: number;
  whyMatched: string[];
  verifiedEmail: boolean;
};

const FIND_RESULTS: SampleLead[] = [
  {
    id: "lead-1",
    name: "Sarah Chen",
    companyType: "Local brand",
    location: "Austin, US",
    score: 92,
    whyMatched: ["niche match", "location match", "verified email"],
    verifiedEmail: true,
  },
  {
    id: "lead-2",
    name: "Marco Rossi",
    companyType: "Creator",
    location: "Milan, IT",
    score: 85,
    whyMatched: ["niche match", "verified email"],
    verifiedEmail: true,
  },
  {
    id: "lead-3",
    name: "Bright Studio",
    companyType: "Agency",
    location: "London, UK",
    score: 78,
    whyMatched: ["niche match", "location match"],
    verifiedEmail: false,
  },
  {
    id: "lead-4",
    name: "Jade Patel",
    companyType: "Coach",
    location: "Toronto, CA",
    score: 71,
    whyMatched: ["niche match", "hiring signal"],
    verifiedEmail: true,
  },
  {
    id: "lead-5",
    name: "Northwind Fitness",
    companyType: "Local brand",
    location: "Denver, US",
    score: 64,
    whyMatched: ["location match", "hiring signal"],
    verifiedEmail: false,
  },
];

const RESULT_FILTERS = [
  { id: "all", label: "All results" },
  { id: "niche", label: "Niche match" },
  { id: "verified", label: "Verified email only" },
] as const;

type ResultFilter = (typeof RESULT_FILTERS)[number]["id"];

const KANBAN_COLUMNS = [
  "New",
  "Contacted",
  "Replied",
  "Meeting Booked",
  "Won",
] as const;

type KanbanCard = {
  id: string;
  name: string;
  companyType: string;
  score: number;
  column: number;
};

const KANBAN_SEED: KanbanCard[] = [
  { id: "k1", name: "Sarah Chen", companyType: "Local brand", score: 92, column: 0 },
  { id: "k2", name: "Bright Studio", companyType: "Agency", score: 78, column: 0 },
  { id: "k3", name: "Marco Rossi", companyType: "Creator", score: 85, column: 1 },
  { id: "k4", name: "Jade Patel", companyType: "Coach", score: 71, column: 2 },
  { id: "k5", name: "Northwind Fitness", companyType: "Local brand", score: 64, column: 3 },
  { id: "k6", name: "Atlas Video", companyType: "Agency", score: 88, column: 4 },
];

// ---------------------------------------------------------------------------
// Step 3 — reach out. Local sample data only; nothing is sent or saved.
// ---------------------------------------------------------------------------

const TEMPLATE_VARIABLES = ["{{first_name}}", "{{company}}"];

type Channel = "email" | "whatsapp" | "instagram";

const CHANNELS: Array<{
  id: Channel;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  hint: string;
}> = [
  { id: "email", label: "Email", icon: Mail, hint: "Sent automatically through your SMTP" },
  { id: "whatsapp", label: "WhatsApp", icon: MessageCircle, hint: "Ready to send. Copy or open the chat" },
  { id: "instagram", label: "Instagram", icon: Instagram, hint: "Ready to send. Copy or open the chat" },
];

type SampleLead = {
  id: string;
  firstName: string;
  company: string;
  niche: string;
  email: string;
  phone: string;
  instagram: string;
};

const SAMPLE_LEADS: SampleLead[] = [
  {
    id: "sarah",
    firstName: "Sarah",
    company: "Bright Studio",
    niche: "interior design",
    email: "sarah@brightstudio.example",
    phone: "15555550123",
    instagram: "brightstudio",
  },
  {
    id: "marco",
    firstName: "Marco",
    company: "Northwind Fitness",
    niche: "fitness coaching",
    email: "marco@northwindfitness.example",
    phone: "15555550187",
    instagram: "northwindfitness",
  },
  {
    id: "jade",
    firstName: "Jade",
    company: "Atlas Realty",
    niche: "real estate",
    email: "jade@atlasrealty.example",
    phone: "15555550154",
    instagram: "atlasrealty",
  },
];

const TONES = ["Friendly", "Professional", "Short"] as const;
type Tone = (typeof TONES)[number];

// Per-channel defaults. Raw text keeps merge fields; preview resolves them.
const EMAIL_SUBJECT_DEFAULT = "Quick idea for {{company}}";
const EMAIL_BODY_DEFAULT = `Hi {{first_name}},

I noticed {{company}} is growing its content. We help teams like yours ship polished videos faster.

Open to a quick 10-minute chat this week?

Best`;
const WA_DEFAULT = `Hey {{first_name}}! Saw {{company}}'s latest work — love it. Got a quick idea to help you get more clients. Open to a 5-min chat?`;
const IG_DEFAULT = `Hey {{first_name}} 👋 big fan of {{company}}. We help teams like yours ship polished videos faster. Open to a quick chat?`;

// Canned AI-writer variations per channel (no real API call; demo only).
const AI_POOLS: Record<Channel, string[]> = {
  email: [
    `Hi {{first_name}},

I was looking at {{company}} and noticed you're building a strong presence in {{niche}}. We help teams like yours ship polished videos faster.

Worth a quick 10-minute chat this week?

Best`,
    `Hi {{first_name}},

Teams in {{niche}} like {{company}} usually lose hours editing. We take that off your plate so you can focus on growing.

Open to a quick call?

Best`,
    `Hi {{first_name}},

Quick question — is {{company}} happy with your current video turnaround? We help {{niche}} brands publish faster without adding headcount.

Best`,
  ],
  whatsapp: [
    `Hey {{first_name}}, quick one — {{company}}'s {{niche}} content is great. We help teams like yours ship faster. Got 5 mins?`,
    `Hi {{first_name}}! Noticed {{company}} in {{niche}}. We can help you post more without extra work. Open to a chat?`,
    `Hey {{first_name}}, would {{company}} be open to faster video turnaround in {{niche}}? Happy to show a sample.`,
  ],
  instagram: [
    `Hey {{first_name}} 👋 love what {{company}} is doing in {{niche}}. We help teams ship polished videos faster. Open to a quick chat?`,
    `Hi {{first_name}}! Big fan of {{company}}. We can help {{niche}} brands post more, faster. Want a sample?`,
    `Hey {{first_name}}, quick idea for {{company}} 🎬 we help {{niche}} creators save hours on editing. Interested?`,
  ],
};

// Per-channel, per-step sequence messages (rendered with the selected lead).
const SEQUENCE: Record<Channel, [string, string, string]> = {
  email: [
    `Hi {{first_name}}, quick idea for {{company}}… (first message)`,
    `Hi {{first_name}}, just bumping this in case it slipped past your inbox.`,
    `Hi {{first_name}}, closing the loop — happy to share a sample tailored for {{company}}.`,
  ],
  whatsapp: [
    `Hey {{first_name}}, quick idea for {{company}}… (first message)`,
    `Hey {{first_name}}, just checking in on my last note!`,
    `Hey {{first_name}}, last one from me — happy to help whenever you're ready.`,
  ],
  instagram: [
    `Hey {{first_name}}, quick idea for {{company}}… (first message)`,
    `Hey {{first_name}}, just bumping this in case you missed it!`,
    `Hey {{first_name}}, last note — happy to help {{company}} whenever.`,
  ],
};

const SEQUENCE_STEPS = [
  { day: "Day 0", label: "First message", icon: Send },
  { day: "Day 3", label: "Follow-up", icon: Clock },
  { day: "Day 7", label: "Final follow-up", icon: Clock },
] as const;

const DAILY_CAP = 50;

// Mini activity list demo statuses.
const DEMO_ACTIVITY = [
  { id: "a1", name: "Bright Studio", detail: "First message", status: "Sent" },
  { id: "a2", name: "Northwind Fitness", detail: "Queued for Day 0", status: "Queued" },
  { id: "a3", name: "Atlas Realty", detail: "Replied to Day 0", status: "Replied" },
] as const;

const DEMO_STATUS_STYLES: Record<string, string> = {
  Queued: "border-gray-200 bg-gray-50 text-gray-600 dark:border-neutral-800 dark:bg-neutral-950 dark:text-gray-300",
  Sent: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-300",
  Replied: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300",
};

const SEND_CHECKLIST = [
  "Email sent via your SMTP",
  "WhatsApp message ready",
  "Instagram message ready",
] as const;

// Sent automatically through your SMTP. / Ready to send. Copy or open the chat.
const CHANNEL_SENDING_NOTE: Record<Channel, string> = {
  email: "Sent automatically through your SMTP",
  whatsapp: "Ready to send. Copy or open the chat",
  instagram: "Ready to send. Copy or open the chat",
};

const TRACK_METRICS = [
  { key: "leads", label: "Leads found", value: 1284 },
  { key: "sent", label: "Emails sent", value: 942 },
  { key: "opened", label: "Opens", value: 431 },
  { key: "replied", label: "Replies", value: 118 },
] as const;

const SCORE_BUCKETS = [
  { label: "0–39", count: 96 },
  { label: "40–59", count: 184 },
  { label: "60–79", count: 312 },
  { label: "80–100", count: 452 },
] as const;

// ---------------------------------------------------------------------------
// Small utilities
// ---------------------------------------------------------------------------

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduced;
}

function AnimatedCounter({ value, duration = 1100 }: { value: number; duration?: number }) {
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = React.useState(reduced ? value : 0);

  React.useEffect(() => {
    if (reduced) {
      setDisplay(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(value * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, reduced]);

  return <span className="tabular-nums">{display.toLocaleString()}</span>;
}

function renderTemplate(template: string, recipient: { firstName: string; company: string }): string {
  return template
    .replace(/\{\{\s*first_name\s*\}\}/gi, recipient.firstName)
    .replace(/\{\{\s*company\s*\}\}/gi, recipient.company);
}

// ---------------------------------------------------------------------------
// Step 1 preview — mini search + sample results + visible filter
// ---------------------------------------------------------------------------

function FindPreview() {
  const [niche, setNiche] = React.useState("fitness coaching");
  const [location, setLocation] = React.useState("United States");
  const [companyType, setCompanyType] = React.useState("all");
  const [phase, setPhase] = React.useState<"idle" | "loading" | "done">("idle");
  const [filter, setFilter] = React.useState<ResultFilter>("all");
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  const runDemoSearch = () => {
    setPhase("loading");
    setFilter("all");
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setPhase("done"), 700);
  };

  const results = React.useMemo(() => {
    let list = FIND_RESULTS;
    if (filter === "niche") list = list.filter((l) => l.whyMatched.includes("niche match"));
    if (filter === "verified") list = list.filter((l) => l.verifiedEmail);
    return list;
  }, [filter]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-gray-600 dark:text-gray-300">Niche</span>
          <Input
            value={niche}
            onChange={(e) => setNiche(e.target.value)}
            placeholder="e.g. fitness coaching"
            aria-label="Niche"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-gray-600 dark:text-gray-300">Location</span>
          <Input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="e.g. United States"
            aria-label="Location"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-gray-600 dark:text-gray-300">Company type</span>
          <Select value={companyType} onChange={(e) => setCompanyType(e.target.value)} aria-label="Company type">
            <option value="all">Any type</option>
            <option value="local_brand">Local brand</option>
            <option value="creator">Creator</option>
            <option value="coach">Coach</option>
            <option value="youtuber">YouTuber</option>
            <option value="agency">Agency</option>
          </Select>
        </label>
      </div>

      <Button
        type="button"
        size="sm"
        onClick={runDemoSearch}
        disabled={phase === "loading"}
        aria-busy={phase === "loading"}
      >
        {phase === "loading" ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
            Searching…
          </>
        ) : (
          <>
            <Search className="h-3.5 w-3.5" strokeWidth={1.5} />
            Run demo search
          </>
        )}
      </Button>

      <div aria-live="polite" className="sr-only">
        {phase === "loading" ? "Demo search running" : phase === "done" ? `${results.length} sample leads found` : ""}
      </div>

      {phase === "idle" && (
        <div className="flex min-h-[168px] items-center justify-center rounded-lg border border-dashed border-gray-200 text-sm text-gray-400 dark:border-neutral-800 dark:text-neutral-500">
          Press “Run demo search” to see sample leads. Nothing real is queried.
        </div>
      )}

      {phase === "loading" && (
        <div className="min-h-[168px] space-y-2" aria-hidden="true">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-11 animate-pulse rounded-lg bg-gray-100 dark:bg-neutral-800" />
          ))}
        </div>
      )}

      {phase === "done" && (
        <div className="min-h-[168px] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
              {results.length} sample {results.length === 1 ? "lead" : "leads"}
              <span className="ml-1.5 text-xs font-normal text-gray-400 dark:text-neutral-500">
                (demo data for “{niche || "any niche"}”{location ? ` in ${location}` : ""})
              </span>
            </p>
            <label className="flex items-center gap-2 text-xs font-medium text-gray-600 dark:text-gray-300">
              <ListFilter className="h-3.5 w-3.5 text-gray-400" strokeWidth={1.5} />
              <span className="sr-only">Filter results</span>
              <Select
                value={filter}
                onChange={(e) => setFilter(e.target.value as ResultFilter)}
                className="h-8 w-[150px]"
                aria-label="Filter results"
              >
                {RESULT_FILTERS.map((f) => (
                  <option key={f.id} value={f.id}>{f.label}</option>
                ))}
              </Select>
            </label>
          </div>

          <ul className="space-y-2">
            {results.map((lead) => (
              <li
                key={lead.id}
                className="rounded-lg border border-gray-200 bg-white px-3 py-2.5 dark:border-neutral-800 dark:bg-neutral-900"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-900 dark:text-gray-100">{lead.name}</p>
                    <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                      {lead.companyType} · {lead.location}
                    </p>
                  </div>
                  <span aria-label={`Score ${lead.score} of 100`}>
                    <ScoreBadge score={lead.score} />
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {lead.whyMatched.map((reason) => (
                    <span
                      key={reason}
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"
                    >
                      <Check className="h-3 w-3" strokeWidth={2} />
                      {reason}
                    </span>
                  ))}
                </div>
              </li>
            ))}
            {results.length === 0 && (
              <li className="rounded-lg border border-dashed border-gray-200 px-3 py-6 text-center text-sm text-gray-400 dark:border-neutral-800 dark:text-neutral-500">
                No sample leads match this filter. Clear it to see everything.
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 2 preview — mini Kanban (native drag + click + keyboard)
// ---------------------------------------------------------------------------

function KanbanPreview() {
  const [cards, setCards] = React.useState<KanbanCard[]>(KANBAN_SEED);
  const [draggingId, setDraggingId] = React.useState<string | null>(null);
  const [overColumn, setOverColumn] = React.useState<number | null>(null);
  const justDraggedRef = React.useRef(false);

  const moveCard = React.useCallback((id: string, column: number) => {
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, column } : c)));
  }, []);

  const onDragStart = (id: string) => (e: React.DragEvent) => {
    justDraggedRef.current = true;
    setDraggingId(id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", id);
  };

  const onDragEnd = () => {
    setDraggingId(null);
    setOverColumn(null);
  };

  const onDrop = (column: number) => (e: React.DragEvent) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain") || draggingId;
    if (id) moveCard(id, column);
    setDraggingId(null);
    setOverColumn(null);
  };

  return (
    <div className="space-y-2">
      <p className="text-xs text-gray-500 dark:text-gray-400" id="kanban-help">
        Drag a card between columns, or focus it and press <kbd className="rounded border border-gray-200 px-1 dark:border-neutral-700">Enter</kbd> /
        click to move it forward. Sample data only.
      </p>
      <div
        className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2 sm:grid sm:grid-cols-5 sm:overflow-visible"
        role="group"
        aria-label="CRM pipeline demo"
        aria-describedby="kanban-help"
      >
        {KANBAN_COLUMNS.map((column, columnIndex) => {
          const columnCards = cards.filter((c) => c.column === columnIndex);
          return (
            <div
              key={column}
              className={cn(
                "flex min-h-[168px] w-[180px] shrink-0 flex-col gap-2 rounded-lg border bg-gray-50/70 p-2 transition-colors duration-200 sm:w-auto dark:bg-neutral-950",
                overColumn === columnIndex && draggingId
                  ? "border-indigo-400 ring-2 ring-indigo-500/30"
                  : "border-gray-200 dark:border-neutral-800",
                "motion-reduce:transition-none"
              )}
              onDragOver={(e) => { e.preventDefault(); setOverColumn(columnIndex); }}
              onDragLeave={() => setOverColumn((c) => (c === columnIndex ? null : c))}
              onDrop={onDrop(columnIndex)}
            >
              <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {column}
                <span className="ml-1 tabular-nums text-gray-400 dark:text-neutral-500">{columnCards.length}</span>
              </p>
              {columnCards.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  draggable
                  onDragStart={onDragStart(card.id)}
                  onDragEnd={onDragEnd}
                  onClick={() => {
                    // Ignore the click that may follow a native drag.
                    if (justDraggedRef.current) { justDraggedRef.current = false; return; }
                    moveCard(card.id, (card.column + 1) % KANBAN_COLUMNS.length);
                  }}
                  aria-label={`${card.name}, ${KANBAN_COLUMNS[card.column]}. Move to ${KANBAN_COLUMNS[(card.column + 1) % KANBAN_COLUMNS.length]}`}
                  className={cn(
                    "cursor-grab rounded-lg border border-gray-200 bg-white p-2.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-indigo-800 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
                    draggingId === card.id && "opacity-50"
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-gray-900 dark:text-gray-100">{card.name}</span>
                    <ScoreBadge score={card.score} />
                  </span>
                  <span className="mt-1 block truncate text-[11px] text-gray-500 dark:text-gray-400">{card.companyType}</span>
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 3 preview — mini composer + live preview + follow-up timeline + test
// ---------------------------------------------------------------------------

function ReachOutPreview() {
  const [subject, setSubject] = React.useState("Quick idea for {{company}}");
  const [template, setTemplate] = React.useState(DEFAULT_TEMPLATE);
  const [testState, setTestState] = React.useState<"idle" | "sending" | "sent">("idle");
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  const renderedBody = renderTemplate(template, SAMPLE_RECIPIENT);
  const renderedSubject = renderTemplate(subject, SAMPLE_RECIPIENT);

  const insertVariable = (variable: string) => {
    setTemplate((prev) => (prev.length && !/\s$/.test(prev) ? `${prev} ${variable}` : `${prev}${variable}`));
  };

  const sendTestEmail = () => {
    setTestState("sending");
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setTestState("sent"), 600);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Composer */}
        <div className="space-y-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-gray-600 dark:text-gray-300">Subject</span>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Subject" />
          </label>
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-gray-600 dark:text-gray-300">Body template</span>
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATE_VARIABLES.map((variable) => (
                <button
                  key={variable}
                  type="button"
                  onClick={() => insertVariable(variable)}
                  className="rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 font-mono text-[11px] text-gray-600 transition-colors duration-200 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:border-neutral-800 dark:bg-neutral-950 dark:text-gray-300 dark:hover:border-indigo-800 dark:hover:bg-indigo-950/30 dark:hover:text-indigo-300"
                >
                  + {variable}
                </button>
              ))}
            </div>
            <textarea
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              rows={7}
              aria-label="Email body template"
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-gray-100"
            />
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={sendTestEmail}
            disabled={testState === "sending"}
            aria-busy={testState === "sending"}
          >
            {testState === "sending" ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                Sending…
              </>
            ) : testState === "sent" ? (
              <>
                <CircleCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
                Test email sent (demo)
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                Send test email
              </>
            )}
          </Button>
          <p aria-live="polite" className="sr-only">
            {testState === "sent" ? "Test email sent. This is a local demo; no real email was delivered." : ""}
          </p>
          {testState === "sent" && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
              Success! Nothing was actually sent in this demo — no email leaves your browser.
            </p>
          )}
        </div>

        {/* Live preview */}
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-gray-600 dark:text-gray-300">
            Live preview · sample recipient {SAMPLE_RECIPIENT.firstName} at {SAMPLE_RECIPIENT.company}
          </span>
          <div className="rounded-lg border border-gray-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
            <div className="border-b border-gray-100 px-3 py-2 dark:border-neutral-800">
              <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                To: {SAMPLE_RECIPIENT.firstName.toLowerCase()}@example.com
              </p>
              <p className="truncate text-sm font-semibold text-gray-900 dark:text-gray-100">{renderedSubject}</p>
            </div>
            <pre className="max-h-[180px] overflow-auto whitespace-pre-wrap px-3 py-2 font-sans text-sm leading-relaxed text-gray-700 dark:text-gray-300">
              {renderedBody}
            </pre>
          </div>
        </div>
      </div>

      {/* Follow-up timeline */}
      <div className="rounded-lg border border-gray-200 bg-gray-50/70 p-3 dark:border-neutral-800 dark:bg-neutral-950">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Sequence timeline
        </p>
        <ol className="flex flex-wrap items-center gap-2 sm:flex-nowrap" aria-label="Follow-up timeline">
          {FOLLOW_UPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <React.Fragment key={step.day}>
                <li className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 dark:border-neutral-800 dark:bg-neutral-900">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-300">
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold text-gray-900 dark:text-gray-100">{step.day}</span>
                    <span className="block truncate text-[11px] text-gray-500 dark:text-gray-400">{step.label}</span>
                  </span>
                </li>
                {index < FOLLOW_UPS.length - 1 && (
                  <ChevronRight className="h-4 w-4 shrink-0 text-gray-300 dark:text-neutral-600" aria-hidden="true" />
                )}
              </React.Fragment>
            );
          })}
        </ol>
        <p className="mt-2 text-[11px] text-gray-500 dark:text-gray-400">
          Follow-ups skip anyone who replied; unsubscribed or bounced contacts are never re-contacted.
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 4 preview — animated counters + score distribution
// ---------------------------------------------------------------------------

function TrackPreview() {
  const maxBucket = Math.max(...SCORE_BUCKETS.map((b) => b.count));
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="rounded-lg border border-gray-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Sample analytics
        </p>
        <div className="grid grid-cols-2 gap-2">
          {TRACK_METRICS.map((metric) => (
            <div key={metric.key} className="rounded-lg border border-gray-100 bg-gray-50/70 px-3 py-2.5 dark:border-neutral-800 dark:bg-neutral-950">
              <p className="text-xl font-semibold text-gray-900 dark:text-gray-100">
                <AnimatedCounter value={metric.value} />
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{metric.label}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-gray-400 dark:text-neutral-500">Sample numbers. Your live analytics come from your own data.</p>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Score distribution
        </p>
        <div className="space-y-2.5" role="img" aria-label={`Score distribution: ${SCORE_BUCKETS.map((b) => `${b.label}: ${b.count}`).join(", ")}`}>
          {SCORE_BUCKETS.map((bucket) => (
            <div key={bucket.label} className="flex items-center gap-2">
              <span className="w-12 shrink-0 text-right text-[11px] tabular-nums text-gray-500 dark:text-gray-400">{bucket.label}</span>
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-gray-100 dark:bg-neutral-800">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-[width] duration-500 ease-out motion-reduce:transition-none dark:bg-indigo-500"
                  style={{ width: `${Math.max(4, Math.round((bucket.count / maxBucket) * 100))}%` }}
                />
              </div>
              <span className="w-10 shrink-0 text-right text-[11px] font-semibold tabular-nums text-gray-900 dark:text-gray-100">{bucket.count}</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-gray-400 dark:text-neutral-500">Higher score = better fit. Hot leads (80+) surface first.</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function ClientAcquisitionTour({
  hasLeads,
  openOverride,
  onCloseOverride,
}: {
  hasLeads: boolean;
  openOverride?: boolean;
  onCloseOverride?: () => void;
}) {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { workspaceId } = useLeadsStore();

  const [dismissed, setDismissed] = React.useState(true);
  const [activeStep, setActiveStep] = React.useState(0);
  const [autoPlay, setAutoPlay] = React.useState(false);
  const tabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const touchStartX = React.useRef<number | null>(null);

  const stepSessionKey = `${TOUR_STEP_KEY}:${workspaceId}`;
  const dismissedKey = `${TOUR_DISMISSED_KEY}:${workspaceId}`;

  // Restore dismissed state (localStorage) + last step (sessionStorage).
  React.useEffect(() => {
    try {
      setDismissed(localStorage.getItem(dismissedKey) === "true");
    } catch {
      setDismissed(false);
    }
    try {
      const saved = Number(sessionStorage.getItem(stepSessionKey));
      if (Number.isInteger(saved) && saved >= 0 && saved < STEPS.length) setActiveStep(saved);
    } catch {}
  }, [dismissedKey, stepSessionKey]);

  // Remember last viewed step during the session.
  React.useEffect(() => {
    try { sessionStorage.setItem(stepSessionKey, String(activeStep)); } catch {}
  }, [activeStep, stepSessionKey]);

  const seedMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/demo/seed", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { leadsInserted?: number; error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to load demo data");
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries();
      notify(data.leadsInserted ? `Loaded ${data.leadsInserted} sample leads & campaign` : "Workspace already has leads");
    },
    onError: (err) => {
      notify(err instanceof Error ? err.message : "Could not load demo data", "error");
    },
  });

  const handleDismiss = () => {
    setDismissed(true);
    setAutoPlay(false);
    onCloseOverride?.();
    try { localStorage.setItem(dismissedKey, "true"); } catch {}
  };

  const goToStep = React.useCallback((index: number, focusTab = false) => {
    const next = Math.max(0, Math.min(STEPS.length - 1, index));
    setActiveStep(next);
    if (focusTab) {
      requestAnimationFrame(() => tabRefs.current[next]?.focus());
    }
  }, []);

  // "Take the tour" auto-advance through the 4 steps.
  React.useEffect(() => {
    if (!autoPlay) return;
    if (activeStep >= STEPS.length - 1) { setAutoPlay(false); return; }
    const timer = setTimeout(() => goToStep(activeStep + 1), AUTO_ADVANCE_MS);
    return () => clearTimeout(timer);
  }, [autoPlay, activeStep, goToStep]);

  const visible = openOverride || !dismissed;
  if (!visible) return null;

  const step = STEPS[activeStep];
  const isFirst = activeStep === 0;
  const isLast = activeStep === STEPS.length - 1;
  const StepIcon = step.icon;
  const panelId = `tour-panel-${step.id}`;
  const tabId = `tour-tab-${step.id}`;

  // Keyboard navigation for the tablist (roving tabindex).
  const onTabKeyDown = (event: React.KeyboardEvent, index: number) => {
    let next: number | null = null;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        next = (index + 1) % STEPS.length;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        next = (index - 1 + STEPS.length) % STEPS.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = STEPS.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setAutoPlay(false);
    goToStep(next, true);
  };

  // Swipe support on the active panel (mobile).
  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 56) return;
    setAutoPlay(false);
    if (delta < 0) goToStep(activeStep + 1);
    else goToStep(activeStep - 1);
  };

  return (
    <section
      aria-label="End-to-End Client Acquisition System walkthrough"
      className="mx-auto w-full max-w-[1100px] rounded-[10px] border border-gray-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-neutral-900"
    >
      <style>{`
        .nl-tour-panel { animation: nlTourIn 220ms ease-out both; }
        @keyframes nlTourIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
        @media (prefers-reduced-motion: reduce) { .nl-tour-panel { animation: none; } }
      `}</style>

      {/* ------------------------------ Header ------------------------------ */}
      <header className="flex flex-wrap items-start justify-between gap-4 px-5 pt-5 pb-4 sm:px-6">
        <div className="min-w-0 space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300">
            <Sparkles className="h-3 w-3" strokeWidth={1.5} />
            Client Acquisition System
          </span>
          <h2 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">
            Find, verify, reach out, and convert clients automatically
          </h2>
          <p className="max-w-2xl text-sm text-gray-500 dark:text-gray-400">
            A 4-step tour of how NicheLeads works. Everything below is interactive — sample data only.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!hasLeads && (
            <Button
              size="sm"
              variant="outline"
              disabled={seedMutation.isPending}
              onClick={() => seedMutation.mutate()}
            >
              {seedMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />}
              Load sample workspace data
            </Button>
          )}
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close system guide"
            title="Close"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 transition-colors duration-200 hover:bg-gray-100 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 active:bg-gray-200 disabled:opacity-50 dark:hover:bg-neutral-800 dark:hover:text-gray-200 dark:active:bg-neutral-700"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
      </header>

      {/* --------------------------- Horizontal stepper --------------------------- */}
      <div className="px-5 sm:px-6">
        <div className="flex items-center justify-between gap-4 pb-1">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400" aria-live="polite">
            Step <span className="tabular-nums text-gray-900 dark:text-gray-100">{activeStep + 1}</span> of {STEPS.length}
          </p>
          <Button
            type="button"
            size="sm"
            variant={autoPlay ? "default" : "outline"}
            onClick={() => {
              if (!autoPlay && isLast) goToStep(0);
              setAutoPlay((v) => !v);
            }}
            aria-pressed={autoPlay}
          >
            {autoPlay ? (
              <>
                <Pause className="h-3.5 w-3.5" strokeWidth={1.5} />
                Stop tour
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" strokeWidth={1.5} />
                Take the tour
              </>
            )}
          </Button>
        </div>

        {/* progress bar */}
        <div
          className="h-1 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-neutral-800"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={activeStep + 1}
          aria-label="Tour progress"
        >
          <div
            className="h-full rounded-full bg-indigo-600 transition-[width] duration-200 ease-out motion-reduce:transition-none dark:bg-indigo-500"
            style={{ width: `${((activeStep + 1) / STEPS.length) * 100}%` }}
          />
        </div>

        <div
          role="tablist"
          aria-label="Walkthrough steps"
          aria-orientation="horizontal"
          className="mt-4 flex gap-2 overflow-x-auto pb-2 sm:grid sm:grid-cols-4 sm:overflow-visible"
        >
          {STEPS.map((s, index) => {
            const Icon = s.icon;
            const active = index === activeStep;
            const completed = index < activeStep;
            return (
              <button
                key={s.id}
                ref={(el) => { tabRefs.current[index] = el; }}
                type="button"
                role="tab"
                id={`tour-tab-${s.id}`}
                aria-selected={active}
                aria-controls={`tour-panel-${s.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => { setAutoPlay(false); goToStep(index); }}
                onKeyDown={(e) => onTabKeyDown(e, index)}
                className={cn(
                  "group flex min-w-[140px] flex-1 items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1 active:scale-[0.98] disabled:opacity-50 sm:min-w-0 motion-reduce:transition-none motion-reduce:active:scale-100",
                  active
                    ? "border-indigo-600 bg-indigo-50 shadow-sm dark:border-indigo-500 dark:bg-indigo-950/30"
                    : "border-gray-200 bg-white hover:border-indigo-300 hover:bg-gray-50 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-indigo-800 dark:hover:bg-neutral-800/60"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors duration-200",
                    active
                      ? "border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500"
                      : completed
                        ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"
                        : "border-gray-200 bg-gray-50 text-gray-500 group-hover:border-indigo-300 dark:border-neutral-700 dark:bg-neutral-950 dark:text-gray-400"
                  )}
                >
                  {completed && !active ? <Check className="h-4 w-4" strokeWidth={2} /> : index + 1}
                </span>
                <span className="min-w-0">
                  <span className={cn("block truncate text-sm font-semibold", active ? "text-indigo-700 dark:text-indigo-300" : "text-gray-900 dark:text-gray-100")}>
                    {s.label}
                  </span>
                  <span className="hidden truncate text-[11px] text-gray-500 sm:block dark:text-gray-400">
                    {s.title}
                  </span>
                </span>
                <Icon className={cn("ml-auto hidden h-4 w-4 shrink-0 sm:block", active ? "text-indigo-500 dark:text-indigo-400" : "text-gray-300 dark:text-neutral-600")} strokeWidth={1.5} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>

      {/* ------------------------------ Active step panel ------------------------------ */}
      <div
        key={step.id}
        id={panelId}
        role="tabpanel"
        aria-labelledby={tabId}
        tabIndex={0}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        className="nl-tour-panel mx-5 my-5 rounded-lg border border-gray-200 bg-gray-50/50 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 sm:p-6 dark:border-neutral-800 dark:bg-neutral-950/40"
      >
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          {/* Left: title + bullets + primary action */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-300">
                <StepIcon className="h-5 w-5" strokeWidth={1.5} />
              </span>
              <h3 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-100">{step.title}</h3>
            </div>

            <ul className="space-y-2.5">
              {step.bullets.map((bullet) => (
                <li key={bullet} className="flex items-start gap-2.5 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
                  <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500 dark:text-indigo-400" strokeWidth={1.5} aria-hidden="true" />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Link href={step.primary.href}>
                <Button size="sm" className="min-h-[44px] sm:min-h-0">
                  {step.primary.label}
                  <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                </Button>
              </Link>
              {step.secondary && (
                <Link href={step.secondary.href}>
                  <Button size="sm" variant="secondary" className="min-h-[44px] sm:min-h-0">
                    {step.secondary.label}
                  </Button>
                </Link>
              )}
            </div>
          </div>

          {/* Right: live interactive preview (local sample data only) */}
          <div className="min-w-0">
            {step.id === "find" && <FindPreview />}
            {step.id === "review" && <KanbanPreview />}
            {step.id === "reach-out" && <ReachOutPreview />}
            {step.id === "track" && <TrackPreview />}
          </div>
        </div>
      </div>

      {/* ------------------------------ Footer ------------------------------ */}
      <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-gray-100 px-5 py-4 dark:border-neutral-800 sm:px-6">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => { setAutoPlay(false); goToStep(activeStep - 1); }}
            disabled={isFirst}
            className="min-h-[44px] sm:min-h-0"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            Back
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => { setAutoPlay(false); goToStep(activeStep + 1); }}
            disabled={isLast}
            className="min-h-[44px] sm:min-h-0"
          >
            Next step
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          </Button>
          <button
            type="button"
            onClick={handleDismiss}
            className="ml-1 rounded-md px-2 py-1.5 text-sm font-medium text-gray-500 underline-offset-2 transition-colors duration-200 hover:text-gray-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 active:text-gray-700 disabled:opacity-50 dark:text-gray-400 dark:hover:text-gray-100 dark:active:text-gray-200"
          >
            Skip tour
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" aria-label="Supported platforms">
          {PLATFORM_CHIPS.map((chip) => {
            const Icon = chip.icon;
            return (
              <span
                key={chip.label}
                className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600 dark:border-neutral-800 dark:bg-neutral-950 dark:text-gray-300"
              >
                <Icon className="h-3.5 w-3.5 text-gray-400 dark:text-neutral-500" strokeWidth={1.5} aria-hidden="true" />
                {chip.label}
              </span>
            );
          })}
        </div>
      </footer>
    </section>
  );
}
