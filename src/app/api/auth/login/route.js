import { NextResponse } from "next/server";
import {
  buildSessionCookie,
  createSessionToken,
  publicUser,
  verifyPassword
} from "@/lib/authStore";
import { findUserByEmail } from "@/lib/db";

export async function POST(req) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
    }

    const user = await findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const token = createSessionToken(user.id);
    const res = NextResponse.json({ user: publicUser(user) });
    res.cookies.set(buildSessionCookie(token));
    return res;
  } catch {
    return NextResponse.json({ error: "Sign in failed. Please try again." }, { status: 500 });
  }
}
