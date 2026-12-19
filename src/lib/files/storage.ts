import {
  CreateBucketCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Readable } from "node:stream";

const BUCKET = process.env.S3_BUCKET || "terasandi";

// Presigned URLs are signed for S3_ENDPOINT, so it must be reachable from the
// browser. Regular file bytes never pass through the app server (avatars are
// the small exception, read briefly for sharp normalization).
export const UPLOAD_URL_TTL_SECONDS = 10 * 60;
export const READ_URL_TTL_SECONDS = 60 * 60;

const globalForStorage = globalThis as unknown as {
  s3?: S3Client;
  bucketReady?: Promise<void>;
};

export const s3 =
  globalForStorage.s3 ??
  new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION || "us-east-1",
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== "false",
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID || "",
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "",
    },
  });

if (process.env.NODE_ENV !== "production") globalForStorage.s3 = s3;

async function createBucketIfMissing() {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: BUCKET }));
  } catch {
    await s3.send(new CreateBucketCommand({ Bucket: BUCKET }));
  }
}

export function ensureBucket() {
  if (!globalForStorage.bucketReady) {
    globalForStorage.bucketReady = createBucketIfMissing().catch((error) => {
      globalForStorage.bucketReady = undefined;
      throw error;
    });
  }

  return globalForStorage.bucketReady;
}

// Presigned POST (not PUT) so the size limit is enforced by storage, not just
// by the client.
export async function createUploadUrl(key: string, maxBytes: number) {
  return createPresignedPost(s3, {
    Bucket: BUCKET,
    Key: key,
    Expires: UPLOAD_URL_TTL_SECONDS,
    Conditions: [["content-length-range", 1, maxBytes]],
  });
}

export async function createReadUrl(
  key: string,
  options: { contentDisposition: string; contentType: string },
) {
  return getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: BUCKET,
      Key: key,
      ResponseContentDisposition: options.contentDisposition,
      ResponseContentType: options.contentType,
    }),
    { expiresIn: READ_URL_TTL_SECONDS },
  );
}

// Deleting a key that is already gone succeeds, so retries stay safe.
export async function deleteObject(key: string) {
  await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
}

const DELETE_OBJECTS_BATCH_SIZE = 1000;

// S3 accepts up to 1000 keys per DeleteObjects request, so bulk deletes use
// one request per 1000 objects instead of one request per object.
export async function deleteObjects(keys: string[]) {
  for (
    let offset = 0;
    offset < keys.length;
    offset += DELETE_OBJECTS_BATCH_SIZE
  ) {
    const batch = keys.slice(offset, offset + DELETE_OBJECTS_BATCH_SIZE);
    const result = await s3.send(
      new DeleteObjectsCommand({
        Bucket: BUCKET,
        Delete: {
          Objects: batch.map((Key) => ({ Key })),
          Quiet: true,
        },
      }),
    );

    if (result.Errors?.length) {
      throw new Error(
        `Could not delete ${result.Errors.length} stored object(s).`,
      );
    }
  }
}

// Removes everything under a prefix, used when the owner's rows are already
// gone and only the blobs remain. Listing pages at 1000 keys.
export async function deleteObjectsByPrefix(prefix: string) {
  let token: string | undefined;

  do {
    const page = await s3.send(
      new ListObjectsV2Command({
        Bucket: BUCKET,
        Prefix: prefix,
        ContinuationToken: token,
      }),
    );
    const objects = (page.Contents ?? []).flatMap((object) =>
      object.Key ? [{ Key: object.Key }] : [],
    );

    if (objects.length) {
      await s3.send(
        new DeleteObjectsCommand({
          Bucket: BUCKET,
          Delete: { Objects: objects, Quiet: true },
        }),
      );
    }

    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
}

export async function objectSize(key: string) {
  try {
    const object = await s3.send(
      new HeadObjectCommand({ Bucket: BUCKET, Key: key }),
    );

    return object.ContentLength ?? null;
  } catch {
    return null;
  }
}

// Reads the first bytes of an object, enough for magic-number sniffing.
export async function readObjectHead(key: string, bytes: number) {
  const object = await s3.send(
    new GetObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Range: `bytes=0-${bytes - 1}`,
    }),
  );

  if (!object.Body) {
    return null;
  }

  return object.Body.transformToByteArray();
}

// Streams an object for server-side transforms like folder ZIP archives.
export async function readObjectStream(key: string): Promise<Readable> {
  const object = await s3.send(
    new GetObjectCommand({ Bucket: BUCKET, Key: key }),
  );

  if (!object.Body) {
    throw new Error("Stored object not found.");
  }

  return Readable.fromWeb(
    object.Body.transformToWebStream() as Parameters<
      typeof Readable.fromWeb
    >[0],
  );
}

// Used for avatars only: the object has already been size-checked and is
// re-encoded with sharp before being written back.
export async function readObject(key: string) {
  const object = await s3.send(
    new GetObjectCommand({ Bucket: BUCKET, Key: key }),
  );

  if (!object.Body) {
    return null;
  }

  return object.Body.transformToByteArray();
}

export async function writeObject(
  key: string,
  body: Uint8Array,
  contentType: string,
) {
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  );
}
