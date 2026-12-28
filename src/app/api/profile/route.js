import { NextResponse } from "next/server";
import {
  getAuthUserFromRequest,
  hashPassword,
  publicUser,
  verifyPassword
} from "@/lib/authStore";
import { updateUser } from "@/lib/db";

export async function PUT(req) {
  const authUser = await getAuthUserFromRequest(req);
  if (!authUser) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }

  try {
    const body = await req.json();
    const patch = {};

    if (body.newPassword) {
      const current = String(body.currentPassword || "");
      const next = String(body.newPassword || "");
      if (!verifyPassword(current, authUser.passwordHash)) {
        return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });
      }
      if (next.length < 6) {
        return NextResponse.json({ error: "New password must be at least 6 characters." }, { status: 400 });
      }
      patch.passwordHash = hashPassword(next);
    }

    if (typeof body.name === "string" && body.name.trim().length >= 2) {
      patch.name = body.name.trim().slice(0, 60);
    }
    if (typeof body.role === "string") {
      patch.role = body.role.trim().slice(0, 40) || "Developer";
    }
    if (typeof body.bio === "string") {
      patch.bio = body.bio.trim().slice(0, 220);
    }
    if (typeof body.accent === "string" && /^#[0-9a-fA-F]{6}$/.test(body.accent)) {
      patch.accent = body.accent;
    }
    if (body.defaults && typeof body.defaults === "object") {
      patch.defaults = {
        pageSize: ["a4", "letter"].includes(body.defaults.pageSize) ? body.defaults.pageSize : "a4",
        orientation: ["portrait", "landscape"].includes(body.defaults.orientation) ? body.defaults.orientation : "portrait",
        margin: ["narrow", "normal", "wide"].includes(body.defaults.margin) ? body.defaults.margin : "normal",
        theme: ["modern", "editorial", "minimal"].includes(body.defaults.theme) ? body.defaults.theme : "modern",
        includeFooter: Boolean(body.defaults.includeFooter),
        includeWebImages: Boolean(body.defaults.includeWebImages)
      };
    }

    const updated = await updateUser(authUser.id, patch);
    if (!updated) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }
    return NextResponse.json({ user: publicUser(updated) });
  } catch {
    return NextResponse.json({ error: "Failed to update profile." }, { status: 500 });
  }
}
