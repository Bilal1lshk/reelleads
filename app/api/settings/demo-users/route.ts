import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, requireAuth, type SessionPayload } from "@/lib/auth";
import {
  getAutopilotRunsCollection,
  getCampaignEmailsCollection,
  getCampaignsCollection,
  getLeadsCollection,
  getPasswordResetsCollection,
  getPendingLeadsCollection,
  getSavedSearchesCollection,
  getSavedViewsCollection,
  getSearchRunsCollection,
  getSuppressionCollection,
  getUsersCollection,
  getWorkspaceSettingsCollection,
  isMongoConfigured,
} from "@/lib/mongodb";
import {
  DEFAULT_OWNER_EMAIL,
  DEFAULT_OWNER_USER_ID,
  seedDemoWorkspaceData,
} from "@/lib/seed";
import {
  DEMO_WORKSPACE_LEAD_LIMIT,
  isAdminAccount,
  resolveAccountLeadLimit,
} from "@/lib/workspace-limits";
import type { UserAccount } from "@/types/lead";

const createDemoUserSchema = z.object({
  name: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  email: z
    .string()
    .trim()
    .email()
    .max(200)
    .transform((email) => email.toLowerCase()),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128),
});

async function requireAdminSession(user: SessionPayload): Promise<boolean> {
  if (
    user.userId === DEFAULT_OWNER_USER_ID ||
    user.email.toLowerCase() === DEFAULT_OWNER_EMAIL
  ) {
    return true;
  }
  if (!isMongoConfigured()) return false;
  const usersCol = await getUsersCollection();
  const account = await usersCol.findOne(
    { id: user.userId },
    {
      projection: {
        _id: 0,
        id: 1,
        email: 1,
        company: 1,
        role: 1,
        isDemo: 1,
      },
    }
  );
  return isAdminAccount(account);
}

async function removeDemoWorkspaceData(workspaceId: string): Promise<void> {
  const collections = await Promise.all([
    getLeadsCollection(),
    getPendingLeadsCollection(),
    getCampaignsCollection(),
    getCampaignEmailsCollection(),
    getSuppressionCollection(),
    getSearchRunsCollection(),
    getSavedViewsCollection(),
    getSavedSearchesCollection(),
    getAutopilotRunsCollection(),
    getWorkspaceSettingsCollection(),
  ]);
  await Promise.all([
    ...collections.map((collection) => collection.deleteMany({ workspaceId })),
    getPasswordResetsCollection().then((col) => col.deleteMany({ userId: workspaceId })),
  ]);
}

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  if (!(await requireAdminSession(auth.user))) {
    return NextResponse.json({ error: "Owner access required" }, { status: 403 });
  }
  if (!isMongoConfigured()) {
    return NextResponse.json({ demoUsers: [] });
  }

  try {
    const [usersCol, leadsCol] = await Promise.all([
      getUsersCollection(),
      getLeadsCollection(),
    ]);

    const accounts = await usersCol
      .find(
        {
          id: { $ne: DEFAULT_OWNER_USER_ID },
          email: { $ne: DEFAULT_OWNER_EMAIL },
          $or: [
            { isDemo: true },
            { role: "demo" },
            { company: "NicheLeads Demo" },
          ],
        },
        {
          projection: {
            _id: 0,
            id: 1,
            name: 1,
            email: 1,
            company: 1,
            role: 1,
            isDemo: 1,
            leadLimit: 1,
            createdAt: 1,
          },
        }
      )
      .sort({ createdAt: -1 })
      .toArray();

    const ids = accounts.map((a) => a.id);
    const counts =
      ids.length > 0
        ? await leadsCol
            .aggregate<{ _id: string; count: number }>([
              { $match: { workspaceId: { $in: ids } } },
              { $group: { _id: "$workspaceId", count: { $sum: 1 } } },
            ])
            .toArray()
        : [];
    const countMap = new Map(counts.map((c) => [c._id, c.count]));

    const demoUsers = accounts.map((account) => ({
      id: account.id,
      name: account.name,
      email: account.email,
      createdAt: account.createdAt,
      leadCount: countMap.get(account.id) ?? 0,
      leadLimit: resolveAccountLeadLimit(account) ?? DEMO_WORKSPACE_LEAD_LIMIT,
    }));

    return NextResponse.json(
      { demoUsers },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load demo accounts",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  if (!(await requireAdminSession(auth.user))) {
    return NextResponse.json({ error: "Owner access required" }, { status: 403 });
  }
  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured" },
      { status: 503 }
    );
  }

  try {
    const raw = await req.json();
    const parsed = createDemoUserSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid demo user details" },
        { status: 400 }
      );
    }

    const usersCol = await getUsersCollection();
    const existing = await usersCol.findOne(
      { email: parsed.data.email },
      { projection: { _id: 0, id: 1 } }
    );
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();
    const password = parsed.data.password;
    const derivedName =
      parsed.data.name ||
      parsed.data.email.split("@")[0]?.trim() ||
      "Demo User";
    const user: UserAccount = {
      id: `usr_${randomUUID()}`,
      email: parsed.data.email,
      name: derivedName.length >= 2 ? derivedName : "Demo User",
      company: "NicheLeads Demo",
      role: "demo",
      isDemo: true,
      leadLimit: DEMO_WORKSPACE_LEAD_LIMIT,
      passwordHash: await hashPassword(password),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await usersCol.insertOne(user);

    let sampleData: Awaited<ReturnType<typeof seedDemoWorkspaceData>>;
    try {
      sampleData = await seedDemoWorkspaceData(user.id);
    } catch (seedError) {
      const cleanupResults = await Promise.allSettled([
        removeDemoWorkspaceData(user.id),
        usersCol.deleteOne({ id: user.id }),
      ]);
      for (const result of cleanupResults) {
        if (result.status === "rejected") {
          console.error(
            "Failed to clean up incomplete demo account:",
            result.reason
          );
        }
      }
      throw seedError;
    }

    return NextResponse.json(
      {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          isDemo: true,
          leadLimit: DEMO_WORKSPACE_LEAD_LIMIT,
        },
        password,
        sampleData,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create demo account";
    if (message.includes("E11000")) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  if (!(await requireAdminSession(auth.user))) {
    return NextResponse.json({ error: "Owner access required" }, { status: 403 });
  }
  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured" },
      { status: 503 }
    );
  }

  const id = req.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Demo user id is required" }, { status: 400 });
  }
  if (id === DEFAULT_OWNER_USER_ID || id === auth.user.userId) {
    return NextResponse.json(
      { error: "Cannot delete owner account" },
      { status: 400 }
    );
  }

  try {
    const usersCol = await getUsersCollection();
    const target = await usersCol.findOne(
      {
        id,
        email: { $ne: DEFAULT_OWNER_EMAIL },
        $or: [
          { isDemo: true },
          { role: "demo" },
          { company: "NicheLeads Demo" },
        ],
      },
      { projection: { _id: 0, id: 1 } }
    );
    if (!target) {
      return NextResponse.json({ error: "Demo user not found" }, { status: 404 });
    }

    await removeDemoWorkspaceData(id);
    await usersCol.deleteOne({ id });

    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to delete demo account",
      },
      { status: 500 }
    );
  }
}
