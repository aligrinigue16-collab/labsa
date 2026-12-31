import OpenAI, { toFile } from "openai";
import { validateRaster } from "./print.ts";
import type { ImageProvider } from "./generation.ts";

export function openAI(
  apiKey: string,
  model: string,
  dailyLimit: number,
): ImageProvider {
  const client = new OpenAI({ apiKey, maxRetries: 0, timeout: 180000 });
  return {
    model,
    dailyLimit,
    async generate({ prompt, model, reference, signal }) {
      const settings = {
        model,
        prompt:
          "Create an original standalone streetwear print on a transparent background. No garment mockup. " +
          prompt,
        size: "1024x1024",
        background: "transparent",
        output_format: "png",
        quality: "medium",
        n: 1,
      } as const;
      const mime = reference
        ? validateRaster(reference, "img/reference").mime
        : undefined;
      const response =
        reference && mime
          ? await client.images.edit(
              {
                ...settings,
                image: await toFile(reference, "reference." + mime.slice(6), {
                  type: mime,
                }),
              },
              { signal },
            )
          : await client.images.generate(settings, { signal });
      const image = response.data?.[0]?.b64_json;
      if (!image) throw Error("Missing artwork");
      const u = response.usage;
      return {
        png: Buffer.from(image, "base64"),
        usage: u
          ? {
              input: u.input_tokens,
              output: u.output_tokens,
              total: u.total_tokens,
            }
          : undefined,
      };
    },
  };
}
