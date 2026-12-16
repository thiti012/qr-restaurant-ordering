import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { getStore } from "@netlify/blobs";
import { createClient } from "@supabase/supabase-js";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export class UploadValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function matchesMagicBytes(mime: string, buf: Buffer): boolean {
  if (mime === "image/jpeg") {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === "image/png") {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (mime === "image/webp") {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

export function getLocalUploadsDir(): string {
  return path.resolve(process.cwd(), ".local-uploads");
}

export async function uploadImageBuffer(params: {
  buffer: Buffer;
  mimeType: string;
  folder?: string;
}): Promise<{ url: string; storage: "supabase" | "blobs" | "local" }> {
  const { buffer, mimeType, folder = "menu" } = params;

  const ext = ALLOWED_MIME_EXTENSIONS[mimeType];
  if (!ext) {
    throw new UploadValidationError(
      "รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WebP เท่านั้น",
      400,
    );
  }

  if (buffer.byteLength === 0) {
    throw new UploadValidationError("ไฟล์รูปภาพว่างเปล่า", 400);
  }

  if (buffer.byteLength > MAX_FILE_SIZE_BYTES) {
    throw new UploadValidationError(
      "ขนาดไฟล์รูปภาพต้องไม่เกิน 5 MB",
      400,
    );
  }

  if (!matchesMagicBytes(mimeType, buffer)) {
    throw new UploadValidationError(
      "เนื้อหาไฟล์ไม่ตรงกับประเภทรูปภาพที่ระบุ",
      400,
    );
  }

  const safeFolder = folder.replace(/[^a-zA-Z0-9_-]/g, "") || "menu";
  const filename = `${safeFolder}-${crypto.randomUUID()}.${ext}`;

  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || "menu-images";

  if (supabaseUrl && supabaseKey) {
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false },
    });
    const objectPath = `${safeFolder}/${filename}`;
    const { error } = await supabase.storage
      .from(bucket)
      .upload(objectPath, buffer, {
        contentType: mimeType,
        upsert: false,
      });

    if (error) {
      throw new Error(`Supabase Storage upload failed: ${error.message}`);
    }

    const { data } = supabase.storage.from(bucket).getPublicUrl(objectPath);
    return { url: data.publicUrl, storage: "supabase" };
  }

  if (process.env.NETLIFY || process.env.NETLIFY_BLOBS_CONTEXT) {
    const store = getStore("uploads");
    await store.set(filename, buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer, {
      metadata: { contentType: mimeType },
    });
    return { url: `/api/uploads/${filename}`, storage: "blobs" };
  }

  const dir = getLocalUploadsDir();
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, filename), buffer);

  return {
    url: `/api/uploads/${filename}`,
    storage: "local",
  };
}
