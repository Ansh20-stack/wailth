import "dotenv/config";
import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.NVIDIA_API_KEY,
  baseURL: "https://integrate.api.nvidia.com/v1",
});

const MODELS = [
  "deepseek-ai/deepseek-v4-pro",
  "deepseek-ai/deepseek-v4-flash",
  "meta/llama-3.3-70b-instruct",
  "nvidia/llama-3.3-nemotron-super-49b-v1",
];

async function probe(model: string) {
  const t0 = Date.now();
  let firstToken = 0;
  let chars = 0;
  try {
    const stream = await client.chat.completions.create(
      {
        model,
        max_tokens: 300,
        stream: true,
        messages: [
          {
            role: "user",
            content: "In 3 sentences, explain what an ELSS mutual fund is for an Indian investor.",
          },
        ],
      },
      { signal: AbortSignal.timeout(90_000) },
    );
    for await (const chunk of stream) {
      const c = chunk.choices?.[0]?.delta?.content;
      if (c) {
        if (!firstToken) firstToken = Date.now();
        chars += c.length;
      }
    }
    console.log(
      `${model.padEnd(42)} TTFT=${firstToken ? ((firstToken - t0) / 1000).toFixed(1) : "-"}s total=${((Date.now() - t0) / 1000).toFixed(1)}s chars=${chars}`,
    );
  } catch (err) {
    console.log(`${model.padEnd(42)} FAILED: ${err instanceof Error ? err.message : err}`);
  }
}

async function main() {
  for (const m of MODELS) await probe(m);
}
main();
