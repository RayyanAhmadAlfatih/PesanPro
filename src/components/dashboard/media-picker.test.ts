// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { formatBytes, MediaPicker, readMediaEnvelope } from "./media-picker";

type Item = {
  id: string;
  originalName: string;
  mimeType: string;
  mediaType: string;
  sizeBytes: string;
};

const library: Item[] = [
  { id: "media-1", originalName: "foto-awal.jpg", mimeType: "image/jpeg", mediaType: "IMAGE", sizeBytes: "2048" },
  { id: "media-2", originalName: "dokumen.pdf", mimeType: "application/pdf", mediaType: "DOCUMENT", sizeBytes: "3072" },
];
const uploaded: Item = { id: "upload-1", originalName: "baru.png", mimeType: "image/png", mediaType: "IMAGE", sizeBytes: "4096" };
const items = new Map([...library, uploaded].map((item) => [item.id, item]));

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function responseFor(url: string, init?: RequestInit) {
  if (url === "/api/media/upload-policy") {
    return jsonResponse({ data: { canUpload: true, limits: { image: 1048576, video: 1048576, audio: 1048576, document: 1048576 } } });
  }
  if (url === "/api/v1/media?limit=100") return jsonResponse({ data: library });
  if (url === "/api/v1/media" && init?.method === "POST") return jsonResponse({ data: uploaded });
  const metadata = url.match(/^\/api\/v1\/media\/([^?]+)\?metadata=1$/);
  if (metadata) {
    const item = items.get(decodeURIComponent(metadata[1]));
    return item ? jsonResponse({ data: item }) : jsonResponse({ error: { message: "Media tidak ditemukan" } }, 404);
  }
  if (url.startsWith("/api/v1/media/") && init?.method === "DELETE") return jsonResponse({ data: {} });
  throw new Error(`Permintaan tak terduga: ${init?.method ?? "GET"} ${url}`);
}

let container: HTMLElement;
let root: Root;
let fetchMock: ReturnType<typeof vi.fn>;

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function renderPicker(value: string, onChange: (next: string) => void) {
  return act(async () => {
    root.render(createElement(MediaPicker, { value, onChange }));
  });
}

function buttonWithText(text: string) {
  return Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.includes(text));
}

function buttonWithLabel(label: string) {
  return Array.from(container.querySelectorAll("button")).find((button) => button.getAttribute("aria-label") === label);
}

function deletedIds() {
  return fetchMock.mock.calls
    .filter(([url, init]) => String(url).startsWith("/api/v1/media/") && init?.method === "DELETE")
    .map(([url]) => decodeURIComponent(String(url).replace("/api/v1/media/", "")));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.pathname + input.search : input.url;
    return responseFor(url, init);
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(async () => {
  await act(async () => { root.unmount(); });
  container.remove();
  vi.unstubAllGlobals();
});

describe("media picker helpers", () => {
  it("formats stored byte counts for compact metadata", () => {
    expect(formatBytes("1024")).toBe("1 KB");
    expect(formatBytes(String(2.5 * 1024 * 1024))).toBe("2.5 MB");
    expect(formatBytes("invalid")).toBeNull();
  });

  it("parses the API envelope", async () => {
    const response = new Response(JSON.stringify({ data: { id: "media-1" } }), {
      headers: { "content-type": "application/json" },
    });
    await expect(readMediaEnvelope<{ id: string }>(response)).resolves.toEqual({ data: { id: "media-1" } });
  });

  it("returns a useful error when a reverse proxy sends HTML", async () => {
    const response = new Response("<html>Bad gateway</html>", { status: 502 });
    await expect(readMediaEnvelope(response)).rejects.toThrow("Server menolak permintaan (502)");
  });

  it("renders an associated file input and a full-height keyboard action", () => {
    const markup = renderToStaticMarkup(createElement(MediaPicker, { value: "", onChange: () => undefined }));
    expect(markup).toContain("type=\"file\"");
    expect(markup).toContain("aria-label=\"Media (opsional)\"");
    expect(markup).toContain("min-h-11");
    expect(markup).toContain("Pilih file");
    expect(markup).toContain("Pilih file yang sudah diunggah");
  });
});

describe("media picker library", () => {
  it("shows the library and calls onChange with the clicked item's ID", async () => {
    const onChange = vi.fn();
    await renderPicker("", onChange);
    await flush();

    await act(async () => { buttonWithText("Pilih file yang sudah diunggah")?.click(); });
    await flush();

    expect(fetchMock).toHaveBeenCalledWith("/api/v1/media?limit=100", { cache: "no-store" });
    expect(container.textContent).toContain("foto-awal.jpg");
    expect(container.textContent).toContain("dokumen.pdf");
    expect(container.textContent).toContain("2 KB");

    await act(async () => { buttonWithLabel("Pilih dokumen.pdf dari pustaka")?.click(); });
    expect(onChange).toHaveBeenCalledWith("media-2");
    expect(deletedIds()).toEqual([]);
  });

  it("keeps the existing new-upload path working", async () => {
    const onChange = vi.fn();
    await renderPicker("", onChange);
    await flush();

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(["image"], "baru.png", { type: "image/png" });
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    await flush();

    expect(fetchMock).toHaveBeenCalledWith("/api/v1/media", expect.objectContaining({ method: "POST" }));
    expect(onChange).toHaveBeenCalledWith("upload-1");

    await renderPicker("upload-1", onChange);
    await flush();
    expect(container.textContent).toContain("baru.png");
  });

  it("does not delete library files when replacing or clearing them", async () => {
    const onChange = vi.fn();
    await renderPicker("media-1", onChange);
    await flush();
    expect(container.textContent).toContain("foto-awal.jpg");

    await act(async () => { buttonWithText("Ganti")?.click(); });
    await act(async () => { buttonWithText("Pilih file yang sudah diunggah")?.click(); });
    await flush();
    await act(async () => { buttonWithLabel("Pilih dokumen.pdf dari pustaka")?.click(); });
    expect(onChange).toHaveBeenCalledWith("media-2");

    await renderPicker("media-2", onChange);
    await flush();
    await act(async () => { buttonWithLabel("Lepas lampiran media")?.click(); });
    expect(onChange).toHaveBeenLastCalledWith("");
    expect(deletedIds()).toEqual([]);
  });

  it("still deletes the old provisional upload when it is replaced", async () => {
    const onChange = vi.fn();
    await renderPicker("", onChange);
    await flush();

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, "files", {
      value: [new File(["image"], "baru.png", { type: "image/png" })],
      configurable: true,
    });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    await flush();
    expect(onChange).toHaveBeenCalledWith("upload-1");

    await renderPicker("upload-1", onChange);
    await flush();
    await act(async () => { buttonWithText("Ganti")?.click(); });
    await act(async () => { buttonWithText("Pilih file yang sudah diunggah")?.click(); });
    await flush();
    await act(async () => { buttonWithLabel("Pilih dokumen.pdf dari pustaka")?.click(); });

    expect(onChange).toHaveBeenLastCalledWith("media-2");
    expect(deletedIds()).toEqual(["upload-1"]);
  });
});
