"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Eye, EyeOff, LogOut, RefreshCw, Trash2 } from "lucide-react";
import {
  createDemoAccount,
  deleteDemoAccount,
  getWorkspaceBusinessProfile,
  getHealthStatus,
  getSmtpStatus,
  getWorkspacePreferences,
  listDemoAccounts,
  saveWorkspaceBusinessProfile,
  saveSmtpSettings,
  saveWorkspacePreferences,
  sendTestSmtpEmail,
} from "@/lib/api";
import {
  DEFAULT_BUSINESS_PROFILE,
  FEATURE_AUTOPILOT,
  FEATURE_REVIEW_BEFORE_SAVE,
} from "@/lib/config";
import { useLeadsStore } from "@/lib/store";
import { LEAD_TYPE_LABELS } from "@/lib/utils";
import type { LeadType } from "@/types/lead";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/providers";
import { PageHeader } from "@/components/ui/page-header";

export default function SettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { workspaceId } = useLeadsStore();

  const { data: currentUserData, isLoading: currentUserLoading } = useQuery<{
    user: {
      id: string;
      email: string;
      name: string;
      isOwner?: boolean;
      isDemo?: boolean;
    } | null;
  }>({
    queryKey: ["auth-me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return { user: null };
      return res.json();
    },
    staleTime: 60_000,
    retry: false,
  });

  React.useEffect(() => {
    if (!currentUserLoading && !currentUserData?.user) {
      router.replace("/login");
    }
  }, [currentUserData, currentUserLoading, router]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    queryClient.clear();
    router.push("/login");
    router.refresh();
  };

  const { data: health } = useQuery({
    queryKey: ["health"],
    queryFn: getHealthStatus,
  });

  const { data: smtpStatus } = useQuery({
    queryKey: ["smtp-status", workspaceId],
    queryFn: () => getSmtpStatus(workspaceId),
    enabled: FEATURE_AUTOPILOT,
  });

  const { data: prefs } = useQuery({
    queryKey: ["workspace-prefs", workspaceId],
    queryFn: () => getWorkspacePreferences(workspaceId),
    enabled: FEATURE_REVIEW_BEFORE_SAVE,
  });

  const businessProfileQuery = useQuery({
    queryKey: ["business-profile", workspaceId],
    queryFn: getWorkspaceBusinessProfile,
  });
  const { data: businessProfileData } = businessProfileQuery;

  const [businessName, setBusinessName] = React.useState(
    DEFAULT_BUSINESS_PROFILE.businessName
  );
  const [offer, setOffer] = React.useState(DEFAULT_BUSINESS_PROFILE.offer);
  const [valueProposition, setValueProposition] = React.useState(
    DEFAULT_BUSINESS_PROFILE.valueProposition
  );
  const [idealCustomer, setIdealCustomer] = React.useState(
    DEFAULT_BUSINESS_PROFILE.idealCustomer
  );
  const [targetNiches, setTargetNiches] = React.useState(
    DEFAULT_BUSINESS_PROFILE.niches.join(", ")
  );
  const [clientTypes, setClientTypes] = React.useState<LeadType[]>(
    DEFAULT_BUSINESS_PROFILE.clientTypes
  );
  const [tone, setTone] = React.useState(DEFAULT_BUSINESS_PROFILE.tone);
  const [profileInitialized, setProfileInitialized] = React.useState(false);

  React.useEffect(() => {
    const profile = businessProfileData?.profile;
    if (!profile || profileInitialized) return;
    setBusinessName(profile.businessName);
    setOffer(profile.offer);
    setValueProposition(profile.valueProposition);
    setIdealCustomer(profile.idealCustomer);
    setTargetNiches(profile.niches.join(", "));
    setClientTypes(profile.clientTypes);
    setTone(profile.tone);
    setProfileInitialized(true);
  }, [businessProfileData, profileInitialized]);

  const businessProfileMutation = useMutation({
    mutationFn: () =>
      saveWorkspaceBusinessProfile({
        businessName: businessName.trim(),
        offer: offer.trim(),
        valueProposition: valueProposition.trim(),
        idealCustomer: idealCustomer.trim(),
        niches: targetNiches
          .split(",")
          .map((niche) => niche.trim())
          .filter(Boolean),
        clientTypes,
        tone: tone.trim(),
      }),
    onSuccess: ({ profile }) => {
      queryClient.setQueryData(["business-profile", workspaceId], { profile });
      notify("Business details saved");
    },
    onError: (err) => {
      notify(
        err instanceof Error ? err.message : "Failed to save business details",
        "error"
      );
    },
  });

  const { data: demoUsers = [], isLoading: demoUsersLoading } = useQuery({
    queryKey: ["demo-users"],
    queryFn: listDemoAccounts,
    enabled: Boolean(currentUserData?.user?.isOwner),
  });

  const [demoUserName, setDemoUserName] = React.useState("");
  const [demoUserEmail, setDemoUserEmail] = React.useState("");
  const [demoUserPassword, setDemoUserPassword] = React.useState("");
  const [showDemoPassword, setShowDemoPassword] = React.useState(false);
  const [createdDemoAccount, setCreatedDemoAccount] =
    React.useState<Awaited<ReturnType<typeof createDemoAccount>> | null>(null);
  const demoUserMutation = useMutation({
    mutationFn: () =>
      createDemoAccount({
        name: demoUserName.trim() || undefined,
        email: demoUserEmail.trim(),
        password: demoUserPassword,
      }),
    onSuccess: (account) => {
      setCreatedDemoAccount(account);
      setDemoUserName("");
      setDemoUserEmail("");
      setDemoUserPassword("");
      queryClient.invalidateQueries({ queryKey: ["demo-users"] });
      notify("Demo access created with a fresh workspace (100 leads max)");
    },
    onError: (err) => {
      notify(
        err instanceof Error ? err.message : "Failed to create demo access",
        "error"
      );
    },
  });

  const generateDemoPassword = () => {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const generated = Array.from(bytes, (b) =>
      "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$".charAt(
        b % 60
      )
    ).join("");
    setDemoUserPassword(generated);
    setShowDemoPassword(true);
  };

  const deleteDemoUserMutation = useMutation({
    mutationFn: deleteDemoAccount,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["demo-users"] });
      notify("Demo account deleted");
    },
    onError: (err) => {
      notify(
        err instanceof Error ? err.message : "Failed to delete demo account",
        "error"
      );
    },
  });

  const copyDemoCredentials = async () => {
    if (!createdDemoAccount) return;
    try {
      await navigator.clipboard.writeText(
        `Email: ${createdDemoAccount.user.email}\nPassword: ${createdDemoAccount.password}`
      );
      notify("Demo credentials copied");
    } catch {
      notify("Could not copy credentials. Select and copy them manually.", "error");
    }
  };

  const [browserNotify, setBrowserNotify] = React.useState(false);

  React.useEffect(() => {
    try {
      setBrowserNotify(
        localStorage.getItem("nicheleads:browser-notify") === "true" &&
          typeof Notification !== "undefined" &&
          Notification.permission === "granted"
      );
    } catch {
      setBrowserNotify(false);
    }
  }, []);

  const prefsMutation = useMutation({
    mutationFn: (reviewAutopilotLeads: boolean) =>
      saveWorkspacePreferences({ workspaceId, reviewAutopilotLeads }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["workspace-prefs", workspaceId] });
      notify("Preferences saved");
    },
    onError: (err) => {
      notify(
        err instanceof Error ? err.message : "Failed to save preferences",
        "error"
      );
    },
  });

  const handleToggleBrowserNotify = async (checked: boolean) => {
    if (!checked) {
      try {
        localStorage.setItem("nicheleads:browser-notify", "false");
      } catch {}
      setBrowserNotify(false);
      return;
    }
    if (typeof Notification === "undefined") {
      notify("Browser notifications are not supported here; using in-app toast.");
      return;
    }
    if (Notification.permission === "granted") {
      try {
        localStorage.setItem("nicheleads:browser-notify", "true");
      } catch {}
      setBrowserNotify(true);
      return;
    }
    if (Notification.permission === "denied") {
      notify("Browser notifications are blocked; falling back to in-app toast.");
      setBrowserNotify(false);
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      try {
        localStorage.setItem("nicheleads:browser-notify", "true");
      } catch {}
      setBrowserNotify(true);
      notify("Browser notifications enabled");
    } else {
      notify("Permission not granted; using in-app toast.");
      setBrowserNotify(false);
    }
  };

  const [host, setHost] = React.useState("");
  const [port, setPort] = React.useState("587");
  const [secure, setSecure] = React.useState(false);
  const [user, setUser] = React.useState("");
  const [pass, setPass] = React.useState("");
  const [fromEmail, setFromEmail] = React.useState("");
  const [fromName, setFromName] = React.useState("NicheLeads");
  const [dailyCap, setDailyCap] = React.useState("50");
  const [delaySeconds, setDelaySeconds] = React.useState("5");
  const [imapHost, setImapHost] = React.useState("");
  const [imapPort, setImapPort] = React.useState("993");
  const [imapUser, setImapUser] = React.useState("");
  const [imapPass, setImapPass] = React.useState("");
  const [testEmail, setTestEmail] = React.useState("");
  const [smtpTestError, setSmtpTestError] = React.useState<string | null>(null);
  const [smtpTestSuccess, setSmtpTestSuccess] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (smtpStatus?.configured) {
      setHost(smtpStatus.host || "");
      setPort(String(smtpStatus.port || 587));
      setSecure(Boolean(smtpStatus.secure));
      setUser(smtpStatus.user || "");
      setFromEmail(smtpStatus.fromEmail || "");
      setFromName(smtpStatus.fromName || "NicheLeads");
      if (smtpStatus.dailyCap) setDailyCap(String(smtpStatus.dailyCap));
      if (smtpStatus.delaySeconds) setDelaySeconds(String(smtpStatus.delaySeconds));
      if (smtpStatus.imapHost) setImapHost(smtpStatus.imapHost);
      if (smtpStatus.imapPort) setImapPort(String(smtpStatus.imapPort));
      if (smtpStatus.imapUser) setImapUser(smtpStatus.imapUser);
    }
  }, [smtpStatus]);

  const saveSmtpMutation = useMutation({
    mutationFn: () =>
      saveSmtpSettings({
        workspaceId,
        host: host.trim(),
        port: Number(port) || 587,
        secure,
        user: user.trim(),
        pass: pass || undefined,
        fromEmail: fromEmail.trim(),
        fromName: fromName.trim() || undefined,
        dailyCap: Math.max(1, Number(dailyCap) || 50),
        delaySeconds: Math.max(1, Number(delaySeconds) || 5),
        imapHost: imapHost.trim() || undefined,
        imapPort: Number(imapPort) || 993,
        imapSecure: true,
        imapUser: imapUser.trim() || undefined,
        imapPass: imapPass || undefined,
      }),
    onSuccess: () => {
      setPass("");
      setImapPass("");
      setSmtpTestError(null);
      queryClient.invalidateQueries({ queryKey: ["smtp-status", workspaceId] });
      notify("SMTP settings saved & encrypted");
    },
    onError: (err) => {
      notify(
        err instanceof Error ? err.message : "Failed to save SMTP settings",
        "error"
      );
    },
  });

  const testSmtpMutation = useMutation({
    mutationFn: () => {
      setSmtpTestError(null);
      setSmtpTestSuccess(null);
      return sendTestSmtpEmail(testEmail.trim(), workspaceId);
    },
    onSuccess: () => {
      setSmtpTestSuccess(`Test email sent successfully to ${testEmail.trim()}`);
      notify("Test email sent");
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Test email failed";
      setSmtpTestError(msg);
      notify(msg, "error");
    },
  });

  if (!currentUserLoading && !currentUserData?.user) {
    return null;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="Settings"
        description="Your workspace identity, outreach defaults, and connected services."
      />

      <section className="rounded-xl border border-border bg-card p-4 shadow-card">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-[13.5px] font-semibold tracking-[-0.01em]">Account</h2>
            <p className="mt-1 text-[12px] leading-5 text-muted-foreground">
              You are signed in to this workspace.
            </p>
            {currentUserLoading ? (
              <p className="mt-3 text-[12px] text-muted-foreground">Loading account...</p>
            ) : currentUserData?.user ? (
              <div className="mt-3 space-y-1">
                <p className="text-[13px] font-medium text-foreground">
                  {currentUserData.user.name || "Workspace user"}
                </p>
                <p className="text-[12px] text-muted-foreground break-all">
                  {currentUserData.user.email}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {currentUserData.user.isOwner
                    ? "Owner account"
                    : currentUserData.user.isDemo
                      ? "Demo account"
                      : "Workspace member"}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-[12px] text-muted-foreground">
                No active session. Redirecting to login...
              </p>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleLogout}
            className="shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            Log out
          </Button>
        </div>
      </section>

      {currentUserData?.user?.isOwner && (
        <section className="rounded-xl border border-border bg-card p-4 shadow-card space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13.5px] font-semibold tracking-[-0.01em]">
                Create demo user account
              </h2>
              <span className="rounded-md border border-border bg-muted/60 px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
                Admin only
              </span>
            </div>
            <p className="mt-1 text-[12px] leading-5 text-muted-foreground">
              Create an isolated demo user account with email and password
              (100 leads max). Demo users can search, manage, and run all
              actions on up to 100 leads.
            </p>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setCreatedDemoAccount(null);
              demoUserMutation.mutate();
            }}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            <div>
              <label className="mb-1 block text-[11.5px] font-medium text-muted-foreground">
                Demo email
              </label>
              <Input
                type="email"
                value={demoUserEmail}
                onChange={(event) => setDemoUserEmail(event.target.value)}
                placeholder="demo@company.com"
                maxLength={200}
                autoComplete="off"
                required
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="block text-[11.5px] font-medium text-muted-foreground">
                  Demo password
                </label>
                <button
                  type="button"
                  onClick={generateDemoPassword}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-brand hover:underline cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  Generate
                </button>
              </div>
              <div className="relative">
                <Input
                  type={showDemoPassword ? "text" : "password"}
                  value={demoUserPassword}
                  onChange={(event) => setDemoUserPassword(event.target.value)}
                  placeholder="Min 8 characters"
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  className="pr-9"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowDemoPassword((prev) => !prev)}
                  aria-label={showDemoPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  {showDemoPassword ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11.5px] font-medium text-muted-foreground">
                User name (optional)
              </label>
              <Input
                value={demoUserName}
                onChange={(event) => setDemoUserName(event.target.value)}
                placeholder="Defaults to email name if left blank"
                maxLength={80}
                autoComplete="off"
              />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit" size="sm" disabled={demoUserMutation.isPending}>
                {demoUserMutation.isPending
                  ? "Creating demo user..."
                  : "Create demo user"}
              </Button>
            </div>
          </form>
          {createdDemoAccount && (
            <div
              role="status"
              className="space-y-2 rounded-lg border border-border bg-muted/40 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-foreground">
                  Demo user created. Copy and share these credentials directly.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={copyDemoCredentials}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy credentials
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Email:{" "}
                <span className="font-medium text-foreground">
                  {createdDemoAccount.user.email}
                </span>
              </p>
              <p className="break-all text-xs text-muted-foreground">
                Password:{" "}
                <span className="font-mono font-medium text-foreground">
                  {createdDemoAccount.password}
                </span>
              </p>
              <p className="text-[11px] text-muted-foreground">
                Fresh sample data: {createdDemoAccount.sampleData.leadsInserted}{" "}
                leads (limit {createdDemoAccount.user.leadLimit ?? 100} total)
                and {createdDemoAccount.sampleData.campaignsInserted} campaign.
              </p>
            </div>
          )}

          <div className="border-t border-border pt-3 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-medium text-foreground">
                Active demo accounts ({demoUsers.length})
              </h3>
            </div>
            {demoUsersLoading ? (
              <p className="text-xs text-muted-foreground">
                Loading demo accounts...
              </p>
            ) : demoUsers.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No demo accounts created yet.
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {demoUsers.map((demo) => (
                  <li
                    key={demo.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        {demo.name}{" "}
                        <span className="font-normal text-muted-foreground">
                          ({demo.email})
                        </span>
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {demo.leadCount} / {demo.leadLimit} leads used · Created{" "}
                        {demo.createdAt.slice(0, 10)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={deleteDemoUserMutation.isPending}
                      onClick={() => deleteDemoUserMutation.mutate(demo.id)}
                      aria-label={`Delete demo account ${demo.email}`}
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      <section className="rounded-xl border border-border bg-card p-4 shadow-card flex items-center justify-between">
        <div>
          <h2 className="text-[13.5px] font-semibold tracking-[-0.01em]">Appearance</h2>
          <p className="text-[12px] leading-5 text-muted-foreground">
            Light theme by default, neutral gray dark mode.
          </p>
        </div>
        <ThemeToggle />
      </section>

      <section className="rounded-xl border border-border bg-card p-4 shadow-card space-y-4">
        <div>
          <h2 className="text-[13.5px] font-semibold tracking-[-0.01em]">Business details</h2>
          <p className="mt-1 text-[12px] leading-5 text-muted-foreground">
            Set your offer and ideal customers. Find leads uses your niches and client types as defaults, and campaign drafts use your pitch.
          </p>
          {businessProfileQuery.isError && (
            <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">
              Could not load saved business details. You can still enter and save them below.
            </p>
          )}
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            businessProfileMutation.mutate();
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block text-[11.5px] font-medium text-muted-foreground">
              Business or sender name
            </label>
            <Input
              value={businessName}
              onChange={(event) => setBusinessName(event.target.value)}
              placeholder="Used in message sign-offs"
              maxLength={120}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11.5px] font-medium text-muted-foreground">
              What do you offer?
            </label>
            <Textarea
              value={offer}
              onChange={(event) => setOffer(event.target.value)}
              placeholder="Describe the service or product you sell"
              rows={2}
              maxLength={500}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-[11.5px] font-medium text-muted-foreground">
              Why is it useful to your customers?
            </label>
            <Textarea
              value={valueProposition}
              onChange={(event) => setValueProposition(event.target.value)}
              placeholder="Describe the specific outcome you help with. Avoid unsupported claims."
              rows={2}
              maxLength={800}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11.5px] font-medium text-muted-foreground">
              Ideal customers
            </label>
            <Textarea
              value={idealCustomer}
              onChange={(event) => setIdealCustomer(event.target.value)}
              placeholder="Describe the businesses or people you want to reach"
              rows={2}
              maxLength={800}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11.5px] font-medium text-muted-foreground">
              Target niches, comma-separated
            </label>
            <Input
              value={targetNiches}
              onChange={(event) => setTargetNiches(event.target.value)}
              placeholder="Fitness, SaaS, real estate"
            />
            <p className="mt-1 text-[11.5px] font-medium text-muted-foreground">
              Up to eight niches. You can change them for each search.
            </p>
          </div>
          <fieldset>
            <legend className="mb-2 text-[11.5px] font-medium text-muted-foreground">
              Client types to preselect in Find leads
            </legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(Object.keys(LEAD_TYPE_LABELS) as LeadType[]).map((type) => (
                <label
                  key={type}
                  className="flex items-center gap-2 text-xs text-foreground"
                >
                  <input
                    type="checkbox"
                    checked={clientTypes.includes(type)}
                    onChange={(event) =>
                      setClientTypes((current) =>
                        event.target.checked
                          ? [...current, type]
                          : current.filter((value) => value !== type)
                      )
                    }
                    className="h-3.5 w-3.5 accent-brand"
                  />
                  {LEAD_TYPE_LABELS[type]}
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label className="mb-1 block text-[11.5px] font-medium text-muted-foreground">
              Outreach tone
            </label>
            <Input
              value={tone}
              onChange={(event) => setTone(event.target.value)}
              placeholder="Direct and helpful"
              maxLength={80}
              required
            />
          </div>
          <div className="flex justify-end border-t border-border pt-3">
            <Button
              type="submit"
              size="sm"
              disabled={
                businessProfileMutation.isPending ||
                clientTypes.length === 0 ||
                !targetNiches.trim() ||
                !offer.trim() ||
                !tone.trim()
              }
            >
              {businessProfileMutation.isPending
                ? "Saving..."
                : "Save business details"}
            </Button>
          </div>
        </form>
      </section>

      {FEATURE_REVIEW_BEFORE_SAVE && (
        <section className="rounded-xl border border-border bg-card p-4 shadow-card space-y-3">
          <h2 className="text-[13.5px] font-semibold tracking-[-0.01em]">Notifications & Review</h2>
          <label className="flex items-center justify-between gap-3 text-xs text-foreground cursor-pointer">
            <span>Notify me when a search finishes</span>
            <input
              type="checkbox"
              checked={browserNotify}
              onChange={(e) => handleToggleBrowserNotify(e.target.checked)}
              className="h-4 w-4 accent-brand"
            />
          </label>
          {FEATURE_AUTOPILOT && (
            <label className="flex items-center justify-between gap-3 border-t border-border pt-3 text-xs text-foreground cursor-pointer">
              <span>Review autopilot leads before saving</span>
              <input
                type="checkbox"
                checked={Boolean(prefs?.reviewAutopilotLeads)}
                disabled={prefsMutation.isPending}
                onChange={(e) => prefsMutation.mutate(e.target.checked)}
                className="h-4 w-4 accent-brand"
              />
            </label>
          )}
        </section>
      )}

      {FEATURE_AUTOPILOT && (
        <section className="rounded-xl border border-border bg-card p-4 shadow-card space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[13.5px] font-semibold tracking-[-0.01em]">SMTP Email Digest</h2>
              <p className="text-[12px] leading-5 text-muted-foreground">
                Used for Autopilot morning digests. Credentials are stored
                server-side and never exposed to the browser.
              </p>
            </div>
            <span className="text-xs font-medium text-muted-foreground">
              {smtpStatus?.configured ? "Configured" : "Not configured"}
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveSmtpMutation.mutate();
            }}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            <div>
              <label className="block text-[11.5px] font-medium text-muted-foreground mb-1">
                SMTP Host
              </label>
              <Input
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="smtp.gmail.com"
                required
              />
            </div>
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="block text-[11.5px] font-medium text-muted-foreground mb-1">
                  Port
                </label>
                <Input
                  type="number"
                  value={port}
                  onChange={(e) => setPort(e.target.value)}
                  placeholder="587"
                  required
                />
              </div>
              <label className="flex items-center gap-1.5 pt-5 text-[12px] leading-5 text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={secure}
                  onChange={(e) => setSecure(e.target.checked)}
                  className="h-3.5 w-3.5 accent-brand"
                />
                SSL/TLS
              </label>
            </div>
            <div>
              <label className="block text-[11.5px] font-medium text-muted-foreground mb-1">
                SMTP Username
              </label>
              <Input
                value={user}
                onChange={(e) => setUser(e.target.value)}
                placeholder="you@gmail.com"
                required
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-medium text-muted-foreground mb-1">
                SMTP Password / App Password
              </label>
              <Input
                type="password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                placeholder={
                  smtpStatus?.configured ? "•••••••• (leave blank to keep)" : "App password"
                }
                required={!smtpStatus?.configured}
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-medium text-muted-foreground mb-1">
                From Email
              </label>
              <Input
                type="email"
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
                placeholder="you@gmail.com"
                required
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-medium text-muted-foreground mb-1">
                From Name (optional)
              </label>
              <Input
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
                placeholder="NicheLeads"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-medium text-muted-foreground mb-1">
                Daily Send Cap (emails/day)
              </label>
              <Input
                type="number"
                min={1}
                max={1000}
                value={dailyCap}
                onChange={(e) => setDailyCap(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-medium text-muted-foreground mb-1">
                Delay Between Sends (seconds)
              </label>
              <Input
                type="number"
                min={1}
                max={300}
                value={delaySeconds}
                onChange={(e) => setDelaySeconds(e.target.value)}
              />
            </div>

            <div className="sm:col-span-2 border-t border-border pt-3">
              <p className="text-xs font-medium text-foreground mb-2">
                IMAP Reply Detection (optional)
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11.5px] font-medium text-muted-foreground mb-1">
                    IMAP Host
                  </label>
                  <Input
                    value={imapHost}
                    onChange={(e) => setImapHost(e.target.value)}
                    placeholder="imap.gmail.com"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium text-muted-foreground mb-1">
                    IMAP Port
                  </label>
                  <Input
                    type="number"
                    value={imapPort}
                    onChange={(e) => setImapPort(e.target.value)}
                    placeholder="993"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium text-muted-foreground mb-1">
                    IMAP Username (defaults to SMTP user)
                  </label>
                  <Input
                    value={imapUser}
                    onChange={(e) => setImapUser(e.target.value)}
                    placeholder="you@gmail.com"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium text-muted-foreground mb-1">
                    IMAP Password (defaults to SMTP pass)
                  </label>
                  <Input
                    type="password"
                    value={imapPass}
                    onChange={(e) => setImapPass(e.target.value)}
                    placeholder={
                      smtpStatus?.imapConfigured ? "•••••••• (leave blank to keep)" : "App password"
                    }
                  />
                </div>
              </div>
            </div>

            <div className="sm:col-span-2 flex justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={saveSmtpMutation.isPending}
              >
                {saveSmtpMutation.isPending ? "Saving..." : "Save SMTP settings"}
              </Button>
            </div>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (testEmail.trim()) testSmtpMutation.mutate();
            }}
            className="flex flex-wrap items-center gap-2 border-t border-border pt-3"
          >
            <Input
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="Send test email to..."
              className="flex-1 min-w-[200px]"
              required
            />
            <Button
              type="submit"
              size="sm"
              variant="outline"
              disabled={testSmtpMutation.isPending || !smtpStatus?.configured}
            >
              {testSmtpMutation.isPending ? "Sending..." : "Send test email"}
            </Button>
          </form>

          {smtpTestError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300"
            >
              <strong>SMTP Error:</strong> {smtpTestError}
            </div>
          )}
          {smtpTestSuccess && (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300"
            >
              {smtpTestSuccess}
            </div>
          )}
        </section>
      )}

      <section className="rounded-xl border border-border bg-card p-4 shadow-card space-y-2">
        <h2 className="text-[13.5px] font-semibold tracking-[-0.01em]">Connected services</h2>
        {!health ? (
          <p className="text-[12px] leading-5 text-muted-foreground">Checking...</p>
        ) : (
          <ul className="divide-y divide-border text-xs">
            <li className="flex justify-between py-1.5">
              <span>MongoDB</span>
              <span className="font-medium">
                {health.mongodb.connected ? "Connected" : "Disconnected"}
              </span>
            </li>
            {Object.entries(health.connectors).map(([k, ok]) => (
              <li key={k} className="flex justify-between py-1.5">
                <span>{k}</span>
                <span className="text-muted-foreground">
                  {ok ? "Enabled" : "Disabled"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
