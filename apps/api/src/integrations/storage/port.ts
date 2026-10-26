import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { AppError } from "../../http/errors.js";

export type StoredObject = {
  externalId: string;
  provider: "LOCAL" | "CLOUDINARY";
};

export interface StoragePort {
  name: string;
  put(input: { schoolId: string; bytes: Buffer; extension: string }): Promise<StoredObject>;
  read(externalId: string): Promise<Buffer>;
  delete(externalId: string): Promise<void>;
}

function safeKey(externalId: string) {
  if (externalId.includes("..") || path.isAbsolute(externalId)) {
    throw new AppError(400, "Invalid image reference", "invalid_image");
  }
  return externalId;
}

export class LocalDiskStorage implements StoragePort {
  name = "local";

  constructor(private readonly root: string) {}

  async put(input: { schoolId: string; bytes: Buffer; extension: string }): Promise<StoredObject> {
    const externalId = path.posix.join(input.schoolId, `${randomUUID()}${input.extension}`);
    const full = path.join(this.root, externalId);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, input.bytes);
    return { externalId, provider: "LOCAL" };
  }

  async read(externalId: string): Promise<Buffer> {
    const full = path.join(this.root, safeKey(externalId));
    try {
      return await fs.readFile(full);
    } catch {
      throw new AppError(404, "Background image is missing", "not_found");
    }
  }

  async delete(externalId: string): Promise<void> {
    const full = path.join(this.root, safeKey(externalId));
    await fs.unlink(full).catch(() => undefined);
  }
}

/**
 * Cloudinary is the intended hosted adapter. Credentials stay in the environment
 * and are never returned to clients. Upload is refused until those values are set;
 * local disk is the default for development.
 */
export class CloudinaryStorageAdapter implements StoragePort {
  name = "cloudinary";

  async put(): Promise<StoredObject> {
    const cloud = process.env.CLOUDINARY_CLOUD_NAME;
    const key = process.env.CLOUDINARY_API_KEY;
    const secret = process.env.CLOUDINARY_API_SECRET;
    if (!cloud || !key || !secret) {
      throw new AppError(
        503,
        "Image storage is not configured. Set STORAGE_DRIVER=local or Cloudinary credentials.",
        "storage_unconfigured",
      );
    }
    throw new AppError(501, "Cloudinary upload is not enabled in this build", "not_implemented");
  }

  async read(): Promise<Buffer> {
    throw new AppError(501, "Cloudinary download is not enabled in this build", "not_implemented");
  }

  async delete(): Promise<void> {
    throw new AppError(501, "Cloudinary delete is not enabled in this build", "not_implemented");
  }
}

export function createStoragePort(): StoragePort {
  const driver = process.env.STORAGE_DRIVER ?? "local";
  if (driver === "cloudinary") return new CloudinaryStorageAdapter();
  const root = process.env.STORAGE_LOCAL_DIR ?? path.join(process.cwd(), "uploads", "branding");
  return new LocalDiskStorage(root);
}
