import { NextResponse } from "next/server";
import { getDbHealth } from "@/lib/db";

export async function GET() {
  const health = await getDbHealth();
  return NextResponse.json(health, { status: health.connected ? 200 : 503 });
}
