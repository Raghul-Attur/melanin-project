import { NextRequest, NextResponse } from "next/server";

// Server-side only — never exposed to the browser
const FASTAPI = process.env.FASTAPI_URL ?? "http://localhost:8000";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: "Invalid JSON body" }, { status: 400 });
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${FASTAPI}/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not reach analysis service";
    return NextResponse.json({ detail: msg }, { status: 502 });
  }

  const data = await upstream.json().catch(() => ({ detail: "Bad response from analysis service" }));
  return NextResponse.json(data, { status: upstream.status });
}
