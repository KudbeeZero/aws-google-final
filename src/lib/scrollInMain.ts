/** Brings an element to the top of the app's scrolling area. Plain scrollIntoView also scrolls the document behind
 * the app shell, which pushed the top bar off screen. Outside the main area it falls back to scrollIntoView. */
export const scrollInMain = (el: HTMLElement | null, gap = 16) => {
  if (!el) return;
  const main = el.closest("main");
  if (!main) return el.scrollIntoView({ block: "start" });
  main.scrollTo({ top: main.scrollTop + el.getBoundingClientRect().top - main.getBoundingClientRect().top - gap });
};
