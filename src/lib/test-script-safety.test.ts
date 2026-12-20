import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("manual test script safety", () => {
  it("does not ship the former hard-coded superadmin credentials or production test target", async () => {
    const files = await Promise.all([
      readFile("scripts/setup-test-user.ts", "utf8"),
      readFile("scripts/test_endpoints.sh", "utf8"),
    ]);
    const source = files.join("\n");
    expect(source).not.toContain("wag_TESTAPIKEY123");
    expect(source).not.toContain("password123");
    expect(source).not.toContain("https://wagateway.kingofcoding.my.id/api");
    expect(source).not.toMatch(/Using API Key:\s*\$API_KEY/);
  });

  it("guards QA scripts, generates credentials at runtime, and excludes QA/secret files from Docker context", async () => {
    const [seed, docContract, e2e, dockerignore] = await Promise.all([
      readFile("scripts/qa-seed-sandbox.ts", "utf8"),
      readFile("scripts/qa-doc05-contract.sh", "utf8"),
      readFile("scripts/qa-e2e-sandbox.sh", "utf8"),
      readFile(".dockerignore", "utf8"),
    ]);
    const source = [seed, docContract, e2e].join("\n");

    expect(source).toContain("PESANPRO_QA_SANDBOX");
    expect(seed).toContain("process.env.NODE_ENV === \"production\"");
    expect(seed).toContain("crypto.randomBytes");
    expect(seed).toContain("generateApiKey()");
    expect(docContract).toContain("QA_API_KEY");
    expect(e2e).toContain("QA_TENANT_PASSWORD");
    expect(source).not.toMatch(/Qa(?:Tenant|Admin)#/);
    expect(source).not.toMatch(/wag_qa_test_key_/);
    expect(source).not.toContain("apiKey: rawApiKey");

    expect(dockerignore).toContain("scripts/qa-*");
    expect(dockerignore).toContain("l13-04-secret.txt");
    expect(dockerignore).toContain("qa-cookie-a.txt");
    expect(dockerignore).toContain("qa-cookie-b.txt");
    expect(dockerignore).toContain("backups/");
    expect(dockerignore).toContain("data/");
    expect(dockerignore).toContain("logs/");
  });
});
