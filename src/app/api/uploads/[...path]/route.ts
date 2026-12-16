import fs from "node:fs/promises";
import path from "node:path";
import { getStore } from "@netlify/blobs";
import { NextResponse } from "next/server";
import { getLocalUploadsDir } from "@/lib/storage";

export const dynamic = "force-dynamic";

const SAFE_FILENAME_REGEX = /^[a-zA-Z0-9._-]+$/;

const CONTENT_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path: segments } = await context.params;
  if (!segments || segments.length !== 1) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const filename = segments[0];
  if (
    !SAFE_FILENAME_REGEX.test(filename) ||
    filename.includes("..") ||
    filename.startsWith(".")
  ) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  const ext = path.extname(filename).toLowerCase();
  const contentType = CONTENT_TYPES[ext];
  if (!contentType) {
    return NextResponse.json({ error: "Unsupported file" }, { status: 400 });
  }

  if (process.env.NETLIFY || process.env.NETLIFY_BLOBS_CONTEXT) {
    try {
      const data = await getStore("uploads").get(filename, {
        type: "arrayBuffer",
      });
      if (data) {
        return new NextResponse(data, {
          status: 200,
          headers: {
            "Content-Type": contentType,
            "Cache-Control": "public, max-age=31536000, immutable",
          },
        });
      }
    } catch (error) {
      console.error("blob read failed:", error);
    }
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const filePath = path.join(getLocalUploadsDir(), filename);
  try {
    const buffer = await fs.readFile(filePath);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
