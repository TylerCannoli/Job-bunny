import Anthropic from "@anthropic-ai/sdk";
import { z, type ZodTypeAny } from "zod";
import { config } from "../config.js";

export type Role = "orchestrator" | "worker";

export interface StructuredRequest<T extends ZodTypeAny> {
  role: Role;
  system: string;
  user: string;
  /** Name + zod schema; the model is forced to call a tool with this schema → guaranteed structured output. */
  output: { name: string; description: string; schema: T };
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface StructuredResult<T> {
  data: T;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface LLM {
  readonly provider: "anthropic" | "mock";
  structured<T extends ZodTypeAny>(req: StructuredRequest<T>): Promise<StructuredResult<z.infer<T>>>;
  modelFor(role: Role): string;
}

export class BudgetExceeded extends Error {
  constructor(public readonly kind: "tokens" | "usd" | "time", msg: string) {
    super(msg);
  }
}

/** Per-run budget: tokens, dollars, and wall-clock. Checked before every model call. */
export class RunBudget {
  inputTokens = 0;
  outputTokens = 0;
  usd = 0;
  readonly startedAt = Date.now();
  constructor(
    private limits = config.budgets,
    private pricing = config.pricing,
  ) {}
  check() {
    if (this.inputTokens + this.outputTokens > this.limits.maxTokensPerRun)
      throw new BudgetExceeded("tokens", `Token budget exceeded (${this.inputTokens + this.outputTokens} > ${this.limits.maxTokensPerRun})`);
    if (this.usd > this.limits.maxUsdPerRun)
      throw new BudgetExceeded("usd", `Spend budget exceeded ($${this.usd.toFixed(3)} > $${this.limits.maxUsdPerRun})`);
    if ((Date.now() - this.startedAt) / 1000 > this.limits.maxRunSeconds)
      throw new BudgetExceeded("time", `Run exceeded ${this.limits.maxRunSeconds}s`);
  }
  record(role: Role, input: number, output: number) {
    this.inputTokens += input;
    this.outputTokens += output;
    const p = role === "orchestrator" ? this.pricing.opus : this.pricing.sonnet;
    this.usd += (input * p.input + output * p.output) / 1_000_000;
  }
  get elapsedMs() {
    return Date.now() - this.startedAt;
  }
}

// ---------------------------------------------------------------------------
// Real provider
// ---------------------------------------------------------------------------
export class AnthropicLLM implements LLM {
  readonly provider = "anthropic" as const;
  private client: Anthropic;
  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey, timeout: config.budgets.requestTimeoutMs, maxRetries: 0 });
  }
  modelFor(role: Role) {
    return role === "orchestrator" ? config.models.orchestrator : config.models.worker;
  }
  async structured<T extends ZodTypeAny>(req: StructuredRequest<T>): Promise<StructuredResult<z.infer<T>>> {
    const model = this.modelFor(req.role);
    const inputSchema = zodToJsonSchema(req.output.schema);
    let attempt = 0;
    let lastErr: unknown;
    while (attempt <= config.budgets.maxRetries) {
      try {
        const res = await this.client.messages.create(
          {
            model,
            max_tokens: req.maxTokens ?? 4096,
            system: req.system,
            messages: [{ role: "user", content: req.user }],
            tools: [{ name: req.output.name, description: req.output.description, input_schema: inputSchema as any }],
            tool_choice: { type: "tool", name: req.output.name },
          },
          { signal: req.signal },
        );
        const block = res.content.find((b) => b.type === "tool_use");
        if (!block || block.type !== "tool_use") throw new Error("Model returned no tool_use block");
        const parsed = req.output.schema.safeParse(block.input);
        if (!parsed.success) throw new Error(`Schema validation failed: ${parsed.error.message}`);
        return { data: parsed.data, model, inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens };
      } catch (e: any) {
        lastErr = e;
        if (req.signal?.aborted) throw e;
        const status = e?.status as number | undefined;
        const retryable = status === undefined || status === 429 || status >= 500 || /Schema validation|no tool_use/.test(String(e?.message));
        if (!retryable || attempt === config.budgets.maxRetries) throw e;
        await new Promise((r) => setTimeout(r, 500 * 2 ** attempt + Math.random() * 250)); // exponential backoff + jitter
        attempt++;
      }
    }
    throw lastErr;
  }
}

