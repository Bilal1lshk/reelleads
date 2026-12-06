import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getUsersCollection, isMongoConfigured } from "@/lib/mongodb";
import {
  DEFAULT_OWNER_EMAIL,
  DEFAULT_OWNER_USER_ID,
  ensureDefaultAccountAndData,
} from "@/lib/seed";
import {
  isAdminAccount,
  isDemoAccount,
  resolveAccountLeadLimit,
} from "@/lib/workspace-limits";

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  const isDefaultOwner =
    session.userId === DEFAULT_OWNER_USER_ID ||
    session.email.toLowerCase() === DEFAULT_OWNER_EMAIL;

  if (!isMongoConfigured()) {
    return NextResponse.json({
      user: {
        id: session.userId,
        email: session.email,
        name: session.name,
        isOwner: isDefaultOwner,
        isDemo: false,
        leadLimit: null,
      },
    });
  }

  try {
    const usersCol = await getUsersCollection();
    const projection = {
      _id: 0,
      id: 1,
      email: 1,
      name: 1,
      company: 1,
      role: 1,
      isDemo: 1,
      leadLimit: 1,
    };

    let user = await usersCol.findOne({ id: session.userId }, { projection });
    if (!user && isDefaultOwner) {
      await ensureDefaultAccountAndData();
      user = await usersCol.findOne(
        { email: DEFAULT_OWNER_EMAIL },
        { projection }
      );
    }

    if (!user) {
      return NextResponse.json({ user: null }, { status: 401 });
    }

    const isDemo = isDemoAccount(user);
    const isOwner = !isDemo && isAdminAccount(user);
    const leadLimit = isDemo ? resolveAccountLeadLimit(user) : null;
    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        company: user.company,
        isOwner,
        isDemo,
        leadLimit,
      },
    });
  } catch {
    return NextResponse.json({
      user: {
        id: session.userId,
        email: session.email,
        name: session.name,
        isOwner: isDefaultOwner,
        isDemo: false,
        leadLimit: null,
      },
    });
  }
}
