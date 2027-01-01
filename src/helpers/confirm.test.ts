/**
 * The confirm's queue: questions in line, answers that name their question,
 * and a host that leaves answering false.
 */
import { describe, expect, it } from "vitest";
import { createConfirmQueue, splitQuestion } from "./confirm.js";

const listening = () => {
  const queue = createConfirmQueue();
  const stop = queue.subscribe(() => {});
  return { queue, stop };
};

describe("splitQuestion", () => {
  it("takes the line that ends in a question mark as the title", () => {
    expect(splitQuestion("Ear training log leaves the archive.\nDelete this note for good?")).toEqual({
      title: "Delete this note for good?",
      description: "Ear training log leaves the archive.",
    });
  });
  it("takes the first line when no line asks", () => {
    expect(splitQuestion("Disconnect Dropbox\nIts files leave every device.")).toEqual({
      title: "Disconnect Dropbox",
      description: "Its files leave every device.",
    });
  });
  it("leaves a question mark inside a link alone", () => {
    expect(splitQuestion("Open https://example.com?x=1 now").title).toBe("Open https://example.com?x=1 now");
  });
  it("reads the full-width question mark", () => {
    expect(splitQuestion("削除しますか？").title).toBe("削除しますか？");
  });
});

describe("createConfirmQueue", () => {
  it("answers false at once with no host", async () => {
    const queue = createConfirmQueue();
    await expect(queue.request("Delete?")).resolves.toBe(false);
    expect(queue.read().status).toBe("idle");
  });

  it("shows a question with its defaults", () => {
    const { queue } = listening();
    void queue.request("Delete this note for good?\nIt can't be undone.", { variant: "danger", confirmLabel: "Delete" });
    expect(queue.read()).toMatchObject({
      status: "confirming",
      title: "Delete this note for good?",
      description: "It can't be undone.",
      variant: "danger",
      initialFocus: "cancel",
      confirmLabel: "Delete",
      cancelLabel: "Cancel",
    });
  });

  it("queues first in first out, and the next waits for the close to finish", async () => {
    const { queue } = listening();
    const first = queue.request("First?");
    const second = queue.request("Second?");
    const shown = queue.read();
    expect(shown).toMatchObject({ title: "First?" });
    queue.respond(shown, true);
    await expect(first).resolves.toBe(true);
    // Fading: the words stay the first question's.
    expect(queue.read()).toMatchObject({ status: "closing", title: "First?" });
    queue.completeClose(queue.read());
    expect(queue.read()).toMatchObject({ status: "confirming", title: "Second?" });
    queue.respond(queue.read(), false);
    await expect(second).resolves.toBe(false);
    queue.completeClose(queue.read());
    expect(queue.read().status).toBe("idle");
  });

  it("never lets a stale click answer the next question", async () => {
    const { queue } = listening();
    const first = queue.request("First?");
    const second = queue.request("Second?");
    const firstShown = queue.read();
    queue.respond(firstShown, false);
    queue.completeClose(queue.read());
    // A second click on the first question, and its close finishing late.
    queue.respond(firstShown, true);
    queue.completeClose(firstShown);
    expect(queue.read()).toMatchObject({ status: "confirming", title: "Second?" });
    await expect(first).resolves.toBe(false);
    let settled = false;
    void second.then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
  });

  it("answers once: a second answer to the same question does nothing", async () => {
    const { queue } = listening();
    const answer = queue.request("Once?");
    const shown = queue.read();
    queue.respond(shown, true);
    queue.respond(queue.read(), false);
    await expect(answer).resolves.toBe(true);
  });

  it("answers every open and waiting question false when the host leaves", async () => {
    const { queue, stop } = listening();
    const first = queue.request("First?");
    const second = queue.request("Second?");
    stop();
    await expect(first).resolves.toBe(false);
    await expect(second).resolves.toBe(false);
    expect(queue.read().status).toBe("idle");
  });

  it("keeps the queue while any host still listens", async () => {
    const queue = createConfirmQueue();
    const a = queue.subscribe(() => {});
    queue.subscribe(() => {});
    const answer = queue.request("Still here?");
    a();
    expect(queue.read().status).toBe("confirming");
    queue.respond(queue.read(), true);
    await expect(answer).resolves.toBe(true);
  });
});
