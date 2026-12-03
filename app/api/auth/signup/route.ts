import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { attachSessionCookie, hashPassword } from "@/lib/auth";
import { getUsersCollection, isMongoConfigured } from "@/lib/mongodb";
import type { UserAccount } from "@/types/lead";

const signupSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Enter a valid email address").max(200),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128),
  company: z.string().trim().max(120).optional(),
});

export async function POST(req: NextRequest) {
  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured" },
      { status: 503 }
    );
  }

  try {
    const raw = await req.json().catch(() => null);
    const parsed = signupSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid signup details" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const usersCol = await getUsersCollection();

    const existing = await usersCol.findOne(
      { email },
      { projection: { _id: 0, id: 1 } }
    );
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();
    const user: UserAccount = {
      id: `usr_${crypto.randomUUID()}`,
      email,
      name: parsed.data.name,
      company: parsed.data.company || undefined,
      passwordHash: await hashPassword(parsed.data.password),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await usersCol.insertOne(user);

    const res = NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          company: user.company,
        },
      },
      { status: 201 }
    );

    return await attachSessionCookie(res, {
      userId: user.id,
      email: user.email,
      name: user.name,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Signup failed";
    if (msg.includes("E11000")) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
