import { describe, expect, it } from "vitest";
import { renameLoginError } from "./login-error";

describe("renameLoginError", () => {
  it("renames the error on the login page", () => {
    expect(
      renameLoginError("https://vote.example/admin/login?error=AccessDenied"),
    ).toBe("https://vote.example/admin/login?problem=AccessDenied");
    expect(renameLoginError("/admin/login?a=1&error=Configuration")).toBe(
      "/admin/login?a=1&problem=Configuration",
    );
  });

  it("leaves other addresses alone", () => {
    for (const url of [
      "https://id.example/authorize?error=x",
      "https://vote.example/admin",
      "/admin/login?callbackUrl=%2Fadmin%3Ferror%3Dx",
    ]) {
      expect(renameLoginError(url)).toBe(url);
    }
  });
});
