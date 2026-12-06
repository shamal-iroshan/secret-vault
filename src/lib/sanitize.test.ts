// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import { sanitizeHtml } from "@/lib/sanitize";

describe("sanitizeHtml", () => {
  it("keeps allowed formatting", () => {
    expect(sanitizeHtml("<h2>Title</h2><p><strong>bold</strong> <em>it</em></p>")).toBe(
      "<h2>Title</h2><p><strong>bold</strong> <em>it</em></p>",
    );
  });

  it("removes scripts, event handlers and unsafe links", () => {
    const output = sanitizeHtml(
      '<p onclick="alert(1)">hi</p><script>alert(1)</script><img src=x onerror=alert(1)>' +
        '<a href="javascript:alert(1)">bad</a><a href="https://ok.example">ok</a>',
    );
    expect(output).not.toMatch(/script|onclick|onerror|javascript|<img/i);
    expect(output).toContain('<a href="https://ok.example" target="_blank" rel="noopener noreferrer">ok</a>');
    expect(output).toContain("<a>bad</a>");
  });

  it("unwraps unknown elements but keeps their text", () => {
    expect(sanitizeHtml("<div><span>text</span></div>")).toBe("text");
  });
});
