import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getUsersCollection, isMongoConfigured } from "@/lib/mongodb";

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  if (!isMongoConfigured()) {
    return NextResponse.json({
      user: {
        id: session.userId,
        email: session.email,
        name: session.name,
      },
    });
  }

  try {
    const usersCol = await getUsersCollection();
    const user = await usersCol.findOne(
      { id: session.userId },
      { projection: { _id: 0, id: 1, email: 1, name: 1, company: 1 } }
    );
    if (!user) {
      return NextResponse.json({ user: null }, { status: 401 });
    }
    return NextResponse.json({ user });
  } catch {
    return NextResponse.json({
      user: {
        id: session.userId,
        email: session.email,
        name: session.name,
      },
    });
  }
}
