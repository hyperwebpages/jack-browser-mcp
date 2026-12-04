/**
 * @param {string | undefined} url
 */
export function hostnameFromUrl(url) {
  if (!url) return "";
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

/**
 * @param {import('playwright').Page[]} pages
 */
export async function primaryPageUrl(pages) {
  const page = pages[0];
  if (!page) return "about:blank";
  try {
    return page.url();
  } catch {
    return "about:blank";
  }
}