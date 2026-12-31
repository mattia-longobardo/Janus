/** Saves what the map shows as a PNG. html-to-image is loaded on the first export only. */
export async function exportPng(element: HTMLElement): Promise<void> {
  const { toPng } = await import("html-to-image");
  const backgroundColor = getComputedStyle(element.parentElement ?? element).backgroundColor;
  const url = await toPng(element, { backgroundColor });
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "janus-map.png";
  anchor.click();
}
