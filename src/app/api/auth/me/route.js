import { NextResponse } from "next/server";
import { getAuthUserFromRequest, publicUser } from "@/lib/authStore";

export async function GET(req) {
  const user = await getAuthUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ user: null });
  }
  return NextResponse.json({ user: publicUser(user) });
}
