import type { ComponentType } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  Bot,
  CheckCircle2,
  Columns3,
  Database,
  Filter,
  Globe,
  Inbox,
  Mail,
  MessageSquare,
  Repeat,
  Rocket,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
  Workflow,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { APP_CONFIG } from "@/lib/config";
import {
  LEAD_STATUS_LABELS,
  LEAD_TYPE_LABELS,
  PIPELINE_STATUSES,
  STATUS_DOT_COLORS,
  cn,
} from "@/lib/utils";
import type { LeadPlatform, LeadStatus } from "@/types/lead";

// ---------------------------------------------------------------------------
// Illustrative sample data. Nothing on this page reads from your database —
// it only demonstrates what the live sections show once you run real searches.
// ---------------------------------------------------------------------------

const SAMPLE_LEAD = {
  name: "Aurelia Wellness",
  type: "local_brand",
  city: "Austin",
  country: "United States",
  score: 87,
  whyThisLead:
    "Local wellness brand posting daily reels and currently hiring a video editor",
  sourcePlatform: "exa",
  contacts: ["email", "instagram", "website"],
  hiringSignal: "We are hiring a reels editor",
} as const;

const SAMPLE_PIPELINE_COUNTS: Record<LeadStatus, number> = {
  new: 14,
  contacted: 9,
  replied: 5,
  meeting_booked: 3,
  sample_sent: 2,
  call_booked: 2,
  won: 4,
  lost: 2,
  not_fit: 1,
};

const SAMPLE_CAMPAIGN = {
  name: "Q4 Client Outreach",
  status: "running",
  subject: "Quick idea for {{company}}",
  recipients: 27,
  sentToday: 12,
  dailyCap: 50,
  opened: 8,
  replied: 3,
  followUps: ["Day 3 bump", "Day 7 closing the loop"],
} as const;

const CAMPAIGN_STAGES = [
  { label: "Draft", description: "Write subject + body, pick recipients from your CRM" },
  { label: "Running", description: "Queued emails are sent with a delay between sends and a daily cap" },
  { label: "Follow-ups", description: "Optional day-3 / day-7 steps go out automatically to non-repliers" },
  { label: "Completed", description: "All recipients processed; replies and bounces are recorded" },
] as const;

const LEAD_SOURCES: Array<{
  platform: LeadPlatform;
  label: string;
  what: string;
  key: string;
  activeByDefault?: boolean;
}> = [
  {
    platform: "exa",
    label: "AI Agents",
    what: "Exa semantic web search finds companies and creators matching your niche, filters and country, then verifies contacts.",
    key: "EXA_API_KEY",
    activeByDefault: true,
  },
  {
    platform: "tavily",
    label: "Browser Search",
    what: "Tavily researches local businesses and web sources, pulling verifiable details and snippets.",
    key: "TAVILY_API_KEY",
    activeByDefault: true,
  },
  {
    platform: "youtube",
    label: "YouTube",
    what: "YouTube Data API v3 finds channels and creators in your niche; contact info is extracted from public profiles.",
    key: "YOUTUBE_API_KEY",
    activeByDefault: true,
  },
  {
    platform: "instagram",
    label: "Instagram",
    what: "Instagram creators and brands discovered through Apify actors.",
    key: "APIFY_API_TOKEN",
    activeByDefault: true,
  },
  {
    platform: "tiktok",
    label: "TikTok",
    what: "TikTok creators discovered through Apify actors.",
    key: "APIFY_API_TOKEN",
  },
  {
    platform: "x",
    label: "X",
    what: "X (Twitter) accounts discovered through Apify actors.",
    key: "APIFY_API_TOKEN",
  },
  {
    platform: "facebook",
    label: "Facebook",
    what: "Facebook pages and public profiles scanned for contact details.",
    key: "—",
  },
  {
    platform: "linkedin",
    label: "LinkedIn",
    what: "LinkedIn profiles surfaced via Google Custom Search.",
    key: "Google CSE key",
  },
  {
    platform: "reddit",
    label: "Reddit",
    what: "Public hiring and creator threads (e.g. r/forhire, r/hiring) scanned for contact info.",
    key: "optional REDDIT_USER_AGENT",
  },
];

