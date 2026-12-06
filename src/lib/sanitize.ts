const ALLOWED_TAGS = new Set([
  "H1", "H2", "H3", "P", "BR", "UL", "OL", "LI", "STRONG", "B", "EM", "I",
  "U", "S", "A", "CODE", "PRE", "BLOCKQUOTE", "HR",
]);

/** Elements whose content must be dropped entirely, not unwrapped. */
const DROP_TAGS = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "TEMPLATE", "NOSCRIPT"]);

/**
 * Allow-list sanitiser for note HTML. Unknown elements are unwrapped (their
 * text kept), every attribute is stripped except http(s) `href` on links.
 */
export function sanitizeHtml(html: string): string {
  const document = new DOMParser().parseFromString(html, "text/html");

  function clean(node: Node) {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;

      const element = child as HTMLElement;
      if (DROP_TAGS.has(element.tagName)) {
        element.remove();
        continue;
      }
      if (!ALLOWED_TAGS.has(element.tagName)) {
        clean(element);
        element.replaceWith(...element.childNodes);
        continue;
      }

      for (const attribute of [...element.attributes]) {
        const keep =
          element.tagName === "A" &&
          attribute.name.toLowerCase() === "href" &&
          /^https?:\/\//i.test(attribute.value.trim());
        if (!keep) element.removeAttribute(attribute.name);
      }
      if (element.tagName === "A" && element.hasAttribute("href")) {
        element.setAttribute("target", "_blank");
        element.setAttribute("rel", "noopener noreferrer");
      }
      clean(element);
    }
  }

  clean(document.body);
  return document.body.innerHTML;
}
