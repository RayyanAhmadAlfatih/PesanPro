import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  resolve4: vi.fn(),
  resolve6: vi.fn(),
  request: vi.fn(),
}));

vi.mock("dns/promises", () => ({
  default: { resolve4: mocks.resolve4, resolve6: mocks.resolve6 },
}));
vi.mock("node:http", () => ({ default: { request: mocks.request } }));
vi.mock("node:https", () => ({ default: { request: mocks.request } }));

import { safeFetchBuffer, safeFetchBufferWithMetadata, SSRFError } from "./ssrf";

type MockResponse = Readable & {
  statusCode: number;
  statusMessage: string;
  headers: Record<string, string>;
};
type MockRequest = EventEmitter & {
  end: () => void;
  destroy: (error?: Error) => MockRequest;
};

function makeResponse(statusCode: number, headers: Record<string, string>, body?: Readable): MockResponse {
  const response = (body ?? Readable.from([])) as MockResponse;
  response.statusCode = statusCode;
  response.statusMessage = statusCode === 302 ? "Found" : "OK";
  response.headers = headers;
  return response;
}

function queueResponse(response: MockResponse) {
  mocks.request.mockImplementation((_options: unknown, callback: (res: MockResponse) => void) => {
    const request = new EventEmitter() as MockRequest;
    request.end = () => {
      queueMicrotask(() => callback(response));
    };
    request.destroy = (error?: Error) => {
      if (error) request.emit("error", error);
      response.destroy();
      return request;
    };
    return request;
  });
}

describe("safeFetchBuffer SSRF boundaries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolve4.mockReset();
    mocks.resolve6.mockReset();
    mocks.request.mockReset();
    mocks.resolve6.mockResolvedValue([]);
  });

  it("rejects private and link-local IP literals without making a request", async () => {
    await expect(safeFetchBuffer("http://127.0.0.1/private")).rejects.toBeInstanceOf(SSRFError);
    await expect(safeFetchBuffer("http://169.254.169.254/metadata")).rejects.toBeInstanceOf(SSRFError);
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("revalidates a redirect and rejects a private destination", async () => {
    queueResponse(makeResponse(302, { location: "http://127.0.0.1/private" }));

    await expect(safeFetchBuffer("http://93.184.216.34/start")).rejects.toBeInstanceOf(SSRFError);
    expect(mocks.request).toHaveBeenCalledTimes(1);
  });

  it("rejects DNS rebinding between validation and the pinned connection", async () => {
    mocks.resolve4
      .mockResolvedValueOnce(["93.184.216.34"])
      .mockResolvedValueOnce(["127.0.0.1"]);

    await expect(safeFetchBuffer("http://rebind.example/media")).rejects.toBeInstanceOf(SSRFError);
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("returns the downloaded buffer and remote content type", async () => {
    const payload = Buffer.from("fake-image");
    queueResponse(makeResponse(200, { "content-type": "image/png" }, Readable.from([payload])));

    await expect(safeFetchBufferWithMetadata("http://93.184.216.34/image")).resolves.toEqual({
      buffer: payload,
      contentType: "image/png",
    });
  });

  it("times out a response body that never finishes", async () => {
    const hanging = new Readable({ read() { /* deliberately never ends */ } });
    queueResponse(makeResponse(200, {}, hanging));

    await expect(safeFetchBuffer("http://93.184.216.34/slow", { timeoutMs: 20 })).rejects.toThrow(/timed out/);
  });
});
