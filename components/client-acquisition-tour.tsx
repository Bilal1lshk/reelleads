"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CircleCheck,
  Clock,
  Columns3,
  Instagram,
  ListFilter,
  Mail,
  MessageCircle,
  Search,
  Send,
  X,
  PenLine,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ScoreBadge } from "@/components/score-badge";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Four-step walkthrough with interactive previews using local sample data.
// ---------------------------------------------------------------------------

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
    title: "Find qualified leads",
    bullets: [
      "Search by niche, location, and company type.",
      "Check contact details and source links before reaching out.",
      "Compare fit scores and matching signals.",
    ],
    icon: Search,
    primary: { href: "/search", label: "Open Lead Search" },
  },
  {
    id: "review",
    label: "Review",
    title: "Review and qualify",
    bullets: [
      "Approve leads before adding them to your pipeline.",
      "Move prospects from new to won as conversations progress.",
      "Keep notes and follow-ups with each lead.",
    ],
    icon: Columns3,
    primary: { href: "/leads", label: "Open Leads CRM" },
    secondary: { href: "/pipeline", label: "Open Pipeline" },
  },
  {
    id: "reach-out",
    label: "Reach out",
    title: "Write a personal message",
    bullets: [
      "Choose a lead and tailor a message to their business.",
      "Preview how first-name and company fields appear.",
      "See a sample follow-up schedule.",
    ],
    icon: Mail,
    primary: { href: "/campaigns", label: "Open Campaigns" },
  },
  {
    id: "track",
    label: "Track",
    title: "Track your results",
    bullets: [
      "Review leads found, emails sent, opens, and replies.",
      "Compare lead scores to understand pipeline quality.",
      "Use the metrics to decide what to improve next.",
    ],
    icon: BarChart3,
    primary: { href: "/analytics", label: "Open Analytics" },
    secondary: { href: "/autopilot", label: "Open Autopilot" },
  },
];

// ---------------------------------------------------------------------------
// Local sample data (never leaves the browser; nothing is saved)
// ---------------------------------------------------------------------------

type SampleLead = {
  id: string;
  name: string;
  companyType: string;
  companyTypeKey: string;
  location: string;
  niche: string;
  score: number;
  verifiedEmail: boolean;
};

const FIND_RESULTS: SampleLead[] = [
  {
    id: "lead-1",
    name: "Sarah Chen",
    companyType: "Local brand",
    companyTypeKey: "local_brand",
    location: "Austin, US",
    niche: "fitness coaching",
    score: 92,
    verifiedEmail: true,
  },
  {
    id: "lead-2",
    name: "Marco Rossi",
    companyType: "Creator",
    companyTypeKey: "creator",
    location: "Boston, US",
    niche: "fitness coaching",
    score: 85,
    verifiedEmail: true,
  },
  {
    id: "lead-3",
    name: "Bright Studio",
    companyType: "Agency",
    companyTypeKey: "agency",
    location: "London, UK",
    niche: "video production",
    score: 78,
    verifiedEmail: false,
  },
  {
    id: "lead-4",
    name: "Jade Patel",
    companyType: "Coach",
    companyTypeKey: "coach",
    location: "San Diego, US",
    niche: "fitness coaching",
    score: 71,
    verifiedEmail: true,
  },
  {
    id: "lead-5",
    name: "Northwind Fitness",
    companyType: "Local brand",
    companyTypeKey: "local_brand",
    location: "Denver, US",
    niche: "fitness coaching",
    score: 64,
    verifiedEmail: false,
  },
  {
    id: "lead-6",
    name: "Marcus Lee",
    companyType: "YouTube creator",
    companyTypeKey: "youtuber",
    location: "Seattle, US",
    niche: "fitness coaching",
    score: 88,
    verifiedEmail: false,
  },
  {
    id: "lead-7",
    name: "Atlas Video",
    companyType: "Agency",
    companyTypeKey: "agency",
    location: "Austin, US",
    niche: "fitness coaching",
    score: 84,
    verifiedEmail: true,
  },
];

