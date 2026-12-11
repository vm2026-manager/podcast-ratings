import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { requestWithPgrst303Retry } from "./repository.ts";

Deno.test("retries a transient PGRST303 once and returns the successful result", async () => {
  let attempts = 0;
  const result = await requestWithPgrst303Retry(async () => {
    attempts += 1;
    return attempts === 1
      ? { data: null, error: { code: "PGRST303" } }
      : { data: { id: "run-id" }, error: null };
  });

  assertEquals(attempts, 2);
  assertEquals(result, { data: { id: "run-id" }, error: null });
});

Deno.test("does not retry unrelated PostgREST errors", async () => {
  let attempts = 0;
  const result = await requestWithPgrst303Retry(async () => {
    attempts += 1;
    return { data: null, error: { code: "23505" } };
  });

  assertEquals(attempts, 1);
  assertEquals(result.error?.code, "23505");
});

Deno.test("retries PGRST303 only once and preserves the final failure", async () => {
  let attempts = 0;
  const result = await requestWithPgrst303Retry(async () => {
    attempts += 1;
    return { data: null, error: { code: "PGRST303" } };
  });

  assertEquals(attempts, 2);
  assertEquals(result.error?.code, "PGRST303");
});
