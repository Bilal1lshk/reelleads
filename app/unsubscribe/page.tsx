"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";

function UnsubscribeInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const [status, setStatus] = React.useState<"loading" | "done" | "error">("loading");
  const [email, setEmail] = React.useState<string>("");
  const [error, setError] = React.useState<string>("");

  React.useEffect(() => {
    if (!token) {
      setStatus("error");
      setError("Missing unsubscribe token.");
      return;
    }

    fetch("/api/unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          email?: string;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || "Invalid unsubscribe link.");
        }
        setEmail(data.email || "");
        setStatus("done");
      })
      .catch((err) => {
        setStatus("error");
        setError(err instanceof Error ? err.message : "Unsubscribe failed.");
      });
  }, [token]);

  return (
    <div className="min-h-dvh flex items-center justify-center bg-gray-50 px-4 dark:bg-neutral-950">
      <div className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-6 text-center shadow-sm dark:border-neutral-800 dark:bg-neutral-900 space-y-3">
        {status === "loading" && (
          <>
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-indigo-600" />
            <h1 className="text-base font-semibold">Updating preferences...</h1>
          </>
        )}
        {status === "done" && (
          <>
            <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" />
            <h1 className="text-base font-semibold text-gray-900 dark:text-gray-100">
              You&apos;ve been unsubscribed
            </h1>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {email ? (
                <>
                  <strong>{email}</strong> has been added to the suppression list and will no longer receive campaign emails or follow-ups.
                </>
              ) : (
                "Your email has been added to the suppression list."
              )}
            </p>
          </>
        )}
        {status === "error" && (
          <>
            <AlertCircle className="mx-auto h-7 w-7 text-red-600" />
            <h1 className="text-base font-semibold text-gray-900 dark:text-gray-100">
              Could not unsubscribe
            </h1>
            <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
          </>
        )}
      </div>
    </div>
  );
}

export default function UnsubscribePage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-gray-50 text-xs text-gray-500 dark:bg-neutral-950">
          Loading...
        </div>
      }
    >
      <UnsubscribeInner />
    </React.Suspense>
  );
}
