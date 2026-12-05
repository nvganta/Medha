import { Buffer } from "node:buffer";
import { openai, AI_IMAGE_MODEL } from "../client";

export type GeneratedImage = { bytes: Buffer; mime: "image/jpeg" };

/** Generates one illustration as a compact JPEG. */
export async function generateImage(prompt: string, size: "1024x1024" | "1536x1024" | "1024x1536" = "1024x1024"): Promise<GeneratedImage> {
  const response = await openai.images.generate({
    model: AI_IMAGE_MODEL, prompt, size,
    quality: "medium", output_format: "jpeg", output_compression: 85,
  }, { timeout: 150_000, maxRetries: 0 });
  return { bytes: Buffer.from(response.data?.[0]?.b64_json ?? "", "base64"), mime: "image/jpeg" };
}
