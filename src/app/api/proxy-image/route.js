import { getAuthUserFromRequest } from "@/lib/authStore";
import { NextResponse } from "next/server";
import { safePublicUrl } from "@/lib/urlGuard";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB safety limit

export async function GET(req) {
  const user = await getAuthUserFromRequest(req);
  if (!user) {
    return new NextResponse("Please sign in first", { status: 401 });
  }
  const rawUrl = req.nextUrl.searchParams.get("url");
  const rawRef = req.nextUrl.searchParams.get("ref");
  const parsed = safePublicUrl(rawUrl);
  if (!parsed) {
    return new NextResponse("Invalid or blocked image URL", { status: 403 });
  }

  const refParsed = rawRef ? safePublicUrl(rawRef) : null;
  const refererHeader = refParsed ? refParsed.origin + "/" : parsed.origin + "/";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(parsed.href, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Vellum/1.0 (educational project)",
        Referer: refererHeader,
        Accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8"
      },
      redirect: "follow"
    });

    if (!res.ok) {
      return new NextResponse(`Image upstream error (${res.status})`, { status: 502 });
    }

    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (!contentType.startsWith("image/")) {
      return new NextResponse("Not an image", { status: 415 });
    }

    const buf = await res.arrayBuffer();
    if (buf.byteLength > MAX_BYTES) {
      return new NextResponse("Image too large", { status: 413 });
    }

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=3600"
      }
    });
  } catch {
    return new NextResponse("Failed to load image", { status: 502 });
  } finally {
    clearTimeout(timer);
  }
}
