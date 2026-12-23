import { describe, expect, it } from "vitest";
import { Api } from "../core/api";
import { exportSite } from "./settings.api";

describe("the copy of the site", () => {
  it("joins the three parts of the server into one export file", async () => {
    const api = new Api(async (path) => {
      const part = new URL(path, "http://localhost").searchParams.get("part");
      const mediaFiles = part === "media" ? ["media/a.webp"] : [];
      return Response.json({ part, exportedAt: `at-${part}`, tables: { [`${part}_rows`]: [1] }, mediaFiles });
    });
    expect(await exportSite(api)).toEqual({
      format: "pagewell-export",
      version: 1,
      exportedAt: "at-site",
      tables: { site_rows: [1], content_rows: [1], media_rows: [1] },
      mediaFiles: ["media/a.webp"],
    });
  });

  it("fails as a whole when one part fails", async () => {
    const api = new Api(async (path) =>
      path.endsWith("content")
        ? Response.json({}, { status: 500 })
        : Response.json({ tables: {}, mediaFiles: [] }),
    );
    await expect(exportSite(api)).rejects.toMatchObject({ status: 500 });
  });
});