/** Minimal zod → JSON Schema for the subset we use (objects, arrays, strings, numbers, enums, nullable, optional). */
export function zodToJsonSchema(schema: ZodTypeAny): Record<string, unknown> {
  const d: any = (schema as any)._def;
  const desc = schema.description ? { description: schema.description } : {};
  switch (d.typeName) {
    case "ZodObject": {
      const props: Record<string, unknown> = {};
      const required: string[] = [];
      for (const [k, v] of Object.entries(d.shape() as Record<string, ZodTypeAny>)) {
        props[k] = zodToJsonSchema(v);
        const t = (v as any)._def.typeName;
        if (t !== "ZodOptional" && t !== "ZodDefault") required.push(k);
      }
      return { type: "object", properties: props, required, additionalProperties: false, ...desc };
    }
    case "ZodArray":
      return { type: "array", items: zodToJsonSchema(d.type), ...desc };
    case "ZodString":
      return { type: "string", ...desc };
    case "ZodNumber":
      return { type: d.checks?.some((c: any) => c.kind === "int") ? "integer" : "number", ...desc };
    case "ZodBoolean":
      return { type: "boolean", ...desc };
    case "ZodEnum":
      return { type: "string", enum: d.values, ...desc };
    case "ZodNullable": {
      const inner = zodToJsonSchema(d.innerType);
      if (!inner.type) return { anyOf: [inner, { type: "null" }] };
      const { enum: en, ...rest } = inner as { enum?: unknown[] };
      return { ...rest, ...(en ? { enum: [...en, null] } : {}), type: Array.isArray(inner.type) ? inner.type : [inner.type, "null"] };
    }
    case "ZodOptional":
    case "ZodDefault":
      return zodToJsonSchema(d.innerType);
    case "ZodUnion":
      return { anyOf: d.options.map((o: ZodTypeAny) => zodToJsonSchema(o)) };
    case "ZodRecord":
      return { type: "object", additionalProperties: zodToJsonSchema(d.valueType) };
    default:
      return {};
  }
}

// ---------------------------------------------------------------------------
// Mock provider — deterministic, lets the whole pipeline run with no API key.
// ---------------------------------------------------------------------------
export class MockLLM implements LLM {
  readonly provider = "mock" as const;
  modelFor(role: Role) {
    return role === "orchestrator" ? "mock-opus" : "mock-sonnet";
  }
  async structured<T extends ZodTypeAny>(req: StructuredRequest<T>): Promise<StructuredResult<z.infer<T>>> {
    await new Promise((r) => setTimeout(r, 150));
    if (req.signal?.aborted) throw new Error("cancelled");
    const data = mockFill(req.output.name, req.user);
    const parsed = req.output.schema.parse(data);
    const inputTokens = Math.ceil((req.system.length + req.user.length) / 4);
    return { data: parsed, model: this.modelFor(req.role), inputTokens, outputTokens: 200 };
  }
}

function mockFill(tool: string, user: string): unknown {
  // Tool-specific canned behaviour (kept in sync with the orchestrator/worker schemas).
  const ids = () => [...user.matchAll(/<job id="(\d+)">/g)].map((m) => Number(m[1]));
  switch (tool) {
    case "submit_search_plan": {
      const q = /USER REQUEST:\s*(.+)/.exec(user)?.[1]?.trim() || "software engineer";
      return {
        rationale: "Mock plan: one query per available provider using the user's request.",
        queries: [{ query: q.replace(/find me \d+ /i, "").slice(0, 80), location: null, remote_only: /remote/i.test(q) }],
        target_count: 10,
      };
    }
    case "submit_normalized_jobs":
      return {
        jobs: ids().map((id) => ({
          id,
          requirements: ["(mock) Requirements extracted from description"],
          work_mode: "unknown",
          employment_type: null,
          salary_min: null,
          salary_max: null,
          salary_currency: null,
          relevant: true,
          relevance_note: "mock: kept",
        })),
      };
    case "submit_evaluations":
      return {
        evaluations: ids().map((id, i) => ({
          id,
          score: Math.max(40, 95 - i * 5),
          explanation: "(mock) Scored by position; replace with Opus when an API key is configured.",
        })),
      };
    case "submit_draft":
      return {
        content:
          "(mock draft) This is placeholder text generated without an API key. Configure ANTHROPIC_API_KEY to get a real, profile-grounded draft.",
        missing_info: [],
        grounded_on: [],
      };
    case "submit_chat_reply":
      return {
        reply:
          "(mock) I heard you, but I'm running without an API key, so my wit is offline. Try 'find 10 remote jobs' — the search pipeline still works!",
        action: null,
        action_args: null,
      };
    default:
      throw new Error(`MockLLM has no canned response for tool ${tool}`);
  }
}

export function createLLM(): LLM {
  if (config.aiProvider === "anthropic" && config.anthropicApiKey) return new AnthropicLLM(config.anthropicApiKey);
  return new MockLLM();
}
