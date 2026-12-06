"use client";

import * as React from "react";
import Link from "next/link";
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Mail, Search, Users, Workflow } from "lucide-react";
import { getLeads, updateLead } from "@/lib/api";
import { useLeadsStore } from "@/lib/store";
import {
  cn,
  LEAD_STATUS_LABELS,
  PIPELINE_STATUSES,
  PLATFORM_LABELS,
} from "@/lib/utils";
import type { Lead, LeadStatus } from "@/types/lead";
import { ScoreBadge } from "@/components/score-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { LeadDetailDrawer } from "@/components/lead-detail-drawer";
import { useToast } from "@/components/providers";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";

const STAGE_DOT: Record<LeadStatus, string> = {
  new: "bg-stone-400",
  contacted: "bg-sky-500",
  replied: "bg-amber-500",
  meeting_booked: "bg-violet-500",
  sample_sent: "bg-cyan-600",
  call_booked: "bg-indigo-500",
  won: "bg-emerald-600",
  lost: "bg-rose-400",
  not_fit: "bg-stone-300",
};

function PipelineCard({
  lead,
  onOpen,
}: {
  lead: Lead;
  onOpen: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: lead.id,
      data: { status: lead.status },
    });

  const style: React.CSSProperties = transform
    ? { transform: CSS.Translate.toString(transform) }
    : {};

  const dueDate = lead.nextFollowUpAt?.slice(0, 10);
  const isOverdue =
    Boolean(dueDate) && dueDate! < new Date().toISOString().slice(0, 10);

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => onOpen(lead.id)}
      className={cn(
        "group cursor-grab space-y-1.5 rounded-lg border border-border bg-card p-2.5 shadow-card transition-all active:cursor-grabbing",
        "hover:border-foreground/20 hover:shadow-card-hover",
        isDragging && "shadow-lg ring-2 ring-brand/40"
      )}
    >
      <div className="flex items-start justify-between gap-1.5">
        <p className="min-w-0 flex-1 truncate text-[12.5px] font-medium leading-5 text-foreground">
          {lead.name}
        </p>
        <ScoreBadge score={lead.score} />
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] text-muted-foreground">
          {lead.sourcePlatform
            ? PLATFORM_LABELS[lead.sourcePlatform] || lead.sourcePlatform
            : "Manual"}
        </span>
        <div className="flex shrink-0 items-center gap-1.5 text-muted-foreground/70">
          {lead.email ? <Mail className="h-3 w-3" strokeWidth={1.8} /> : null}
          {dueDate ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 text-[10.5px] tabular-nums",
                isOverdue ? "font-medium text-rose-600 dark:text-rose-400" : ""
              )}
              title={isOverdue ? "Follow-up overdue" : "Next follow-up"}
            >
              <CalendarClock className="h-3 w-3" strokeWidth={1.8} />
              {dueDate.slice(5)}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function PipelineColumn({
  status,
  leads,
  onOpen,
}: {
  status: LeadStatus;
  leads: Lead[];
  onOpen: (id: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex w-[264px] shrink-0 flex-col rounded-xl border border-border bg-muted/40 transition-colors",
        isOver && "border-brand/50 bg-brand-soft/40 ring-1 ring-brand/30"
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/80 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn("h-1.5 w-1.5 shrink-0 rounded-full", STAGE_DOT[status])}
          />
          <span className="truncate text-[12px] font-semibold text-foreground">
            {LEAD_STATUS_LABELS[status]}
          </span>
        </div>
        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-card px-1 text-[11px] font-medium tabular-nums text-muted-foreground ring-1 ring-border">
          {leads.length}
        </span>
      </div>

      <div className="max-h-[calc(100dvh-17rem)] min-h-[140px] flex-1 space-y-1.5 overflow-y-auto p-2 scrollbar-thin">
        {leads.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border/80 px-3 py-6 text-center text-[11.5px] text-muted-foreground/70">
            Drop a lead here
          </p>
        ) : (
          leads.map((lead) => (
            <PipelineCard key={lead.id} lead={lead} onOpen={onOpen} />
          ))
        )}
      </div>
    </div>
  );
}

export default function PipelinePage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { workspaceId, openDrawer } = useLeadsStore();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const queryKey = ["leads", "pipeline", workspaceId];
  const { data: leads = [], isLoading } = useQuery({
    queryKey,
    queryFn: () =>
      getLeads({
        workspaceId,
        sortBy: "score",
        sortDir: "desc",
        showLowScore: true,
        pageSize: 200,
      }),
  });

  const moveMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: LeadStatus }) =>
      updateLead(id, { status }),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<Lead[]>(queryKey);
      queryClient.setQueryData<Lead[]>(queryKey, (old) =>
        (old ?? []).map((l) => (l.id === id ? { ...l, status } : l))
      );
      return { prev };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      notify("Saved");
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKey, ctx.prev);
      notify("Failed to move lead", "error");
    },
  });

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const nextStatus = over.id as LeadStatus;
    if (!PIPELINE_STATUSES.includes(nextStatus)) return;
    const lead = leads.find((l) => l.id === active.id);
    if (!lead || lead.status === nextStatus) return;
    moveMutation.mutate({ id: lead.id, status: nextStatus });
  };

  const activeCount = leads.filter((l) => l.status === "replied").length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pipeline"
        description="Drag leads between stages as the conversation moves forward."
        actions={
          <>
            <Badge variant="outline" className="gap-1.5">
              <Workflow className="h-3 w-3" strokeWidth={1.8} />
              {leads.length} in pipeline
            </Badge>
            <Button size="sm" asChild>
              <Link href="/search">
                <Search className="h-3.5 w-3.5" strokeWidth={1.8} />
                Find leads
              </Link>
            </Button>
          </>
        }
      >
        {activeCount > 0 ? (
          <p className="flex items-center gap-1.5 pt-1 text-[12px] text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            {activeCount} {activeCount === 1 ? "reply" : "replies"} waiting on
            you
          </p>
        ) : null}
      </PageHeader>

      {isLoading ? (
        <div className="flex gap-3 overflow-hidden">
          {PIPELINE_STATUSES.map((s) => (
            <div key={s} className="w-[264px] shrink-0 space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ))}
        </div>
      ) : leads.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No leads in the pipeline yet"
          description="Find prospects, then drag them between stages to track every conversation."
          action={
            <Button size="sm" asChild>
              <Link href="/search">
                <Search className="h-3.5 w-3.5" strokeWidth={1.8} />
                Find leads
              </Link>
            </Button>
          }
        />
      ) : (
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-3 scrollbar-thin">
            {PIPELINE_STATUSES.map((status) => (
              <PipelineColumn
                key={status}
                status={status}
                leads={leads.filter((l) => l.status === status)}
                onOpen={openDrawer}
              />
            ))}
          </div>
        </DndContext>
      )}

      <LeadDetailDrawer />
    </div>
  );
}
