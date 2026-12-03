import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_BUSINESS_PROFILE } from "@/lib/config";
import { requireAuth } from "@/lib/auth";
import { getWorkspaceSettingsCollection, isMongoConfigured } from "@/lib/mongodb";

const clientTypeSchema = z.enum([
  "local_brand",
  "creator",
  "coach",
  "youtuber",
  "agency",
]);

const businessProfileSchema = z.object({
  businessName: z.string().trim().max(120).default(""),
  offer: z.string().trim().min(1).max(500),
  valueProposition: z.string().trim().max(800).default(""),
  idealCustomer: z.string().trim().max(800).default(""),
  niches: z.array(z.string().trim().min(1).max(80)).min(1).max(8),
  clientTypes: z.array(clientTypeSchema).min(1).max(5),
  tone: z.string().trim().min(1).max(80),
});

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  if (!isMongoConfigured()) {
    return NextResponse.json({ profile: DEFAULT_BUSINESS_PROFILE });
  }

  try {
    const settings = await getWorkspaceSettingsCollection();
    const doc = await settings.findOne(
      { workspaceId: auth.user.userId },
      { projection: { _id: 0, businessProfile: 1 } }
    );
    return NextResponse.json({
      profile: {
        ...DEFAULT_BUSINESS_PROFILE,
        ...doc?.businessProfile,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load business details",
      },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured" },
      { status: 503 }
    );
  }

  try {
    const raw = await req.json().catch(() => null);
    const parsed = businessProfileSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message || "Invalid business details",
        },
        { status: 400 }
      );
    }

    const profile = {
      ...parsed.data,
      niches: parsed.data.niches.map((niche) => niche.trim()).filter(Boolean),
    };
    const settings = await getWorkspaceSettingsCollection();
    await settings.updateOne(
      { workspaceId: auth.user.userId },
      {
        $set: {
          businessProfile: profile,
          updatedAt: new Date().toISOString(),
        },
      },
      { upsert: true }
    );

    return NextResponse.json({ profile });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to save business details",
      },
      { status: 500 }
    );
  }
}
