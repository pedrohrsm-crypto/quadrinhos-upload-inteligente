import path from "node:path";
import { describe, expect, it } from "vitest";
import { databaseFile, dataDir, storageDir } from "@/lib/config";

describe("config", () => {
  it("usa ./data quando DATA_DIR não está definido", () => {
    expect(dataDir({} as NodeJS.ProcessEnv)).toBe(path.resolve("./data"));
  });

  it("respeita DATA_DIR e deriva banco e storage dele", () => {
    const env = { DATA_DIR: "/tmp/qui" } as unknown as NodeJS.ProcessEnv;
    expect(databaseFile(env)).toBe("/tmp/qui/app.db");
    expect(storageDir(env)).toBe("/tmp/qui/storage");
  });
});
