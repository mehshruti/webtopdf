import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAuthUserFromRequest } from "@/lib/authStore";
import { createExport, deleteExportById, deleteExportsByUser, listExportsByUser } from "@/lib/db";

export async function GET(req) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ exports: [] });
  const exportsList = await listExportsByUser(user.id);
  return NextResponse.json({ exports: exportsList });
}

export async function POST(req) {
  const user = await getAuthUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = await req.json();
    const entry = await createExport({
      id: crypto.randomUUID(),
      userId: user.id,
      filename: String(body.filename || "document.pdf").slice(0, 120),
      mode: String(body.mode || "URL").slice(0, 20),
      pages: Math.max(1, Number(body.pages) || 1),
      pageSize: String(body.pageSize || "A4 • portrait").slice(0, 40),
      sourceUrl: String(body.sourceUrl || "").slice(0, 300)
    });
    return NextResponse.json({ entry }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to save export" }, { status: 500 });
  }
}

export async function DELETE(req) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = req.nextUrl.searchParams.get("id");
  if (id) {
    await deleteExportById(user.id, id);
  } else {
    await deleteExportsByUser(user.id);
  }
  return NextResponse.json({ ok: true });
}
