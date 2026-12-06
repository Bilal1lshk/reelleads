"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Ban,
  Check,
  CheckCircle2,
  Loader2,
  Mail,
  Pause,
  Play,
  RefreshCw,
  Send,
  Settings,
  Trash2,
} from "lucide-react";
import { getLeads, getSmtpStatus, sendTestSmtpEmail } from "@/lib/api";
import { extractCompanyName, extractFirstName } from "@/lib/campaigns/template";
import { useLeadsStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import type {
  Campaign,
  CampaignEmail,
  CampaignFollowUpStep,
  Lead,
  LeadStatus,
  SuppressionEntry,
} from "@/types/lead";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ScoreBadge } from "@/components/score-badge";
import { useToast } from "@/components/providers";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";

type TabId = "dashboard" | "new" | "suppression";

interface CampaignCounts {
  queued: number;
  sending: number;
  sent: number;
  failed: number;
  bounced: number;
  replied: number;
  cancelled: number;
  opened: number;
}

interface CampaignsSummaryResponse {
  campaigns: Campaign[];
  countsByCampaign: Record<string, CampaignCounts>;
  totals: CampaignCounts;
  sentToday: number;
  dailyCap: number;
  suppressionCount: number;
}

function previewRender(
  template: string,
  lead: Lead,
  senderName: string,
  portfolioLink?: string
): string {
  const firstName = extractFirstName(lead.name);
  const company = extractCompanyName(lead);
  const product = lead.name || company || "your product";
  return template
    .replace(/\{\{\s*first_name\s*\}\}/gi, firstName)
    .replace(/\{\{\s*company\s*\}\}/gi, company)
    .replace(/\{\{\s*product\s*\}\}/gi, product)
    .replace(/\{\{\s*portfolio_link\s*\}\}/gi, portfolioLink?.trim() || "[portfolio link]")
    .replace(/\{\{\s*name\s*\}\}/gi, lead.name || "there")
    .replace(/\{\{\s*niche\s*\}\}/gi, lead.niche || "your industry")
    .replace(/\{\{\s*city\s*\}\}/gi, lead.city || "")
    .replace(/\{\{\s*country\s*\}\}/gi, lead.country || "")
    .replace(/\{\{\s*website\s*\}\}/gi, lead.website || "")
    .replace(/\{\{\s*sender\s*\}\}/gi, senderName)
    .replace(/\{\{\s*aiMessage\s*\}\}/gi, lead.aiMessage || "")
    .replace(/\{\{\s*unsubscribe_url\s*\}\}/gi, "https://app/unsubscribe?token=demo");
}

const STATUS_BADGE: Record<string, string> = {
  queued: "bg-muted text-foreground  ",
  sending: "bg-brand-soft text-brand  ",
  sent: "bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300",
  replied: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300",
  bounced: "bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300",
  failed: "bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300",
  cancelled: "bg-muted text-muted-foreground/60  ",
};

