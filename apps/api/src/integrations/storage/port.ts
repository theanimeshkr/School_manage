export interface StoragePort {
  name: string;
}

export class CloudinaryStorageAdapter implements StoragePort {
  name = "cloudinary";
}

export function createStoragePort(): StoragePort {
  return new CloudinaryStorageAdapter();
}