const LEAD_FEATURES = [
  {
    icon: Target,
    title: "Who is a lead",
    body: "Anyone who could become a paying client — local brands, creators, coaches, YouTubers and agencies (or your own niche). Only leads with at least one contact method (email, WhatsApp, Instagram or website) and a verifiable source link are kept.",
  },
  {
    icon: Zap,
    title: "Lead scoring",
    body: "Every lead gets a 0–100 score from fit signals (niche match, contact completeness, hiring and budget signals, activity, country match). Hot leads (80+) surface first.",
  },
  {
    icon: Bot,
    title: "AI qualification & outreach copy",
    body: "Leads are enriched and a personalized outreach message is generated for each one — short DM, email, video script and follow-up variants — so you can contact them immediately.",
  },
  {
    icon: Filter,
    title: "Search & filters",
    body: "Search your database by text; filter by status, type, platform, country, score, contact info, tags, freshness and follow-up date. Save recurring filters as saved lists and saved searches.",
  },
  {
    icon: MessageSquare,
    title: "Notes, tags & follow-ups",
    body: "Add notes and tags, set next-follow-up dates, and review a full activity history for every lead.",
  },
  {
    icon: Inbox,
    title: "Review before saving",
    body: "New discoveries land in a review queue first. Approve the good ones into your CRM or discard the rest; duplicates against existing leads are flagged automatically.",
  },
];

const CRM_POINTS = [
  "One place for every prospect and client — discovered automatically or added manually.",
  "Kanban pipeline you can drag and drop between stages.",
  "Full activity log per lead: created, edited, contacted, notes, status changes.",
  "Follow-up reminders and a \"due today\" view on your dashboard.",
  "Per-workspace data in MongoDB; leads are deduplicated and updated, never duplicated.",
  "CSV/Excel import and export; saved views keep your favorite filters.",
];

