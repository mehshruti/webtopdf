import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  buildSessionCookie,
  createSessionToken,
  hashPassword,
  publicUser
} from "@/lib/authStore";
import { createUser, findUserByEmail } from "@/lib/db";

export async function POST(req) {
  try {
    const body = await req.json();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const role = String(body.role || "Developer").trim().slice(0, 40);

    if (name.length < 2) {
      return NextResponse.json({ error: "Please enter your full name (at least 2 characters)." }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters." }, { status: 400 });
    }

    const existing = await findUserByEmail(email);
    if (existing) {
      return NextResponse.json({ error: "An account with this email already exists. Please Sign In." }, { status: 409 });
    }

    const user = await createUser({
      id: crypto.randomUUID(),
      name: name.slice(0, 60),
      email,
      passwordHash: hashPassword(password),
      role: role || "Developer"
    });

    const token = createSessionToken(user.id);
    const res = NextResponse.json({ user: publicUser(user) }, { status: 201 });
    res.cookies.set(buildSessionCookie(token));
    return res;
  } catch (err) {
    return NextResponse.json({ error: "Could not create account. " + (err?.message || "") }, { status: 500 });
  }
}
