import { describe, expect, it } from "vitest";
import { Api } from "../core/api";
import { invitePerson, listPeople } from "./people.api";

describe("people", () => {
  it("an invite leaves out an empty email, and the next page is asked by its cursor", async () => {
    const sent: unknown[] = [];
    const api = new Api(async (path, init) => {
      sent.push([path, init.body && JSON.parse(String(init.body))]);
      return Response.json({});
    });
    const person = { username: "sam", displayName: "Sam", role: "editor" as const };
    await invitePerson(api, { ...person, email: "" });
    await invitePerson(api, { ...person, email: "sam@example.com" });
    await listPeople(api, "A&B");
    expect(sent).toEqual([
      ["/api/admin/users", person],
      ["/api/admin/users", { ...person, email: "sam@example.com" }],
      ["/api/admin/users?cursor=A%26B", undefined],
    ]);
  });
});
