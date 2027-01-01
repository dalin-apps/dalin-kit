/**
 * @vitest-environment jsdom
 *
 * The password form a locked file opens to, and the pdf.js hook.
 */
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { mount, one, withDom } from "../../test/dom.js";
import { PasswordPrompt, usePdfPassword } from "./preview-password.js";

withDom();

const submit = async (password: string) => {
  const field = one<HTMLInputElement>(".mv-lock-field")!;
  await act(async () => {
    field.value = password;
    one<HTMLFormElement>(".mv-lock")!.requestSubmit();
  });
};

describe("PasswordPrompt", () => {
  it("asks, then sends the password and clears the field", async () => {
    const onSubmit = vi.fn();
    await mount(<PasswordPrompt incorrect={false} onSubmit={onSubmit} />);
    expect(one(".mv-lock-line")?.textContent).toBe("This file needs a password.");
    expect(one(".mv-lock-line")?.getAttribute("role")).toBe("status");
    await submit("chapel");
    expect(onSubmit).toHaveBeenCalledWith("chapel");
    expect(one<HTMLInputElement>(".mv-lock-field")!.value).toBe("");
  });

  it("says a wrong try was wrong and takes focus back", async () => {
    await mount(<PasswordPrompt incorrect onSubmit={() => {}} />);
    expect(one(".mv-lock-line")?.textContent).toBe("Incorrect password. Try again.");
    expect(one(".mv-lock-line")?.getAttribute("role")).toBe("alert");
    expect(document.activeElement).toBe(one(".mv-lock-field"));
  });
});

describe("usePdfPassword", () => {
  it("shows the form when pdf.js asks and hands back only the password", async () => {
    let hook: ReturnType<typeof usePdfPassword> | null = null;
    function Viewer() {
      hook = usePdfPassword();
      return <div>{hook.prompt ?? <p className="pages">Pages</p>}</div>;
    }
    await mount(<Viewer />);
    expect(one(".pages")).not.toBeNull();
    const update = vi.fn();
    await act(async () => hook!.onPassword(update, 1));
    expect(one(".mv-lock-line")?.textContent).toBe("This file needs a password.");
    await submit("chapel");
    expect(update).toHaveBeenCalledWith("chapel");
    expect(one(".pages")).not.toBeNull();
    await act(async () => hook!.onPassword(update, 2));
    expect(one(".mv-lock-line")?.textContent).toBe("Incorrect password. Try again.");
  });
});
