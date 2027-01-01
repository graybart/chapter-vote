import { describe, expect, it } from "vitest";
import { accessForGroups, adminPath, parseOidcConfig } from "./oidc";

const env = {
  OIDC_ISSUER: "https://id.example.com",
  OIDC_CLIENT_ID: "vote",
  OIDC_CLIENT_SECRET: "secret",
  OIDC_ADMIN_GROUP: "admins",
};

describe("parseOidcConfig", () => {
  it("is off when nothing is set, including blank values from compose", () => {
    expect(parseOidcConfig({})).toBeNull();
    expect(
      parseOidcConfig({
        OIDC_ISSUER: "",
        OIDC_CLIENT_ID: "",
        OIDC_CLIENT_SECRET: "",
        OIDC_ADMIN_GROUP: " ",
      }),
    ).toBeNull();
  });

  it("names what is missing when half-configured", () => {
    expect(() =>
      parseOidcConfig({ ...env, OIDC_CLIENT_SECRET: "", OIDC_ADMIN_GROUP: "" }),
    ).toThrow("missing OIDC_CLIENT_SECRET, OIDC_ADMIN_GROUP");
  });

  it("applies defaults", () => {
    expect(parseOidcConfig(env)).toMatchObject({
      sessionHours: 8,
      officerGroup: undefined,
      name: "single sign-on",
    });
  });

  it("refuses plain http except on this machine", () => {
    expect(() =>
      parseOidcConfig({ ...env, OIDC_ISSUER: "http://id.example.com" }),
    ).toThrow("https");
    expect(
      parseOidcConfig({ ...env, OIDC_ISSUER: "http://localhost:9000" }),
    ).not.toBeNull();
  });

  it("refuses a session length that isn't a positive number", () => {
    for (const hours of ["0", "-1", "soon"]) {
      expect(() =>
        parseOidcConfig({ ...env, OIDC_SESSION_HOURS: hours }),
      ).toThrow("OIDC_SESSION_HOURS");
    }
  });
});

describe("accessForGroups", () => {
  const config = { adminGroup: "admins", officerGroup: "officers" };

  it("lets admins manage accounts, with or without the officer group", () => {
    expect(accessForGroups(["admins"], config)).toEqual({
      canManageAccounts: true,
    });
    expect(accessForGroups(["officers", "admins"], config)).toEqual({
      canManageAccounts: true,
    });
  });

  it("lets officers in without account management", () => {
    expect(accessForGroups(["officers"], config)).toEqual({
      canManageAccounts: false,
    });
  });

  it("refuses everyone else", () => {
    for (const groups of [[], ["members"], ["Admins"], undefined, null]) {
      expect(accessForGroups(groups, config)).toBeNull();
    }
    // A bare string must not match by substring.
    expect(accessForGroups("not-admins", config)).toBeNull();
  });

  it("does not match a missing officer group", () => {
    expect(
      accessForGroups([undefined, ""], {
        adminGroup: "admins",
        officerGroup: undefined,
      }),
    ).toBeNull();
  });
});

describe("adminPath", () => {
  it("keeps admin pages and drops the host", () => {
    expect(adminPath("https://vote.example.com/admin/roster?q=1")).toBe(
      "/admin/roster?q=1",
    );
  });

  it("falls back to the dashboard for anything else", () => {
    for (const url of [
      undefined,
      ["/admin/roster"],
      "https://evil.example/",
      "//evil.example/administrator",
      "/admin/login",
      "/admin/login/sso",
      "javascript:alert(1)",
    ]) {
      expect(adminPath(url)).toBe("/admin");
    }
  });
});
