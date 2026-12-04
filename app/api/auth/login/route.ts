import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { attachSessionCookie, verifyPassword } from "@/lib/auth";
import { getUsersCollection, isMongoConfigured } from "@/lib/mongodb";
import {
  DEFAULT_OWNER_EMAIL,
  DEFAULT_OWNER_PASSWORD,
  ensureDefaultAccountAndData,
} from "@/lib/seed";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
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
    const parsed = loginSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid credentials" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    if (
      email === DEFAULT_OWNER_EMAIL &&
      parsed.data.password === DEFAULT_OWNER_PASSWORD
    ) {
      await ensureDefaultAccountAndData();
    }

    const usersCol = await getUsersCollection();
    const user = await usersCol.findOne(
      { email },
      { projection: { _id: 0 } }
    );

    if (!user) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const res = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        company: user.company,
      },
    });

    return await attachSessionCookie(res, {
      userId: user.id,
      email: user.email,
      name: user.name,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Login failed" },
      { status: 500 }
    );
  }
}