export default function CampaignsPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { workspaceId } = useLeadsStore();

  const [tab, setTab] = React.useState<TabId>("dashboard");
  const [selectedCampaignId, setSelectedCampaignId] = React.useState<string | null>(null);

  // Test email quick box
  const [testTo, setTestTo] = React.useState("");
  const [testError, setTestError] = React.useState<string | null>(null);
  const [testSuccess, setTestSuccess] = React.useState<string | null>(null);

  // Composer state
  const [campaignName, setCampaignName] = React.useState("SaaS founder outreach");
  const [statusFilter, setStatusFilter] = React.useState<LeadStatus | "all">("new");
  const [minScore, setMinScore] = React.useState<number>(0);
  const [portfolioLink, setPortfolioLink] = React.useState("");
  const [subject, setSubject] = React.useState(
    "Quick idea for {{product}}"
  );
  const [useAiPitch, setUseAiPitch] = React.useState(false);
  const [bodyTemplate, setBodyTemplate] = React.useState(
    "Hi {{first_name}},\n\nI noticed {{product}} and had one specific idea for making the product easier to understand on your page.\n\nIf helpful, I can put together a short sample for {{product}} (message-driven demo/explainer style). Want me to send a quick concept?\n\nBest,\n{{sender}}"
  );
  const [delaySeconds, setDelaySeconds] = React.useState<number>(5);
  const [dailyCap, setDailyCap] = React.useState<number>(50);
  const [enableDay3, setEnableDay3] = React.useState(true);
  const [day3Subject, setDay3Subject] = React.useState("Sample for {{product}}");
  const [day3Body, setDay3Body] = React.useState(
    "Hi {{first_name}},\n\nSharing a quick sample here: {{portfolio_link}}\n\nIf you want, I can tailor a short sample specifically for {{product}}.\n\nBest,\n{{sender}}"
  );
  const [enableDay7, setEnableDay7] = React.useState(true);
  const [day7Subject, setDay7Subject] = React.useState("Closing the loop — {{product}}");
  const [day7Body, setDay7Body] = React.useState(
    "Hi {{first_name}},\n\nLast note from me — if now isn't the right time for {{product}}, no worries at all. If it is, I can send a short sample idea.\n\nBest,\n{{sender}}"
  );
  const [excludedIds, setExcludedIds] = React.useState<Set<string>>(new Set());
  const [previewId, setPreviewId] = React.useState<string | null>(null);
  const [newSupEmail, setNewSupEmail] = React.useState("");

  const { data: smtpStatus } = useQuery({
    queryKey: ["smtp-status", workspaceId],
    queryFn: () => getSmtpStatus(workspaceId),
    staleTime: 30_000,
  });

  React.useEffect(() => {
    if (smtpStatus?.dailyCap) setDailyCap(smtpStatus.dailyCap);
    if (smtpStatus?.delaySeconds) setDelaySeconds(smtpStatus.delaySeconds);
  }, [smtpStatus]);

  const {
    data: summary,
    isLoading: summaryLoading,
    isError: summaryError,
    refetch: refetchSummary,
  } = useQuery<CampaignsSummaryResponse>({
    queryKey: ["campaigns", workspaceId],
    queryFn: async () => {
      const res = await fetch("/api/campaigns", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load campaigns");
      return res.json();
    },
  });

  React.useEffect(() => {
    if (!selectedCampaignId && summary?.campaigns?.length) {
      setSelectedCampaignId(summary.campaigns[0].id);
    }
  }, [selectedCampaignId, summary?.campaigns]);

  const { data: campaignDetail, isLoading: detailLoading } = useQuery<{
    campaign: Campaign;
    emails: CampaignEmail[];
  }>({
    queryKey: ["campaign-detail", selectedCampaignId],
    queryFn: async () => {
      const res = await fetch(`/api/campaigns/${selectedCampaignId}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to load campaign details");
      return res.json();
    },
    enabled: Boolean(selectedCampaignId) && tab === "dashboard",
  });

  const { data: suppressionData, isLoading: supLoading } = useQuery<{
    entries: SuppressionEntry[];
  }>({
    queryKey: ["suppression-list", workspaceId],
    queryFn: async () => {
      const res = await fetch("/api/campaigns/suppression", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load suppression list");
      return res.json();
    },
    enabled: tab === "suppression" || tab === "new",
  });

  const { data: leads = [], isLoading: leadsLoading } = useQuery({
    queryKey: ["leads", "campaigns", workspaceId],
    queryFn: () =>
      getLeads({
        workspaceId,
        hasEmail: true,
        sortBy: "score",
        sortDir: "desc",
        showLowScore: true,
        pageSize: 200,
      }),
  });

  const suppressedSet = React.useMemo(
    () =>
      new Set(
        (suppressionData?.entries || []).map((e) => e.email.toLowerCase())
      ),
    [suppressionData]
  );

  const filteredRecipients = React.useMemo(() => {
    return leads.filter((l) => {
      if (!l.email?.trim()) return false;
      if (statusFilter !== "all" && l.status !== statusFilter) return false;
      if (l.score < minScore) return false;
      return true;
    });
  }, [leads, statusFilter, minScore]);

  const selectedRecipients = React.useMemo(
    () =>
      filteredRecipients.filter(
        (l) =>
          !excludedIds.has(l.id) &&
          !suppressedSet.has((l.email || "").toLowerCase())
      ),
    [excludedIds, filteredRecipients, suppressedSet]
  );

  const previewLead = React.useMemo(
    () =>
      filteredRecipients.find((l) => l.id === previewId) ||
      selectedRecipients[0] ||
      filteredRecipients[0] ||
      null,
    [filteredRecipients, selectedRecipients, previewId]
  );

  const testSmtpMutation = useMutation({
    mutationFn: async () => {
      setTestError(null);
      setTestSuccess(null);
      return sendTestSmtpEmail(testTo.trim(), workspaceId);
    },
    onSuccess: () => {
      setTestSuccess(`Test email sent to ${testTo.trim()}`);
      notify("Test email sent");
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "SMTP test failed";
      setTestError(msg);
      notify(msg, "error");
    },
  });

  const generateCopyMutation = useMutation({
    mutationFn: async () => {
      const followUpDelays = [
        ...(enableDay3 ? [3] : []),
        ...(enableDay7 ? [7] : []),
      ];
      const res = await fetch("/api/campaigns/generate-copy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadIds: selectedRecipients.map((lead) => lead.id),
          followUpDelays,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        subject?: string;
        body?: string;
        followUps?: Array<{
          step: number;
          delayDays: number;
          subject: string;
          body: string;
        }>;
      };
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate campaign drafts");
      }
      return data;
    },
    onSuccess: (data) => {
      if (data.subject) setSubject(data.subject);
      if (data.body) setBodyTemplate(data.body);
      const day3 = data.followUps?.find((followUp) => followUp.delayDays === 3);
      const day7 = data.followUps?.find((followUp) => followUp.delayDays === 7);
      if (day3) {
        setDay3Subject(day3.subject);
        setDay3Body(day3.body);
      }
      if (day7) {
        setDay7Subject(day7.subject);
        setDay7Body(day7.body);
      }
      setUseAiPitch(false);
      if (selectedRecipients[0]) setPreviewId(selectedRecipients[0].id);
      notify("Editable campaign drafts generated");
    },
    onError: (err) => {
      notify(
        err instanceof Error ? err.message : "Failed to generate campaign drafts",
        "error"
      );
    },
  });

  const createCampaignMutation = useMutation({
    mutationFn: async () => {
      const followUps: CampaignFollowUpStep[] = [];
      if (enableDay3) {
        followUps.push({
          step: 1,
          delayDays: 3,
          subject: day3Subject.trim(),
          body: day3Body.trim(),
        });
      }
      if (enableDay7) {
        followUps.push({
          step: 2,
          delayDays: 7,
          subject: day7Subject.trim(),
          body: day7Body.trim(),
        });
      }

      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: campaignName.trim() || "Untitled Campaign",
          subject: subject.trim(),
          body: bodyTemplate.trim(),
          useAiPitch,
          leadIds: selectedRecipients.map((l) => l.id),
          delaySeconds,
          dailyCap,
          followUps,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        campaign?: Campaign;
        queuedCount?: number;
        skippedSuppressed?: number;
      };
      if (!res.ok) {
        throw new Error(data.error || "Failed to queue campaign");
      }
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      if (data.campaign?.id) setSelectedCampaignId(data.campaign.id);
      setTab("dashboard");
      notify(
        `Queued ${data.queuedCount ?? 0} leads${
          data.skippedSuppressed ? ` (${data.skippedSuppressed} suppressed/invalid skipped)` : ""
        }`
      );
    },
    onError: (err) => {
      notify(
        err instanceof Error ? err.message : "Could not create campaign",
        "error"
      );
    },
  });

  const processQueueMutation = useMutation({
    mutationFn: async (campaignId?: string) => {
      const res = await fetch("/api/campaigns/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId, batchSize: 5 }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        sent?: number;
        failed?: number;
        bounced?: number;
        dailyLimitReached?: boolean;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to process queue");
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      queryClient.invalidateQueries({ queryKey: ["campaign-detail"] });
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      notify(
        `Processed batch: ${data.sent ?? 0} sent, ${data.bounced ?? 0} bounced, ${
          data.failed ?? 0
        } failed${data.dailyLimitReached ? " (daily cap reached)" : ""}`
      );
    },
    onError: (err) => {
      notify(err instanceof Error ? err.message : "Queue run failed", "error");
    },
  });

  const checkRepliesMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/campaigns/check-replies", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as {
        repliesDetected?: number;
        bouncesDetected?: number;
        checked?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "IMAP sync failed");
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      queryClient.invalidateQueries({ queryKey: ["campaign-detail"] });
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      notify(
        `IMAP checked ${data.checked ?? 0} messages: ${
          data.repliesDetected ?? 0
        } replies, ${data.bouncesDetected ?? 0} bounces`
      );
    },
    onError: (err) => {
      notify(err instanceof Error ? err.message : "Reply sync failed", "error");
    },
  });

  const toggleCampaignStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "running" | "paused" }) => {
      const res = await fetch(`/api/campaigns/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Failed to update campaign");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      queryClient.invalidateQueries({ queryKey: ["campaign-detail"] });
    },
  });

  const markRepliedMutation = useMutation({
    mutationFn: async ({ campaignId, emailId }: { campaignId: string; emailId: string }) => {
      const res = await fetch(`/api/campaigns/${campaignId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markRepliedEmailId: emailId }),
      });
      if (!res.ok) throw new Error("Failed to mark replied");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      queryClient.invalidateQueries({ queryKey: ["campaign-detail"] });
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      notify("Marked as replied — remaining follow-ups cancelled automatically");
    },
  });

  const addSuppressionMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/campaigns/suppression", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: newSupEmail.trim(), reason: "manual" }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to add email");
      return data;
    },
    onSuccess: () => {
      setNewSupEmail("");
      queryClient.invalidateQueries({ queryKey: ["suppression-list"] });
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      notify("Added to suppression list");
    },
    onError: (err) => {
      notify(err instanceof Error ? err.message : "Failed to add", "error");
    },
  });

  const removeSuppressionMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/campaigns/suppression?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to remove");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["suppression-list"] });
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
    },
  });

  const insertToken = (tok: string) => {
    setBodyTemplate((prev) => `${prev}${prev.endsWith(" ") || !prev ? "" : " "}${tok}`);
  };

  const totals = summary?.totals;

  return (
    <div className="mx-auto max-w-6xl space-y-5 text-sm">
      {/* Header */}
      <PageHeader
        title="Campaigns"
        description="Queued email outreach with daily caps, follow-ups, suppression lists, and reply detection."
        actions={
          <>
            <Badge
              variant={smtpStatus?.configured ? "success" : "warning"}
              className="h-7 gap-1.5 px-2.5"
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  smtpStatus?.configured ? "bg-emerald-500" : "bg-amber-500"
                )}
              />
              {smtpStatus?.configured ? "SMTP ready" : "SMTP not configured"}
            </Badge>
            <Button variant="outline" size="sm" asChild>
              <Link href="/settings">
                <Settings className="h-3.5 w-3.5" strokeWidth={1.8} />
                SMTP settings
              </Link>
            </Button>
          </>
        }
      />

      {/* SMTP Quick Test / Alert */}
      {!smtpStatus?.configured && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-[12px] text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
            <span>
              Configure your encrypted SMTP credentials in Settings before
              sending queued campaigns.
            </span>
          </div>
          <Link href="/settings" className="font-semibold underline underline-offset-2">
            Configure SMTP
          </Link>
        </div>
      )}

      {smtpStatus?.configured && (
        <div className="rounded-xl border border-border bg-card shadow-card p-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (testTo.trim()) testSmtpMutation.mutate();
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <span className="text-xs font-medium text-muted-foreground">
              Quick SMTP test:
            </span>
            <Input
              type="email"
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              placeholder="recipient@example.com"
              className="h-8 max-w-xs text-xs"
              required
            />
            <Button
              type="submit"
              size="sm"
              variant="outline"
              disabled={testSmtpMutation.isPending}
            >
              {testSmtpMutation.isPending ? "Sending..." : "Send test email"}
            </Button>
            <span className="ml-auto text-[11px] text-muted-foreground">
              Daily quota: {summary?.sentToday ?? 0} / {summary?.dailyCap ?? smtpStatus.dailyCap ?? 50} sent today
            </span>
          </form>
          {testError && (
            <p className="mt-2 rounded bg-red-50 px-2.5 py-1.5 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">
              <strong>SMTP Error:</strong> {testError}
            </p>
          )}
          {testSuccess && (
            <p className="mt-2 rounded bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
              {testSuccess}
            </p>
          )}
        </div>
      )}

      {/* KPI strip */}
      <div className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-xl border border-border bg-card shadow-card sm:grid-cols-6">
        {[
          { label: "Queued", value: totals?.queued ?? 0 },
          { label: "Sent", value: totals?.sent ?? 0 },
          { label: "Opened", value: totals?.opened ?? 0 },
          { label: "Replied", value: totals?.replied ?? 0 },
          { label: "Bounced", value: totals?.bounced ?? 0 },
          { label: "Failed", value: totals?.failed ?? 0 },
        ].map((stat) => (
          <div key={stat.label} className="px-3.5 py-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
              {stat.label}
            </p>
            <p className="mt-0.5 text-[20px] font-semibold leading-7 tabular-nums text-foreground">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5">
          {[
            { id: "dashboard" as TabId, label: `Campaigns (${summary?.campaigns.length ?? 0})` },
            { id: "new" as TabId, label: "New campaign" },
            { id: "suppression" as TabId, label: `Suppression (${summary?.suppressionCount ?? 0})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "rounded-md px-2.5 py-1.5 text-[12px] font-medium transition-colors cursor-pointer",
                tab === item.id
                  ? "bg-card text-foreground shadow-card ring-1 ring-border"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === "dashboard" && (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={checkRepliesMutation.isPending}
              onClick={() => checkRepliesMutation.mutate()}
            >
              <RefreshCw
                className={cn(
                  "h-3.5 w-3.5",
                  checkRepliesMutation.isPending && "animate-spin"
                )}
                strokeWidth={1.8}
              />
              Check replies
            </Button>
            <Button
              size="sm"
              disabled={processQueueMutation.isPending || !smtpStatus?.configured}
              onClick={() => processQueueMutation.mutate(undefined)}
            >
              {processQueueMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" strokeWidth={1.8} />
              )}
              Process queue
            </Button>
          </div>
        )}
      </div>

      {/* TAB 1: DASHBOARD */}
      {tab === "dashboard" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-4">
            {summaryLoading ? (
              <div className="rounded-xl border border-border bg-card shadow-card p-6 text-center text-xs text-muted-foreground">
                Loading campaigns...
              </div>
            ) : summaryError ? (
              <div className="rounded-xl border border-destructive/30 bg-card shadow-card p-4 text-xs text-red-600">
                Could not load campaigns.{" "}
                <button type="button" onClick={() => refetchSummary()} className="underline">
                  Retry
                </button>
              </div>
            ) : (summary?.campaigns.length ?? 0) === 0 ? (
              <div className="rounded-xl border border-border bg-card shadow-card p-6 text-center text-xs text-muted-foreground space-y-2">
                <p>No email campaigns yet.</p>
                <Button size="sm" onClick={() => setTab("new")}>
                  Create your first campaign
                </Button>
              </div>
            ) : (
              summary!.campaigns.map((camp) => {
                const c = summary!.countsByCampaign[camp.id] || {
                  queued: 0,
                  sent: 0,
                  failed: 0,
                  bounced: 0,
                  replied: 0,
                  opened: 0,
                };
                const selected = camp.id === selectedCampaignId;
                return (
                  <div
                    key={camp.id}
                    onClick={() => setSelectedCampaignId(camp.id)}
                    className={cn(
                      "cursor-pointer space-y-2.5 rounded-xl border p-3.5 transition-all",
                      selected
                        ? "border-brand/40 bg-brand-soft/30 ring-1 ring-brand/20"
                        : "border-border bg-card shadow-card hover:border-foreground/15"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-[13px] font-semibold text-foreground">
                        {camp.name}
                      </p>
                      <Badge
                        variant="outline"
                        className="shrink-0 px-1.5 py-0 text-[10px] font-medium uppercase tracking-[0.04em]"
                      >
                        {camp.status}
                      </Badge>
                    </div>
                    <p className="truncate text-[11.5px] text-muted-foreground">
                      {camp.subject}
                    </p>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] tabular-nums text-muted-foreground">
                      <span>
                        Queued{" "}
                        <span className="font-medium text-foreground">
                          {c.queued}
                        </span>
                      </span>
                      <span>
                        Sent{" "}
                        <span className="font-medium text-foreground">
                          {c.sent}
                        </span>
                      </span>
                      <span>
                        Replied{" "}
                        <span className="font-medium text-foreground">
                          {c.replied}
                        </span>
                      </span>
                      <span>
                        Bounced{" "}
                        <span className="font-medium text-foreground">
                          {c.bounced}
                        </span>
                      </span>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      {camp.status !== "completed" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleCampaignStatusMutation.mutate({
                              id: camp.id,
                              status: camp.status === "running" ? "paused" : "running",
                            });
                          }}
                        >
                          {camp.status === "running" ? (
                            <>
                              <Pause className="h-3 w-3" /> Pause
                            </>
                          ) : (
                            <>
                              <Play className="h-3 w-3" /> Resume
                            </>
                          )}
                        </Button>
                      )}
                      {c.queued > 0 && smtpStatus?.configured && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={processQueueMutation.isPending}
                          onClick={(e) => {
                            e.stopPropagation();
                            processQueueMutation.mutate(camp.id);
                          }}
                        >
                          Send batch
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            {!summaryLoading && (summary?.campaigns.length ?? 0) > 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-muted/20 p-3.5 text-[11.5px] leading-5 text-muted-foreground">
                <p className="font-medium text-foreground">How sending works</p>
                <p className="mt-1">
                  Queued emails go out in batches under your daily cap. A reply
                  stops every remaining follow-up for that lead automatically.
                </p>
              </div>
            ) : null}
          </div>

          <div className="lg:col-span-8">
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                <span className="text-[12.5px] font-semibold text-foreground">
                  {campaignDetail?.campaign.name || "Select a campaign"}
                </span>
                {campaignDetail?.campaign && (
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    Delay {campaignDetail.campaign.delaySeconds}s · Cap{" "}
                    {campaignDetail.campaign.dailyCap}/day ·{" "}
                    {campaignDetail.campaign.followUps.length} follow-ups
                  </span>
                )}
              </div>

              {detailLoading ? (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  Loading email queue...
                </div>
              ) : !campaignDetail?.emails?.length ? (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  No email jobs to display.
                </div>
              ) : (
                <div className="max-h-[520px] overflow-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-muted/50 text-[11px] text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2">Lead</th>
                        <th className="px-3 py-2">Step</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Details</th>
                        <th className="px-3 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {campaignDetail.emails.map((em) => (
                        <tr key={em.id}>
                          <td className="px-3 py-2">
                            <p className="font-medium text-foreground">
                              {em.leadName}
                            </p>
                            <p className="text-[11px] text-muted-foreground">{em.toEmail}</p>
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">
                            {em.step === 0 ? "Initial" : `Follow-up #${em.step}`}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={cn(
                                "inline-flex items-center rounded px-2 py-0.5 text-[11px] font-medium capitalize",
                                STATUS_BADGE[em.status] || STATUS_BADGE.queued
                              )}
                            >
                              {em.status}
                            </span>
                            {em.openedAt && (
                              <span className="ml-1.5 text-[10px] text-brand">
                                Opened
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 max-w-[220px] truncate text-[11px] text-muted-foreground">
                            {em.lastError ||
                              (em.sentAt
                                ? `Sent ${new Date(em.sentAt).toLocaleString()}`
                                : `Scheduled ${new Date(em.scheduledFor).toLocaleString()}`)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {em.status === "sent" && (
                              <button
                                type="button"
                                onClick={() =>
                                  markRepliedMutation.mutate({
                                    campaignId: em.campaignId,
                                    emailId: em.id,
                                  })
                                }
                                className="text-[11px] font-medium text-brand hover:underline cursor-pointer"
                              >
                                Mark replied
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: NEW CAMPAIGN */}
      {tab === "new" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-xl border border-border bg-card shadow-card p-5 lg:col-span-6">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-muted-foreground">
                Campaign name
              </label>
              <Input
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                placeholder="e.g. SaaS Founders Outreach"
              />
            </div>

            <div className="space-y-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={
                  selectedRecipients.length === 0 ||
                  generateCopyMutation.isPending ||
                  createCampaignMutation.isPending
                }
                onClick={() => generateCopyMutation.mutate()}
              >
                {generateCopyMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Mail className="h-4 w-4" />
                )}
                {generateCopyMutation.isPending
                  ? "Generating drafts..."
                  : `Generate campaign drafts for ${selectedRecipients.length} leads`}
              </Button>
              <p className="text-[11px] text-muted-foreground">
                Uses your saved business details and selected leads. Contact details are not included in the generation request. Review and edit the drafts below; no email is sent until you choose Queue Campaign.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-border pt-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-muted-foreground">
                  Lead status
                </label>
                <Select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as LeadStatus | "all")
                  }
                >
                  <option value="new">New only</option>
                  <option value="all">All with email</option>
                  <option value="contacted">Contacted</option>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-muted-foreground">
                  Min score
                </label>
                <Select
                  value={String(minScore)}
                  onChange={(e) => setMinScore(Number(e.target.value))}
                >
                  <option value="0">Any score</option>
                  <option value="50">50+</option>
                  <option value="70">70+ (High fit)</option>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5 border-t border-border pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-medium text-muted-foreground">
                  Subject
                </label>
                <div className="flex flex-wrap gap-1 text-[11px]">
                  {["{{first_name}}", "{{company}}", "{{product}}", "{{niche}}"].map(
                    (tok) => (
                      <button
                        key={tok}
                        type="button"
                        onClick={() => insertToken(tok)}
                        className="rounded border border-border bg-muted/50 px-1.5 py-0.5 text-muted-foreground hover:bg-muted cursor-pointer"
                      >
                        {tok}
                      </button>
                    )
                  )}
                </div>
              </div>
              <Input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={useAiPitch}
                  onChange={(e) => setUseAiPitch(e.target.checked)}
                  className="h-3.5 w-3.5 accent-brand"
                />
                Prefer each lead&apos;s personalized AI email/pitch when available
              </label>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-muted-foreground">
                  Portfolio / sample link (used in Day 3)
                </label>
                <Input
                  value={portfolioLink}
                  onChange={(e) => setPortfolioLink(e.target.value)}
                  placeholder="https://your-portfolio-link.com"
                  className="h-8 text-xs"
                />
              </div>

              <Textarea
                rows={6}
                value={bodyTemplate}
                onChange={(e) => setBodyTemplate(e.target.value)}
                placeholder="Day 0 email. Use {{first_name}}, {{company}}, {{product}}, {{portfolio_link}}..."
                className="text-xs"
              />
              <p className="text-[11px] text-muted-foreground">
                Day 0 should include one specific observation and a low-friction offer. An unsubscribe link is added automatically if not placed with <code>{"{{unsubscribe_url}}"}</code>.
              </p>
            </div>

            {/* Follow-up sequences */}
            <div className="space-y-3 border-t border-border pt-3">
              <p className="text-xs font-semibold text-foreground">
                Automated Follow-Up Sequences (stop automatically on reply)
              </p>

              <div className="space-y-2 rounded-lg border border-border p-3">
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableDay3}
                    onChange={(e) => setEnableDay3(e.target.checked)}
                    className="h-3.5 w-3.5 accent-brand"
                  />
                  Day 3 Follow-up
                </label>
                {enableDay3 && (
                  <div className="space-y-2">
                    <Input
                      value={day3Subject}
                      onChange={(e) => setDay3Subject(e.target.value)}
                      className="h-8 text-xs"
                    />
                    <Textarea
                      rows={3}
                      value={day3Body}
                      onChange={(e) => setDay3Body(e.target.value)}
                      className="text-xs"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-2 rounded-lg border border-border p-3">
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableDay7}
                    onChange={(e) => setEnableDay7(e.target.checked)}
                    className="h-3.5 w-3.5 accent-brand"
                  />
                  Day 7 Follow-up
                </label>
                {enableDay7 && (
                  <div className="space-y-2">
                    <Input
                      value={day7Subject}
                      onChange={(e) => setDay7Subject(e.target.value)}
                      className="h-8 text-xs"
                    />
                    <Textarea
                      rows={3}
                      value={day7Body}
                      onChange={(e) => setDay7Body(e.target.value)}
                      className="text-xs"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Rate limits */}
            <div className="grid grid-cols-2 gap-3 border-t border-border pt-3">
              <div>
                <label className="block text-[11px] text-muted-foreground mb-1">
                  Delay between sends (sec)
                </label>
                <Input
                  type="number"
                  min={1}
                  max={120}
                  value={delaySeconds}
                  onChange={(e) => setDelaySeconds(Math.max(1, Number(e.target.value) || 5))}
                  className="h-8 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted-foreground mb-1">
                  Daily cap (max/day)
                </label>
                <Input
                  type="number"
                  min={1}
                  max={500}
                  value={dailyCap}
                  onChange={(e) => setDailyCap(Math.max(1, Number(e.target.value) || 50))}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <Button
              className="w-full"
              disabled={
                selectedRecipients.length === 0 ||
                createCampaignMutation.isPending
              }
              onClick={() => createCampaignMutation.mutate()}
            >
              {createCampaignMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Queue Campaign ({selectedRecipients.length} recipients)
            </Button>
          </div>

          {/* Right: Recipient Selection + Preview */}
          <div className="space-y-4 lg:col-span-6">
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
              <div className="flex items-center justify-between border-b border-border px-4 py-2.5 text-xs">
                <span className="font-medium">
                  Eligible Recipients ({selectedRecipients.length} / {filteredRecipients.length})
                </span>
                {filteredRecipients.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setExcludedIds(
                        excludedIds.size === 0
                          ? new Set(filteredRecipients.map((l) => l.id))
                          : new Set()
                      )
                    }
                    className="text-brand hover:underline cursor-pointer"
                  >
                    {excludedIds.size === 0 ? "Deselect all" : "Select all"}
                  </button>
                )}
              </div>

              {leadsLoading ? (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  Loading leads with email...
                </div>
              ) : filteredRecipients.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  No leads with email match this filter.
                </div>
              ) : (
                <div className="max-h-[300px] divide-y divide-border overflow-y-auto">
                  {filteredRecipients.map((lead) => {
                    const isSuppressed = suppressedSet.has(
                      (lead.email || "").toLowerCase()
                    );
                    const included = !excludedIds.has(lead.id) && !isSuppressed;
                    return (
                      <div
                        key={lead.id}
                        onClick={() => setPreviewId(lead.id)}
                        className={cn(
                          "flex cursor-pointer items-center justify-between gap-3 px-4 py-2 text-xs",
                          previewLead?.id === lead.id
                            ? "bg-muted/50 "
                            : "hover:bg-muted/40 "
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={included}
                            disabled={isSuppressed}
                            onChange={(e) => {
                              e.stopPropagation();
                              setExcludedIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(lead.id)) next.delete(lead.id);
                                else next.add(lead.id);
                                return next;
                              });
                            }}
                            className="h-3.5 w-3.5 accent-brand"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate font-medium">
                                {lead.name}
                              </span>
                              <ScoreBadge score={lead.score} />
                            </div>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {lead.email}
                            </p>
                          </div>
                        </div>
                        {isSuppressed && (
                          <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700">
                            Suppressed
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {previewLead && (
              <div className="rounded-xl border border-border bg-card shadow-card p-4 text-xs space-y-2">
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <span className="flex items-center gap-1.5 font-medium text-foreground">
                    <Mail className="h-3.5 w-3.5 text-muted-foreground/60" />
                    Preview for {previewLead.name}
                  </span>
                  <span className="text-[11px] text-muted-foreground/60">{previewLead.email}</span>
                </div>
                <p className="font-medium text-foreground">
                  Subject:{" "}
                  {previewRender(
                    subject,
                    previewLead,
                    smtpStatus?.fromName || "Your Name",
                    portfolioLink
                  )}
                </p>
                <p className="whitespace-pre-wrap text-muted-foreground">
                  {previewRender(
                    useAiPitch
                      ? previewLead.messages?.email?.body ||
                          previewLead.aiMessage ||
                          bodyTemplate
                      : bodyTemplate,
                    previewLead,
                    smtpStatus?.fromName || "Your Name",
                    portfolioLink
                  )}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SUPPRESSION LIST */}
      {tab === "suppression" && (
        <div className="space-y-4 rounded-xl border border-border bg-card shadow-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[13.5px] font-semibold tracking-[-0.01em]">Suppression list</h2>
              <p className="text-xs text-muted-foreground">
                Unsubscribed, bounced, and blocked emails are automatically skipped from all campaigns and follow-ups.
              </p>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newSupEmail.trim()) addSuppressionMutation.mutate();
              }}
              className="flex items-center gap-2"
            >
              <Input
                type="email"
                value={newSupEmail}
                onChange={(e) => setNewSupEmail(e.target.value)}
                placeholder="Add email to suppress..."
                className="h-8 w-56 text-xs"
                required
              />
              <Button
                type="submit"
                size="sm"
                disabled={addSuppressionMutation.isPending}
              >
                <Ban className="h-3.5 w-3.5" />
                Suppress
              </Button>
            </form>
          </div>

          {supLoading ? (
            <p className="text-xs text-muted-foreground">Loading suppression list...</p>
          ) : !suppressionData?.entries?.length ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              No suppressed addresses yet. Unsubscribes and bounces appear here automatically.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {suppressionData.entries.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between py-2 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-medium text-foreground">
                      {entry.email}
                    </span>
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
                      {entry.reason}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeSuppressionMutation.mutate(entry.id)}
                    aria-label={`Remove ${entry.email}`}
                    className="text-muted-foreground/60 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
