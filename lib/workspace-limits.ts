import {
  buildDedupeKey,
  getLeadsCollection,
  getUsersCollection,
  isMongoConfigured,
} from "@/lib/mongodb";
import { DEFAULT_OWNER_EMAIL, DEFAULT_OWNER_USER_ID } from "@/lib/seed";
import type { Lead, UserAccount } from "@/types/lead";

export const DEMO_WORKSPACE_LEAD_LIMIT = 100;

export interface WorkspaceLeadQuota {
  isDemo: boolean;
  leadLimit: number | null;
  currentCount: number;
  remaining: number | null;
}

export function isDemoAccount(user?: Partial<UserAccount> | null): boolean {
  if (!user) return false;
  if (
    user.id === DEFAULT_OWNER_USER_ID ||
    user.email?.toLowerCase() === DEFAULT_OWNER_EMAIL ||
    user.role === "owner"
  ) {
    return false;
  }
  return Boolean(
    user.isDemo === true ||
      user.role === "demo" ||
      user.company === "NicheLeads Demo"
  );
}

export function isAdminAccount(user?: Partial<UserAccount> | null): boolean {
  if (!user) return false;
  if (
    user.id === DEFAULT_OWNER_USER_ID ||
    user.email?.toLowerCase() === DEFAULT_OWNER_EMAIL ||
    user.role === "owner"
  ) {
    return true;
  }
  return !isDemoAccount(user);
}

export function resolveAccountLeadLimit(
  user?: Partial<UserAccount> | null
): number | null {
  if (!isDemoAccount(user)) return null;
  if (
    typeof user?.leadLimit === "number" &&
    Number.isFinite(user.leadLimit) &&
    user.leadLimit > 0
  ) {
    return Math.floor(user.leadLimit);
  }
  return DEMO_WORKSPACE_LEAD_LIMIT;
}

export function invalidateOverviewCache(workspaceId: string): void {
  try {
    (
      globalThis as unknown as {
        _overviewCache?: Map<string, unknown>;
      }
    )._overviewCache?.delete(workspaceId);
  } catch {
    // ignore cache cleanup failures
  }
}

export async function getWorkspaceLeadQuota(
  workspaceId: string
): Promise<WorkspaceLeadQuota> {
  if (!isMongoConfigured() || !workspaceId || workspaceId === DEFAULT_OWNER_USER_ID) {
    return {
      isDemo: false,
      leadLimit: null,
      currentCount: 0,
      remaining: null,
    };
  }

  const [usersCol, leadsCol] = await Promise.all([
    getUsersCollection(),
    getLeadsCollection(),
  ]);

  const user = await usersCol.findOne(
    { id: workspaceId },
    {
      projection: {
        _id: 0,
        id: 1,
        email: 1,
        company: 1,
        role: 1,
        isDemo: 1,
        leadLimit: 1,
      },
    }
  );

  const leadLimit = resolveAccountLeadLimit(user);
  if (leadLimit === null) {
    return {
      isDemo: false,
      leadLimit: null,
      currentCount: 0,
      remaining: null,
    };
  }

  const currentCount = await leadsCol.countDocuments({ workspaceId });
  return {
    isDemo: true,
    leadLimit,
    currentCount,
    remaining: Math.max(0, leadLimit - currentCount),
  };
}

export async function filterLeadsWithinWorkspaceQuota<T extends Lead>(
  workspaceId: string,
  leads: T[]
): Promise<{
  allowedLeads: T[];
  skippedLimitCount: number;
  quota: WorkspaceLeadQuota;
}> {
  const quota = await getWorkspaceLeadQuota(workspaceId);
  if (!quota.isDemo || quota.leadLimit === null || leads.length === 0) {
    return {
      allowedLeads: leads,
      skippedLimitCount: 0,
      quota,
    };
  }

  const leadsCol = await getLeadsCollection();
  const keys = leads.map((lead) => lead.dedupeKey || buildDedupeKey(lead));
  const existingDocs = await leadsCol
    .find(
      { workspaceId, dedupeKey: { $in: keys } },
      { projection: { _id: 0, dedupeKey: 1 } }
    )
    .toArray();

  const existingKeys = new Set(
    existingDocs.map((doc) => doc.dedupeKey).filter((k): k is string => Boolean(k))
  );
  const seenNewKeys = new Set<string>();
  let remaining = quota.remaining ?? 0;

  const allowedLeads: T[] = [];
  let skippedLimitCount = 0;

  for (let idx = 0; idx < leads.length; idx += 1) {
    const lead = leads[idx];
    const key = keys[idx];
    if (existingKeys.has(key) || seenNewKeys.has(key)) {
      allowedLeads.push(lead);
      continue;
    }
    if (remaining > 0) {
      seenNewKeys.add(key);
      remaining -= 1;
      allowedLeads.push(lead);
    } else {
      skippedLimitCount += 1;
    }
  }

  return {
    allowedLeads,
    skippedLimitCount,
    quota,
  };
}

export function buildDemoLimitErrorMessage(leadLimit = DEMO_WORKSPACE_LEAD_LIMIT): string {
  return `Demo workspace limit reached (${leadLimit} leads max). Delete existing leads to add more.`;
}