const RESULT_FILTERS = [
  { id: "all", label: "All results" },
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

const TEMPLATE_VARIABLES = [
  { label: "First name", value: "{{first_name}}" },
  { label: "Company", value: "{{company}}" },
];

type Channel = "email" | "whatsapp" | "instagram";

const CHANNELS: Array<{
  id: Channel;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: "email", label: "Email", icon: Mail },
  { id: "whatsapp", label: "WhatsApp", icon: MessageCircle },
  { id: "instagram", label: "Instagram", icon: Instagram },
];

type OutreachLead = {
  id: string;
  firstName: string;
  company: string;
  niche: string;
  email: string;
};

const SAMPLE_LEADS: OutreachLead[] = [
  {
    id: "sarah",
    firstName: "Sarah",
    company: "Bright Studio",
    niche: "interior design",
    email: "sarah@brightstudio.example",
  },
  {
    id: "marco",
    firstName: "Marco",
    company: "Northwind Fitness",
    niche: "fitness coaching",
    email: "marco@northwindfitness.example",
  },
  {
    id: "jade",
    firstName: "Jade",
    company: "Atlas Realty",
    niche: "real estate",
    email: "jade@atlasrealty.example",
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
const WA_DEFAULT = `Hi {{first_name}}, I saw {{company}}'s latest work and had an idea to help you reach more clients. Open to a quick chat?`;
const IG_DEFAULT = `Hi {{first_name}}, I like what {{company}} is doing. We help teams publish polished videos faster. Open to a quick chat?`;

// Sample message suggestions; no external service is called.
const MESSAGE_SUGGESTIONS: Record<Channel, string[]> = {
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

Quick question: is {{company}} happy with its current video turnaround? We help {{niche}} brands publish faster without adding headcount.

Best`,
  ],
  whatsapp: [
    `Hi {{first_name}}, {{company}}'s {{niche}} content stood out to me. We help teams publish faster. Open to a quick chat?`,
    `Hi {{first_name}}! Noticed {{company}} in {{niche}}. We can help you post more without extra work. Open to a chat?`,
    `Hi {{first_name}}, would {{company}} be open to faster video turnaround in {{niche}}? I can share a sample.`,
  ],
  instagram: [
    `Hi {{first_name}}, I like what {{company}} is doing in {{niche}}. We help teams publish polished videos faster. Open to a quick chat?`,
    `Hi {{first_name}}! Big fan of {{company}}. We can help {{niche}} brands post more, faster. Want a sample?`,
    `Hi {{first_name}}, I have an idea to help {{company}} save time editing {{niche}} videos. Interested?`,
  ],
};

// Per-channel, per-step sequence messages (rendered with the selected lead).
const SEQUENCE: Record<Channel, [string, string, string]> = {
  email: [
    `Hi {{first_name}}, quick idea for {{company}}… (first message)`,
    `Hi {{first_name}}, just bumping this in case it slipped past your inbox.`,
    `Hi {{first_name}}, happy to share a sample tailored for {{company}} if useful.`,
  ],
  whatsapp: [
    `Hey {{first_name}}, quick idea for {{company}}… (first message)`,
    `Hey {{first_name}}, just checking in on my last note!`,
    `Hi {{first_name}}, this is my last note. Reach out if you need help.`,
  ],
  instagram: [
    `Hey {{first_name}}, quick idea for {{company}}… (first message)`,
    `Hey {{first_name}}, just bumping this in case you missed it!`,
    `Hi {{first_name}}, this is my last note. Reach out if you need help with {{company}}.`,
  ],
};

const SEQUENCE_STEPS = [
  { day: "Day 0", label: "First message", icon: Send },
  { day: "Day 3", label: "Follow-up", icon: Clock },
  { day: "Day 7", label: "Final follow-up", icon: Clock },
] as const;

const TRACK_METRICS = [
  { key: "leads", label: "Leads found", value: 1284 },
  { key: "sent", label: "Emails sent", value: 942 },
  { key: "opened", label: "Opens", value: 431 },
  { key: "replied", label: "Replies", value: 118 },
] as const;

const SCORE_BUCKETS = [
  { label: "0–39", count: 172 },
  { label: "40–59", count: 368 },
  { label: "60–79", count: 491 },
  { label: "80–100", count: 253 },
] as const;

function renderTemplate(
  template: string,
  recipient: { firstName: string; company: string; niche?: string }
): string {
  return template
    .replace(/\{\{\s*first_name\s*\}\}/gi, recipient.firstName)
    .replace(/\{\{\s*company\s*\}\}/gi, recipient.company)
    .replace(/\{\{\s*niche\s*\}\}/gi, recipient.niche ?? "your industry");
}

// ---------------------------------------------------------------------------
// Step 1 preview — mini search + sample results + visible filter
// ---------------------------------------------------------------------------

function FindPreview() {
  const [niche, setNiche] = React.useState("fitness coaching");
  const [location, setLocation] = React.useState("United States");
  const [companyType, setCompanyType] = React.useState("all");
  const [filter, setFilter] = React.useState<ResultFilter>("all");

  const results = React.useMemo(() => {
    const nicheQuery = niche.trim().toLowerCase();
    const locationQuery = location.trim().toLowerCase();
    const usLocationAliases = new Set(["united states", "united states of america", "usa"]);
    return FIND_RESULTS.filter((lead) => {
      const locationMatches =
        !locationQuery ||
        lead.location.toLowerCase().includes(locationQuery) ||
        (usLocationAliases.has(locationQuery) && lead.location.endsWith(", US"));
      return (
        (!nicheQuery || lead.niche.toLowerCase().includes(nicheQuery)) &&
        locationMatches &&
        (companyType === "all" || lead.companyTypeKey === companyType) &&
        (filter !== "verified" || lead.verifiedEmail)
      );
    }).sort((a, b) => b.score - a.score);
  }, [companyType, filter, location, niche]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Niche</span>
          <Input
            value={niche}
            onChange={(e) => setNiche(e.target.value)}
            aria-label="Niche"
            className="min-h-[44px]"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Location</span>
          <Input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            aria-label="Location"
            className="min-h-[44px]"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Company type</span>
          <Select
            value={companyType}
            onChange={(e) => setCompanyType(e.target.value)}
            aria-label="Company type"
            className="min-h-[44px]"
          >
            <option value="all">Any type</option>
            <option value="local_brand">Local brand</option>
            <option value="creator">Creator</option>
            <option value="coach">Coach</option>
            <option value="youtuber">YouTuber</option>
            <option value="agency">Agency</option>
          </Select>
        </label>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-foreground">
            <span aria-live="polite" className="text-brand">
              {results.length} sample {results.length === 1 ? "lead" : "leads"}
            </span>
            <span className="ml-1.5 text-xs font-normal text-muted-foreground/60">
              for {niche || "any niche"}{location ? ` in ${location}` : ""}
            </span>
          </p>
          <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <ListFilter className="h-3.5 w-3.5 text-muted-foreground/60" strokeWidth={1.5} />
            <span className="sr-only">Filter results</span>
            <Select
              value={filter}
              onChange={(e) => setFilter(e.target.value as ResultFilter)}
              className="min-h-[44px] w-[170px]"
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
              className="rounded-xl border border-border bg-card px-3 py-2.5"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{lead.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {lead.companyType} · {lead.location}
                  </p>
                </div>
                <span aria-label={`Score ${lead.score} of 100`}>
                  <ScoreBadge score={lead.score} />
                </span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {niche.trim() ? `Niche match: ${lead.niche}` : null}
                {niche.trim() && " · "}
                {lead.verifiedEmail ? "Verified email" : "Email not verified"}
              </p>
            </li>
          ))}
          {results.length === 0 && (
            <li className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground/60">
              No sample leads match. Adjust your search filters.
            </li>
          )}
        </ul>
      </div>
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
      <div
        className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5"
        role="group"
        aria-label="CRM pipeline demo"
        aria-describedby="kanban-help"
      >
    
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 3 preview — message editor, follow-up schedule, and local preview.
// ---------------------------------------------------------------------------

function DemoCard({
  title,
  icon: Icon,
  action,
  children,
  className,
  ariaLabel,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <section
      aria-label={ariaLabel ?? title}
      className={cn(
        "rounded-xl border border-border bg-card p-4  ",
        className
      )}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted/50 text-muted-foreground">
            <Icon className="h-4 w-4" strokeWidth={1.5} />
          </span>
          <h4 className="truncate text-sm font-semibold text-foreground">{title}</h4>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function ReachOutPreview() {
  const [channel, setChannel] = React.useState<Channel>("email");
  const [leadId, setLeadId] = React.useState(SAMPLE_LEADS[0].id);
  const lead = SAMPLE_LEADS.find((l) => l.id === leadId) ?? SAMPLE_LEADS[0];

  const [emailSubject, setEmailSubject] = React.useState(EMAIL_SUBJECT_DEFAULT);
  const [emailBody, setEmailBody] = React.useState(EMAIL_BODY_DEFAULT);
  const [waBody, setWaBody] = React.useState(WA_DEFAULT);
  const [igBody, setIgBody] = React.useState(IG_DEFAULT);

  const [tone, setTone] = React.useState<Tone>("Friendly");
  const [variation, setVariation] = React.useState(0);
  const channelTabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  // ---- raw + rendered message values ----
  const renderedSubject = renderTemplate(emailSubject, lead);
  const renderedEmail = renderTemplate(emailBody, lead);
  const renderedWa = renderTemplate(waBody, lead);
  const renderedIg = renderTemplate(igBody, lead);

  // ---- merge fields ----
  const insertVariable = (setter: React.Dispatch<React.SetStateAction<string>>, variable: string) => {
    setter((prev) => (prev.length && !/\s$/.test(prev) ? `${prev} ${variable}` : `${prev}${variable}`));
  };

  // ---- Local message suggestions ----
  const suggestions = MESSAGE_SUGGESTIONS[channel];
  const applySuggestion = (index: number) => {
    const tpl = suggestions[(index + TONES.indexOf(tone)) % suggestions.length];
    if (channel === "email") setEmailBody(tpl);
    else if (channel === "whatsapp") setWaBody(tpl);
    else setIgBody(tpl);
    setVariation(index);
  };

  // ---- sequence rendering for current channel ----
  const sequenceMessages = SEQUENCE[channel].map((tpl) => renderTemplate(tpl, lead));

  // ---- keyboard for channel tabs ----
  const onChannelKeyDown = (event: React.KeyboardEvent, index: number) => {
    let next: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % CHANNELS.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + CHANNELS.length) % CHANNELS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = CHANNELS.length - 1;
    else return;
    event.preventDefault();
    const nextChannel = CHANNELS[next].id;
    setChannel(nextChannel);
    requestAnimationFrame(() => channelTabRefs.current[next]?.focus());
  };

  const activeChannel = CHANNELS.find((c) => c.id === channel) ?? CHANNELS[0];

  return (
    <div className="min-w-0 space-y-4">
      {/* Sample lead chip + dropdown of 3 sample leads */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-sm transition-colors duration-200 hover:bg-muted/50 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-1">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-foreground" aria-hidden="true">
            {lead.firstName.charAt(0)}
          </span>
          <span className="sr-only">Sample lead</span>
          <select
            value={leadId}
            onChange={(e) => setLeadId(e.target.value)}
            className="min-w-0 max-w-[200px] cursor-pointer truncate bg-transparent text-sm font-medium text-foreground focus-visible:outline-none"
            aria-label="Sample lead"
          >
            {SAMPLE_LEADS.map((l) => (
              <option key={l.id} value={l.id} className="text-foreground">
                {l.firstName} at {l.company}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Channel switcher */}
      <div
        role="tablist"
        aria-label="Message channel"
        className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-muted/50 p-1"
      >
        {CHANNELS.map((c, index) => {
          const Icon = c.icon;
          const active = channel === c.id;
          return (
            <button
              key={c.id}
              ref={(el) => { channelTabRefs.current[index] = el; }}
              type="button"
              role="tab"
              id={`channel-tab-${c.id}`}
              aria-selected={active}
              aria-controls={`channel-panel-${c.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => setChannel(c.id)}
              onKeyDown={(e) => onChannelKeyDown(e, index)}
              className={cn(
                "flex min-h-[44px] items-center justify-center gap-2 rounded-md px-2 py-2 text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:opacity-50 motion-reduce:transition-none",
                active
                  ? "bg-card text-brand  "
                  : "text-muted-foreground hover:bg-card/70 hover:text-foreground   "
              )}
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <span className="truncate">{c.label}</span>
            </button>
          );
        })}
      </div>

      <div
        key={channel}
        id={`channel-panel-${channel}`}
        role="tabpanel"
        aria-labelledby={`channel-tab-${channel}`}
        className="space-y-4"
      >

        {/* ---- CARD 1: Message ---- */}
        <DemoCard
          title={channel === "email" ? "Email message" : channel === "whatsapp" ? "WhatsApp message" : "Instagram message"}
          icon={activeChannel.icon}
          action={
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-[44px]"
              onClick={() => setTone((t) => TONES[(TONES.indexOf(t) + 1) % TONES.length])}
              aria-label={`Tone: ${tone}. Change tone`}
            >
              {tone}
            </Button>
          }
          ariaLabel="Message card"
        >
          {channel === "email" ? (
            <div className="space-y-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">Subject</span>
                <Input
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  aria-label="Email subject"
                  className="min-h-[44px]"
                />
              </label>
              <MergeFieldRow onInsert={(v) => insertVariable(setEmailBody, v)} />
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">Body</span>
                <textarea
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  rows={6}
                  aria-label="Email body"
                  className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
                />
              </label>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground/60">
                <span>{emailBody.length} chars</span>
                <span>Merge fields supported</span>
              </div>

              {/* Rendered preview in the same card; grows to fit; no inner scroll */}
              <div className="rounded-lg border border-border bg-muted/40" aria-label="Rendered preview">
                <div className="border-b border-border px-3 py-2">
                  <p className="truncate text-[11px] text-muted-foreground">To: {lead.email}</p>
                  <p className="break-words text-sm font-semibold text-foreground">{renderedSubject}</p>
                </div>
                <p className="whitespace-pre-wrap break-words px-3 py-2.5 text-sm leading-relaxed text-foreground">{renderedEmail}</p>
              </div>
            </div>
          ) : channel === "whatsapp" ? (
            <div className="space-y-3">
              <MergeFieldRow onInsert={(v) => insertVariable(setWaBody, v)} />
              {/* Chat bubble style */}
              <div className="rounded-lg bg-muted/50 p-3">
                <textarea
                  value={waBody}
                  onChange={(e) => setWaBody(e.target.value)}
                  rows={4}
                  aria-label="WhatsApp message"
                  className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm leading-relaxed text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground/60">
                  <span>{waBody.length} chars</span>
                  <span>Casual tone</span>
                </div>
              </div>
              <div className="flex justify-end" aria-label="Rendered preview">
                <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-lg border border-border bg-card px-3 py-2 text-sm leading-relaxed text-foreground">
                  {renderedWa}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <MergeFieldRow onInsert={(v) => insertVariable(setIgBody, v)} />
              {/* DM style bubble */}
              <div className="rounded-lg bg-muted/50 p-3">
                <textarea
                  value={igBody}
                  onChange={(e) => setIgBody(e.target.value)}
                  rows={4}
                  aria-label="Instagram message"
                  className="w-full rounded-2xl rounded-br-sm border border-border bg-card px-3 py-2 text-sm leading-relaxed text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground/60">
                  <span>{igBody.length} chars</span>
                  <span>Sample profile</span>
                </div>
              </div>
              <div className="flex justify-start" aria-label="Rendered preview">
                <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-bl-sm bg-muted px-3 py-2 text-sm leading-relaxed text-foreground">
                  {renderedIg}
                </div>
              </div>
            </div>
          )}
        </DemoCard>

          <DemoCard title="Message suggestions" icon={PenLine} ariaLabel="Message suggestions">
            <p className="mb-3 text-xs text-muted-foreground">
              Choose a draft for {lead.firstName} at {lead.company}.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Variations">
              {[0, 1, 2].map((i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => applySuggestion(i)}
                  aria-pressed={variation === i}
                  className={cn(
                    "min-h-[44px] rounded-full border px-3 py-1.5 text-xs font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ",
                    variation === i
                      ? "border-primary bg-primary text-primary-foreground  "
                      : "border-border bg-card text-muted-foreground hover:border-brand/40 hover:bg-brand-soft hover:text-brand    "
                  )}
                >
                  Draft {i + 1}
                </button>
              ))}
            </div>
          </DemoCard>

        <DemoCard title="Sequence" icon={Clock} ariaLabel="Sequence card">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <p className="text-xs text-muted-foreground">
              Follow-ups stop when a lead replies.
            </p>
          </div>

          <ol className="space-y-3" aria-label={`${activeChannel.label} sequence timeline`}>
            {SEQUENCE_STEPS.map((s, i) => {
              const Icon = s.icon;
              return (
                <li key={s.day} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
                    <Icon className="h-4 w-4" strokeWidth={1.5} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-xs font-semibold text-foreground">{s.day}</span>
                      <span className="text-[11px] text-muted-foreground">{s.label}</span>
                    </div>
                    <p className="mt-1 break-words rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-foreground">
                      {sequenceMessages[i]}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>

        </DemoCard>

      </div>
    </div>
  );
}

function MergeFieldRow({ onInsert }: { onInsert: (variable: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[11px] font-medium text-muted-foreground">Insert:</span>
      {TEMPLATE_VARIABLES.map((variable) => (
        <button
          key={variable.value}
          type="button"
          onClick={() => onInsert(variable.value)}
          className="rounded-md border border-border bg-muted/50 px-2 py-1 font-mono text-[11px] text-muted-foreground transition-colors duration-200 hover:border-brand/40 hover:bg-brand-soft hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          + {variable.label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 4 preview — sample metrics + score distribution
// ---------------------------------------------------------------------------

function TrackPreview() {
  const maxBucket = Math.max(...SCORE_BUCKETS.map((b) => b.count));
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="rounded-lg border border-border bg-card p-4">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Sample analytics
        </p>
        <div className="grid grid-cols-2 gap-2">
          {TRACK_METRICS.map((metric) => (
            <div key={metric.key} className="rounded-lg border border-border bg-muted/40 px-3 py-2.5">
              <p className="text-xl font-semibold tabular-nums text-brand">
                {metric.value.toLocaleString()}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">{metric.label}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground/60">Sample numbers. Your live analytics come from your own data.</p>
      </div>

      <div className="rounded-lg border border-border bg-card p-4">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Score distribution
        </p>
        <div className="space-y-2.5" role="img" aria-label={`Score distribution: ${SCORE_BUCKETS.map((b) => `${b.label}: ${b.count}`).join(", ")}`}>
          {SCORE_BUCKETS.map((bucket) => (
            <div key={bucket.label} className="flex items-center gap-2">
              <span className="w-12 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">{bucket.label}</span>
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-gray-400"
                  style={{ width: `${Math.max(4, Math.round((bucket.count / maxBucket) * 100))}%` }}
                />
              </div>
              <span className="w-10 shrink-0 text-right text-[11px] font-semibold tabular-nums text-foreground">{bucket.count}</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground/60">Higher scores indicate a closer fit.</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function ClientAcquisitionTour({
  openOverride,
  onCloseOverride,
}: {
  openOverride?: boolean;
  onCloseOverride?: () => void;
}) {
  const [dismissed, setDismissed] = React.useState(false);
  const [activeStep, setActiveStep] = React.useState(0);
  const tabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const touchStartX = React.useRef<number | null>(null);

  const handleDismiss = () => {
    setDismissed(true);
    onCloseOverride?.();
  };

  const goToStep = React.useCallback((index: number, focusTab = false) => {
    const next = Math.max(0, Math.min(STEPS.length - 1, index));
    setActiveStep(next);
    if (focusTab) {
      requestAnimationFrame(() => tabRefs.current[next]?.focus());
    }
  }, []);

  const visible = Boolean(openOverride);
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
    if (delta < 0) goToStep(activeStep + 1);
    else goToStep(activeStep - 1);
  };

  return (
    <section
      aria-label="Lead generation walkthrough"
      className="w-full rounded-xl border border-border bg-card shadow-sm"
    >
      {/* ------------------------------ Header ------------------------------ */}
      <header className="flex flex-wrap items-start justify-between gap-4 px-5 pt-5 pb-4 sm:px-6">
        <div className="min-w-0 space-y-1">
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            Find leads. Build relationships.
          </h2>
          <p className="text-sm text-muted-foreground">
            Explore each step with local sample data. Nothing is sent or saved.
          </p>
        </div>

        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close walkthrough"
            title="Close"
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground/60 transition-colors duration-200 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:bg-muted disabled:opacity-50"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
      </header>

      {/* --------------------------- Walkthrough steps --------------------------- */}
      <div className="px-5 sm:px-6">
        <div
          role="tablist"
          aria-label="Walkthrough steps"
          aria-orientation="horizontal"
          className="grid grid-cols-4 gap-2"
        >
          {STEPS.map((s, index) => {
            const active = index === activeStep;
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
                onClick={() => goToStep(index)}
                onKeyDown={(e) => onTabKeyDown(e, index)}
                className={cn(
                  "flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg border px-1.5 text-left text-xs font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 sm:justify-start sm:gap-2 sm:px-3 motion-reduce:transition-none",
                  active
                    ? "border-primary bg-brand-soft text-brand   "
                    : "border-border bg-card text-foreground hover:bg-muted/50    "
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold",
                    active
                      ? "border-primary bg-primary text-primary-foreground  "
                      : "border-border bg-muted/50 text-muted-foreground   "
                  )}
                >
                  {index + 1}
                </span>
                <span className="truncate">{s.label}</span>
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
        className="mx-5 my-5 rounded-lg border border-border bg-muted/40 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-6"
      >
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          {/* Left: title + bullets + primary action */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <StepIcon className="h-5 w-5" strokeWidth={1.5} />
              </span>
              <h3 className="text-lg font-semibold tracking-tight text-foreground">{step.title}</h3>
            </div>

            <ul className="space-y-2.5">
              {step.bullets.map((bullet) => (
                <li key={bullet} className="flex items-start gap-2.5 text-sm leading-relaxed text-muted-foreground">
                  <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/60" strokeWidth={1.5} aria-hidden="true" />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Link href={step.primary.href}>
                <Button size="sm" className="min-h-[44px]">
                  {step.primary.label}
                  <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                </Button>
              </Link>
              {step.secondary && (
                <Link href={step.secondary.href}>
                  <Button size="sm" variant="secondary" className="min-h-[44px]">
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
      <footer className="border-t border-border">
        <div className="flex items-center justify-between gap-3 px-5 py-3 sm:px-6">
          <Button
            type="button"
            variant="outline"
            onClick={() => goToStep(activeStep - 1)}
            disabled={isFirst}
            className="min-h-[44px] flex-1 sm:flex-none"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            Back
          </Button>

          <p className="shrink-0 text-xs font-medium text-muted-foreground" aria-live="polite">
            Step <span className="tabular-nums text-foreground">{activeStep + 1}</span> of {STEPS.length}
          </p>

          <Button
            type="button"
            onClick={() => isLast ? handleDismiss() : goToStep(activeStep + 1)}
            className="min-h-[44px] flex-1 sm:flex-none"
          >
            {isLast ? "Done" : "Next"}
            {!isLast && <ArrowRight className="h-4 w-4" strokeWidth={1.5} />}
          </Button>
        </div>
      </footer>
    </section>
  );
}
