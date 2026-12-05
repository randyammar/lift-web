import { describe, expect, it, vi } from "vitest";
import { downloadCsv } from "./csv";

describe("downloadCsv", () => {
  it("escapes commas, quotes and newlines, and joins rows with CRLF", async () => {
    let capturedBlob: Blob | undefined;
    vi.spyOn(URL, "createObjectURL").mockImplementation((blob: Blob) => {
      capturedBlob = blob;
      return "blob:mock";
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    downloadCsv(
      "test.csv",
      ["Name", "Note"],
      [
        ["Simple", "no special chars"],
        ["Has, comma", 'Has "quotes"'],
        ["Has\nnewline", 42],
      ]
    );

    const text = await capturedBlob!.text();
    expect(text).toBe(
      ["Name,Note", "Simple,no special chars", '"Has, comma","Has ""quotes"""', '"Has\nnewline",42'].join("\r\n")
    );
    expect(capturedBlob!.type).toBe("text/csv;charset=utf-8;");
  });

  it("triggers a download with the given filename", () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock");
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    let downloadName = "";
    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      const el = originalCreateElement(tag);
      if (tag === "a") {
        Object.defineProperty(el, "download", {
          set(v) {
            downloadName = v;
          },
          get() {
            return downloadName;
          },
        });
      }
      return el;
    });

    downloadCsv("my-export.csv", ["A"], [["1"]]);

    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(downloadName).toBe("my-export.csv");
  });
});
