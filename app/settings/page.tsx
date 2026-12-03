"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getHealthStatus,
  getSmtpStatus,
  getWorkspacePreferences,
  saveSmtpSettings,
  saveWorkspacePreferences,
  sendTestSmtpEmail,
} from "@/lib/api";
import { FEATURE_AUTOPILOT, FEATURE_REVIEW_BEFORE_SAVE } from "@/lib/config";
import { useLeadsStore } from "@/lib/store";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/providers";

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { workspaceId } = useLeadsStore();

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

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-100">
        Settings
      </h1>

      <section className="rounded-lg border border-gray-200 bg-white p-4 flex items-center justify-between dark:border-neutral-800 dark:bg-neutral-900">
        <div>
          <h2 className="text-sm font-semibold">Appearance</h2>
          <p className="text-xs text-gray-500">
            Light theme by default, neutral gray dark mode.
          </p>
        </div>
        <ThemeToggle />
      </section>

      {FEATURE_REVIEW_BEFORE_SAVE && (
        <section className="rounded-lg border border-gray-200 bg-white p-4 space-y-3 dark:border-neutral-800 dark:bg-neutral-900">
          <h2 className="text-sm font-semibold">Notifications & Review</h2>
          <label className="flex items-center justify-between gap-3 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
            <span>Notify me when a search finishes</span>
            <input
              type="checkbox"
              checked={browserNotify}
              onChange={(e) => handleToggleBrowserNotify(e.target.checked)}
              className="h-4 w-4 accent-indigo-600"
            />
          </label>
          {FEATURE_AUTOPILOT && (
            <label className="flex items-center justify-between gap-3 border-t border-gray-100 pt-3 text-xs text-gray-700 dark:border-neutral-800 dark:text-gray-300 cursor-pointer">
              <span>Review autopilot leads before saving</span>
              <input
                type="checkbox"
                checked={Boolean(prefs?.reviewAutopilotLeads)}
                disabled={prefsMutation.isPending}
                onChange={(e) => prefsMutation.mutate(e.target.checked)}
                className="h-4 w-4 accent-indigo-600"
              />
            </label>
          )}
        </section>
      )}

      {FEATURE_AUTOPILOT && (
        <section className="rounded-lg border border-gray-200 bg-white p-4 space-y-4 dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">SMTP Email Digest</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Used for Autopilot morning digests. Credentials are stored
                server-side and never exposed to the browser.
              </p>
            </div>
            <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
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
              <label className="block text-[11px] text-gray-500 mb-1">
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
                <label className="block text-[11px] text-gray-500 mb-1">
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
              <label className="flex items-center gap-1.5 pt-5 text-xs text-gray-600 dark:text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={secure}
                  onChange={(e) => setSecure(e.target.checked)}
                  className="h-3.5 w-3.5 accent-indigo-600"
                />
                SSL/TLS
              </label>
            </div>
            <div>
              <label className="block text-[11px] text-gray-500 mb-1">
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
              <label className="block text-[11px] text-gray-500 mb-1">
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
              <label className="block text-[11px] text-gray-500 mb-1">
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
              <label className="block text-[11px] text-gray-500 mb-1">
                From Name (optional)
              </label>
              <Input
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
                placeholder="NicheLeads"
              />
            </div>
            <div>
              <label className="block text-[11px] text-gray-500 mb-1">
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
              <label className="block text-[11px] text-gray-500 mb-1">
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

            <div className="sm:col-span-2 border-t border-gray-100 pt-3 dark:border-neutral-800">
              <p className="text-xs font-medium text-gray-700 dark:text-gray-300 mb-2">
                IMAP Reply Detection (optional)
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] text-gray-500 mb-1">
                    IMAP Host
                  </label>
                  <Input
                    value={imapHost}
                    onChange={(e) => setImapHost(e.target.value)}
                    placeholder="imap.gmail.com"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-gray-500 mb-1">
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
                  <label className="block text-[11px] text-gray-500 mb-1">
                    IMAP Username (defaults to SMTP user)
                  </label>
                  <Input
                    value={imapUser}
                    onChange={(e) => setImapUser(e.target.value)}
                    placeholder="you@gmail.com"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-gray-500 mb-1">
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
            className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3 dark:border-neutral-800"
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
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
            >
              <strong>SMTP Error:</strong> {smtpTestError}
            </div>
          )}
          {smtpTestSuccess && (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300"
            >
              {smtpTestSuccess}
            </div>
          )}
        </section>
      )}

      <section className="rounded-lg border border-gray-200 bg-white p-4 space-y-2 dark:border-neutral-800 dark:bg-neutral-900">
        <h2 className="text-sm font-semibold">Connected services</h2>
        {!health ? (
          <p className="text-xs text-gray-500">Checking...</p>
        ) : (
          <ul className="divide-y divide-gray-100 text-xs dark:divide-neutral-800">
            <li className="flex justify-between py-1.5">
              <span>MongoDB</span>
              <span className="font-medium">
                {health.mongodb.connected ? "Connected" : "Disconnected"}
              </span>
            </li>
            {Object.entries(health.connectors).map(([k, ok]) => (
              <li key={k} className="flex justify-between py-1.5">
                <span>{k}</span>
                <span className="text-gray-600 dark:text-gray-400">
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
