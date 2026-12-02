// Two-tier cache for generated audio (TTS clips, podcast episodes). SERVER-SIDE ONLY.
//
// Tier 1: local disk (.cache/<namespace>/), fast but lost when a Cloud Run instance restarts.
// Tier 2: the private Upstash Blob bucket (audio-cache/<namespace>/), shared by every instance and
// durable, so a clip paid for once (ElevenLabs credits, Gemini TTS) is never paid for again.
// Blob failures never break playback: reads fall through to "miss", writes are best effort.
import fs from "fs";
import path from "path";
import { getBucket } from "../lib/blob.js";

export type AudioNamespace = "tts" | "podcasts";

const BLOB_READ_TIMEOUT_MS = 4_000;
const SAFE_NAME = /^[a-f0-9]{32}\.(mp3|wav|json)$/;

const diskPath = (ns: AudioNamespace, fileName: string) => path.join(process.cwd(), ".cache", ns, fileName);
const blobPath = (ns: AudioNamespace, fileName: string) => `audio-cache/${ns}/${fileName}`;

const assertSafe = (fileName: string) => {
  // Names are content hashes made by the server; anything else is a bug, not user input to trust.
  if (!SAFE_NAME.test(fileName)) throw new Error(`audioStore: unexpected file name ${fileName}`);
};

const writeDisk = (ns: AudioNamespace, fileName: string, data: Buffer) => {
  try {
    fs.mkdirSync(path.dirname(diskPath(ns, fileName)), { recursive: true });
    fs.writeFileSync(diskPath(ns, fileName), data);
  } catch (err: any) {
    console.warn("[audioStore] disk write failed:", err?.message || err);
  }
};

/** Returns the cached bytes, or null on a miss in both tiers. A Blob hit is copied to disk. */
export async function readCachedAudio(ns: AudioNamespace, fileName: string): Promise<{ data: Buffer; tier: "disk" | "blob" } | null> {
  assertSafe(fileName);
  try {
    const local = diskPath(ns, fileName);
    if (fs.existsSync(local)) return { data: fs.readFileSync(local), tier: "disk" };
  } catch {
    /* fall through to Blob */
  }

  const bucket = getBucket();
  if (!bucket) return null;
  try {
    const data = await Promise.race([
      (async () => {
        const download = await bucket.get(blobPath(ns, fileName));
        return Buffer.from(await new Response(download.body).arrayBuffer());
      })(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), BLOB_READ_TIMEOUT_MS).unref()),
    ]);
    if (!data) return null;
    writeDisk(ns, fileName, data);
    return { data, tier: "blob" };
  } catch {
    // not found, or Blob unreachable: treat as a miss
    return null;
  }
}

/** Saves to disk now and uploads to Blob in the background (never blocks or fails the response). */
export function writeCachedAudio(ns: AudioNamespace, fileName: string, data: Buffer, contentType: string): void {
  assertSafe(fileName);
  writeDisk(ns, fileName, data);
  const bucket = getBucket();
  if (!bucket) return;
  bucket
    .put(blobPath(ns, fileName), data, { contentType, cache: "immutable" })
    .catch((err: any) => console.warn("[audioStore] blob upload failed:", err?.message || err));
}