export default function DemoPage() {
  const pipelineTotal = Object.values(SAMPLE_PIPELINE_COUNTS).reduce(
    (sum, count) => sum + count,
    0
  );

  return (
    <div className="mx-auto min-w-0 max-w-[1280px] space-y-8">
      {/* ------------------------------------------------------------------ */}
      {/* Hero */}
      {/* ------------------------------------------------------------------ */}
      <header className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-brand">
            <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />
            Demo · sample data
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
            Client acquisition system
          </span>
        </div>

        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {APP_CONFIG.appName} — your client acquisition system
        </h1>

        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          Everything you need to turn strangers into paying clients, in one
          logged-in workspace. {APP_CONFIG.appName} finds potential customers
          (<span className="font-medium text-foreground">leads</span>){" "}
          from web and social platforms, lets you review and qualify them, keeps
          them in a CRM pipeline, sends personalized outreach{" "}
          <span className="font-medium text-foreground">campaigns</span>,
          tracks replies and follow-ups, and marks deals{" "}
          <span className="font-medium text-foreground">won</span>.
          This page is a guided demo of what the system does — every example
          below uses clearly-marked sample data; your own dashboards are
          populated from your real searches and CRM records.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/search">
            <Button size="lg" className="min-h-[44px]">
              <Rocket className="h-4 w-4" strokeWidth={1.5} />
              Run a search
            </Button>
          </Link>
          <Link href="/leads">
            <Button variant="secondary" size="lg" className="min-h-[44px]">
              <Users className="h-4 w-4" strokeWidth={1.5} />
              Open leads
            </Button>
          </Link>
          <Link href="/campaigns">
            <Button variant="secondary" size="lg" className="min-h-[44px]">
              <Mail className="h-4 w-4" strokeWidth={1.5} />
              Open campaigns
            </Button>
          </Link>
          <Link href="/pipeline">
            <Button variant="secondary" size="lg" className="min-h-[44px]">
              <Columns3 className="h-4 w-4" strokeWidth={1.5} />
              Open CRM pipeline
            </Button>
          </Link>
        </div>
      </header>

      {/* ------------------------------------------------------------------ */}
      {/* The acquisition loop */}
      {/* ------------------------------------------------------------------ */}
      <section aria-label="How client acquisition works">
        <SectionHeading
          icon={Workflow}
          title="How client acquisition works here"
          subtitle="A continuous loop: discover → review → CRM → outreach → convert."
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <FlowStep
            step={1}
            title="Discover leads"
            body="Search web & social platforms for prospects matching your niche, location and ideal-client profile."
          />
          <FlowStep
            step={2}
            title="Review & qualify"
            body="Check discovered leads, score them, keep the good ones; duplicates are skipped automatically."
          />
          <FlowStep
            step={3}
            title="Store in CRM"
            body="Qualified leads land in your database with contacts, source, score and full history."
          />
          <FlowStep
            step={4}
            title="Outreach"
            body="Launch email campaigns with personalized messages, follow-ups, open tracking and reply detection."
          />
          <FlowStep
            step={5}
            title="Convert & retain"
            body="Move leads through the pipeline to meeting booked and won; log notes and plan follow-ups."
          />
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Repeat className="h-3.5 w-3.5" strokeWidth={1.5} />
          Autopilot can repeat discovery on a schedule (daily/weekly), add new
          qualified leads to your CRM and email you a digest.
        </p>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Leads section */}
      {/* ------------------------------------------------------------------ */}
      <section aria-label="Leads section">
        <SectionHeading
          icon={Users}
          title="Leads section"
          subtitle="Your prospect database — everything discovered, in one searchable, filterable table."
          href="/leads"
          hrefLabel="Open leads"
        />

        {/* Sample lead card (illustrative) */}
        <div className="mb-4 rounded-xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-semibold text-foreground">
                  {SAMPLE_LEAD.name}
                </p>
                <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {LEAD_TYPE_LABELS[SAMPLE_LEAD.type]}
                </span>
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                  <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-amber-500 align-middle" />
                  {LEAD_STATUS_LABELS.new}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {SAMPLE_LEAD.city}, {SAMPLE_LEAD.country} · source:{" "}
                {SAMPLE_LEAD.sourcePlatform} · verifiable source link attached
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                {SAMPLE_LEAD.whyThisLead}
              </p>
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/50 px-2 py-1 text-[11px] text-muted-foreground">
                <span className="font-medium">Hiring signal:</span>{" "}
                &ldquo;{SAMPLE_LEAD.hiringSignal}&rdquo;
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-2">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-green-100 text-xs font-semibold text-green-800 dark:bg-green-950/50 dark:text-green-300">
                {SAMPLE_LEAD.score}
              </span>
              <span className="text-[11px] text-muted-foreground/60">
                score / 100
              </span>
            </div>
          </div>
          <p className="mt-3 text-[11px] font-medium uppercase tracking-wide text-muted-foreground/60">
            Sample lead — illustrative only
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {LEAD_FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className="rounded-xl border border-border bg-card p-4"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-foreground">
                    <Icon className="h-4 w-4" strokeWidth={1.5} />
                  </span>
                  <h3 className="text-sm font-semibold text-foreground">
                    {feature.title}
                  </h3>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {feature.body}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <Link
            href="/review"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 font-medium text-foreground hover:bg-muted/50"
          >
            <Inbox className="h-3.5 w-3.5" strokeWidth={1.5} />
            Review queue
          </Link>
          <Link
            href="/saved"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 font-medium text-foreground hover:bg-muted/50"
          >
            <Bookmark className="h-3.5 w-3.5" strokeWidth={1.5} />
            Saved lists
          </Link>
          <Link
            href="/database"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 font-medium text-foreground hover:bg-muted/50"
          >
            <Database className="h-3.5 w-3.5" strokeWidth={1.5} />
            Import / export CSV
          </Link>
          <Link
            href="/autopilot"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 font-medium text-foreground hover:bg-muted/50"
          >
            <Repeat className="h-3.5 w-3.5" strokeWidth={1.5} />
            Autopilot
          </Link>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* CRM */}
      {/* ------------------------------------------------------------------ */}
      <section aria-label="CRM">
        <SectionHeading
          icon={Columns3}
          title="CRM pipeline"
          subtitle="Every lead lives in a relationship pipeline — drag cards between stages as conversations progress."
          href="/pipeline"
          hrefLabel="Open pipeline"
        />

        {/* Sample pipeline (illustrative) */}
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground/60">
              Sample pipeline · {pipelineTotal} leads — illustrative only
            </p>
          </div>
          <div className="flex h-2.5 w-full items-center gap-0.5 overflow-hidden rounded-full bg-muted">
            {PIPELINE_STATUSES.map((status) => {
              const count = SAMPLE_PIPELINE_COUNTS[status];
              if (count === 0) return null;
              return (
                <div
                  key={status}
                  className={cn("h-full rounded-full", STATUS_DOT_COLORS[status])}
                  style={{ width: `${(count / pipelineTotal) * 100}%` }}
                  title={`${LEAD_STATUS_LABELS[status]}: ${count}`}
                />
              );
            })}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {PIPELINE_STATUSES.map((status) => (
              <div
                key={status}
                className="flex items-center justify-between gap-2 rounded-lg border border-border px-2 py-1.5 text-xs"
              >
                <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                  <span
                    className={cn("h-2 w-2 shrink-0 rounded-full", STATUS_DOT_COLORS[status])}
                  />
                  <span className="truncate">{LEAD_STATUS_LABELS[status]}</span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-foreground">
                  {SAMPLE_PIPELINE_COUNTS[status]}
                </span>
              </div>
            ))}
          </div>
        </div>

        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {CRM_POINTS.map((point) => (
            <li
              key={point}
              className="flex items-start gap-2 rounded-xl border border-border bg-card p-3 text-xs leading-relaxed text-muted-foreground"
            >
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green-600 dark:text-green-500" strokeWidth={1.5} />
              <span>{point}</span>
            </li>
          ))}
        </ul>

        <p className="mt-3 text-xs text-muted-foreground">
          Pipeline stages:{" "}
          {PIPELINE_STATUSES.map((status) => LEAD_STATUS_LABELS[status]).join(" → ")}
          {" "}· plus &ldquo;Not a fit&rdquo; for leads you mark irrelevant. Your
          Overview dashboard adds key metrics, next actions, leads by source
          and recent activity.
        </p>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Campaigns */}
      {/* ------------------------------------------------------------------ */}
      <section aria-label="Campaigns">
        <SectionHeading
          icon={Mail}
          title="Campaigns"
          subtitle="Personalized email outreach to your CRM leads — sent from your own mailbox, tracked end to end."
          href="/campaigns"
          hrefLabel="Open campaigns"
        />

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Sample campaign (illustrative) */}
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {SAMPLE_CAMPAIGN.name}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Subject: {SAMPLE_CAMPAIGN.subject}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {SAMPLE_CAMPAIGN.status}
              </span>
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
              <MiniStat label="Recipients" value={SAMPLE_CAMPAIGN.recipients} />
              <MiniStat
                label={`Sent today / cap ${SAMPLE_CAMPAIGN.dailyCap}`}
                value={SAMPLE_CAMPAIGN.sentToday}
              />
              <MiniStat label="Replied" value={SAMPLE_CAMPAIGN.replied} />
              <MiniStat label="Opened" value={SAMPLE_CAMPAIGN.opened} />
              <MiniStat label="Follow-ups" value={SAMPLE_CAMPAIGN.followUps.length} />
              <MiniStat label="Queued" value={SAMPLE_CAMPAIGN.recipients - SAMPLE_CAMPAIGN.sentToday} />
            </dl>
            <p className="mt-3 text-[11px] font-medium uppercase tracking-wide text-muted-foreground/60">
              Sample campaign · {SAMPLE_CAMPAIGN.followUps.join(" + ")} — illustrative only
            </p>
          </div>

          {/* Campaign lifecycle */}
          <div className="rounded-xl border border-border bg-card p-5">
            <p className="text-sm font-semibold text-foreground">
              Campaign lifecycle
            </p>
            <ol className="mt-3 space-y-2">
              {CAMPAIGN_STAGES.map((stage, index) => (
                <li key={stage.label} className="flex items-start gap-2.5 text-xs">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-foreground">
                    {index + 1}
                  </span>
                  <span className="leading-relaxed text-muted-foreground">
                    <span className="font-semibold text-foreground">
                      {stage.label}:
                    </span>{" "}
                    {stage.description}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <CampaignFeature
            icon={Send}
            title="Send from your own SMTP"
            body="Connect your mailbox (host, port, user, password, from name). A test email verifies it works; a per-workspace daily cap and delay between sends protect deliverability."
          />
          <CampaignFeature
            icon={Bot}
            title="Personalization + AI pitch"
            body="Template variables like {{first_name}}, {{company}}, {{niche}}, {{city}}, {{aiMessage}} and {{unsubscribe_url}}; optional AI-personalized pitch per recipient; preview against a real lead before sending."
          />
          <CampaignFeature
            icon={MessageSquare}
            title="Tracking & replies"
            body="Per-recipient status (queued, sending, sent, failed, bounced, replied, cancelled), open tracking, automatic reply detection via IMAP, and replies promote leads to Replied in the CRM."
          />
          <CampaignFeature
            icon={ShieldCheck}
            title="Suppression & compliance"
            body="Unsubscribe links, a suppression list (unsubscribed / bounced / manual), and automatic skipping of suppressed or non-email contacts."
          />
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Lead sources */}
      {/* ------------------------------------------------------------------ */}
      <section aria-label="Lead sources">
        <SectionHeading
          icon={Globe}
          title="Platforms it fetches leads from"
          subtitle="Multi-platform discovery. Connectors run in parallel with per-source timeouts; results are deduplicated, quality-filtered, country-filtered and scored."
          href="/search"
          hrefLabel="Choose sources"
        />

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {LEAD_SOURCES.map((source) => (
            <div
              key={source.platform}
              className="rounded-xl border border-border bg-card p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-foreground">
                    <Globe className="h-4 w-4" strokeWidth={1.5} />
                  </span>
                  <h3 className="text-sm font-semibold text-foreground">
                    {source.label}
                  </h3>
                </div>
                {source.activeByDefault && (
                  <span className="rounded-full border border-brand/30 bg-brand-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand">
                    Default
                  </span>
                )}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                {source.what}
              </p>
              <p className="mt-2 text-[11px] text-muted-foreground/60">
                Source id: <code className="rounded bg-muted px-1">{source.platform}</code>
                {source.key !== "—" && (
                  <>
                    {" · "}activates when <code className="rounded bg-muted px-1">{source.key}</code> is set
                  </>
                )}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-xl border border-border bg-card p-4 text-xs leading-relaxed text-muted-foreground">
          <p className="font-semibold text-foreground">
            No lock-in on where leads come from
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>
              Default search (when keys are configured):{" "}
              <strong>Exa</strong> + <strong>YouTube</strong> + <strong>Instagram</strong> + <strong>Tavily</strong>,
              or any subset you pick per search.
            </li>
            <li>
              You can also add leads yourself: manual entry or CSV/Excel import in
              Import / Export.
            </li>
            <li>
              Every kept lead must include at least one contact method and a
              verifiable source link; duplicates against your CRM and review
              queue are skipped; strict country filtering is applied.
            </li>
            <li>
              After discovery, leads are scored and enriched with AI-generated
              qualification notes and outreach copy.
            </li>
          </ul>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Closing CTA */}
      {/* ------------------------------------------------------------------ */}
      <section
        aria-label="Get started"
        className="rounded-xl border border-border bg-card p-6"
      >
        <h2 className="text-sm font-semibold text-foreground">
          See it with your own data
        </h2>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
          This demo page uses sample data. Run a real search to fetch live
          leads, review them, then launch your first campaign — your CRM
          pipeline starts filling in automatically.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Link href="/search">
            <Button className="min-h-[44px]">
              <Search className="h-4 w-4" strokeWidth={1.5} />
              Find leads
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </Button>
          </Link>
          <Link href="/">
            <Button variant="secondary" className="min-h-[44px]">
              Back to overview
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Small presentational helpers
// ---------------------------------------------------------------------------

function SectionHeading({
  icon: Icon,
  title,
  subtitle,
  href,
  hrefLabel,
}: {
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  title: string;
  subtitle: string;
  href?: string;
  hrefLabel?: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-foreground">
            <Icon className="h-4 w-4" strokeWidth={1.5} />
          </span>
          <h2 className="text-base font-semibold tracking-tight text-foreground">
            {title}
          </h2>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
      </div>
      {href && hrefLabel && (
        <Link
          href={href}
          className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
        >
          {hrefLabel}
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
        </Link>
      )}
    </div>
  );
}

function FlowStep({
  step,
  title,
  body,
}: {
  step: number;
  title: string;
  body: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
        {step}
      </span>
      <h3 className="mt-2.5 text-sm font-semibold text-foreground">
        {title}
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        {body}
      </p>
    </div>
  );
}

function CampaignFeature({
  icon: Icon,
  title,
  body,
}: {
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  title: string;
  body: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-foreground">
          <Icon className="h-4 w-4" strokeWidth={1.5} />
        </span>
        <h3 className="text-sm font-semibold text-foreground">
          {title}
        </h3>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {body}
      </p>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border bg-muted/50 px-2 py-2">
      <dt className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground/60">
        {label}
      </dt>
      <dd className="mt-0.5 text-base font-semibold tabular-nums text-foreground">
        {value}
      </dd>
    </div>
  );
}
