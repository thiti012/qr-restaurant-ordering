import fs from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const { mockSet } = vi.hoisted(() => ({
  mockSet: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@netlify/blobs", () => ({
  getStore: vi.fn(() => ({
    set: mockSet,
  })),
}));

import {
  getLocalUploadsDir,
  uploadImageBuffer,
  UploadValidationError,
} from "@/lib/storage";

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

describe("uploadImageBuffer", () => {
  const originalEnv = { ...process.env };
  const createdFiles: string[] = [];

  afterEach(async () => {
    process.env = { ...originalEnv };
    mockSet.mockClear();
    for (const file of createdFiles.splice(0)) {
      await fs.unlink(file).catch(() => undefined);
    }
  });

  it("rejects non-image mime types", async () => {
    await expect(
      uploadImageBuffer({ buffer: Buffer.from("x"), mimeType: "text/plain" }),
    ).rejects.toBeInstanceOf(UploadValidationError);
  });

  it("rejects mismatched content", async () => {
    await expect(
      uploadImageBuffer({
        buffer: Buffer.from("notpng-data"),
        mimeType: "image/png",
      }),
    ).rejects.toBeInstanceOf(UploadValidationError);
  });

  it("stores valid PNG locally when not on Netlify", async () => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.NETLIFY;
    delete process.env.NETLIFY_BLOBS_CONTEXT;

    const result = await uploadImageBuffer({
      buffer: VALID_PNG,
      mimeType: "image/png",
      folder: "logo",
    });

    expect(result.storage).toBe("local");
    expect(result.url).toMatch(/^\/api\/uploads\/logo-[a-f0-9-]+\.png$/);

    const filename = result.url.replace("/api/uploads/", "");
    const fullPath = path.join(getLocalUploadsDir(), filename);
    createdFiles.push(fullPath);

    const written = await fs.readFile(fullPath);
    expect(written.equals(VALID_PNG)).toBe(true);
  });

  it("stores valid PNG in Netlify Blobs when running on Netlify", async () => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    process.env.NETLIFY = "true";

    const result = await uploadImageBuffer({
      buffer: VALID_PNG,
      mimeType: "image/png",
      folder: "menu",
    });

    expect(result.storage).toBe("blobs");
    expect(result.url).toMatch(/^\/api\/uploads\/menu-[a-f0-9-]+\.png$/);
    expect(mockSet).toHaveBeenCalledTimes(1);
    expect(mockSet.mock.calls[0][0]).toMatch(/^menu-[a-f0-9-]+\.png$/);
    expect(mockSet.mock.calls[0][2]).toEqual({
      metadata: { contentType: "image/png" },
    });
  });
});
