"use client";

import * as React from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { FEATURE_REVIEW_BEFORE_SAVE } from "@/lib/config";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { PendingReviewList } from "@/components/pending-review-list";

export default function ReviewPage() {
  const [stats, setStats] = React.useState<{
    total: number;
    newCount: number;
    duplicateCount: number;
  }>({ total: 0, newCount: 0, duplicateCount: 0 });

  if (!FEATURE_REVIEW_BEFORE_SAVE) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <PageHeader
          title="Review"
          description="Review before saving is currently disabled."
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader
        title="Review leads"
        description={
          stats.total > 0
            ? `${stats.total} pending (${stats.newCount} new, ${stats.duplicateCount} already in your CRM)`
            : "Approve or discard leads from recent searches before saving them to your CRM."
        }
        actions={
          <Button size="sm" variant="outline" asChild>
            <Link href="/search">
              <Search className="h-3.5 w-3.5" strokeWidth={1.8} />
              New search
            </Link>
          </Button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
        <PendingReviewList mode="page" onStatsChange={setStats} />
      </div>
    </div>
  );
}
