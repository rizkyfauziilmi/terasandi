import { afterEach, describe, expect, it, vi } from "vitest";

import { postToStorage } from "./upload-client";

type Handler = {
  open: ReturnType<typeof vi.fn<(method: string, url: string) => void>>;
  send: ReturnType<typeof vi.fn<(body: FormData) => void>>;
  onload?: () => void;
  onerror?: () => void;
  status: number;
  upload: { onprogress?: (event: ProgressEvent) => void };
};

function installXhr(handler: Partial<Handler> = {}) {
  const instance: Handler = {
    open: vi.fn(),
    send: vi.fn(),
    status: handler.status ?? 204,
    upload: {},
    ...handler,
  };

  class FakeXhr {
    open = instance.open;
    send = vi.fn((body: FormData) => {
      instance.send(body);
      instance.onload?.();
    });
    status = instance.status;
    upload = instance.upload;
    set onload(value: (() => void) | undefined) {
      instance.onload = value;
    }
    set onerror(value: (() => void) | undefined) {
      instance.onerror = value;
    }
  }

  vi.stubGlobal("XMLHttpRequest", FakeXhr);

  return instance;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("postToStorage", () => {
  it("sends fields before the file and resolves on a 2xx response", async () => {
    const xhr = installXhr();
    const file = new File(["hello"], "notes.txt", { type: "text/plain" });

    await expect(
      postToStorage("https://upload.test", { key: "u/f", policy: "p" }, file),
    ).resolves.toBeUndefined();

    expect(xhr.open).toHaveBeenCalledWith("POST", "https://upload.test");
    const body = xhr.send.mock.calls[0][0] as FormData;
    expect(Array.from(body.keys())).toEqual(["key", "policy", "file"]);
    expect(body.get("file")).toBeInstanceOf(File);
  });

  it("reports HTTP and network failures with the file name", async () => {
    let xhr = installXhr({ status: 500 });
    const file = new File(["hello"], "notes.txt", { type: "text/plain" });

    await expect(postToStorage("https://upload.test", {}, file)).resolves.toBe(
      "Could not upload notes.txt.",
    );

    xhr = installXhr({ status: 200 });
    xhr.send = vi.fn(() => {
      xhr.onerror?.();
    });

    await expect(postToStorage("https://upload.test", {}, file)).resolves.toBe(
      "Could not upload notes.txt.",
    );
  });

  it("reports upload progress only when totals are known", async () => {
    const xhr = installXhr();
    const onProgress = vi.fn();
    const file = new File(["abcdefghij"], "a.txt", { type: "text/plain" });

    await postToStorage("https://upload.test", {}, file, onProgress);
    xhr.upload.onprogress?.({
      lengthComputable: true,
      loaded: 5,
      total: 10,
    } as ProgressEvent);
    xhr.upload.onprogress?.({
      lengthComputable: false,
      loaded: 5,
      total: 10,
    } as ProgressEvent);

    expect(onProgress).toHaveBeenCalledTimes(1);
    expect(onProgress).toHaveBeenCalledWith(50, 5);
  });
});
