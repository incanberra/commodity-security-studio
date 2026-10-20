// Preview sizing is independent of publication dimensions and exported SVGs.
export function installPreview({ container, button }) {
  let frame = 0;

  function layout() {
    frame = 0;
    const svg = container.querySelector("svg");
    if (!svg || !container.getClientRects().length) return;
    const viewport = window.visualViewport;
    const height = viewport?.height || window.innerHeight;
    const bottom = height + (viewport?.offsetTop || 0);
    const top = Math.max(0, container.getBoundingClientRect().top);
    // When the page chrome fills a very short screen, keep a usable preview
    // that can be reached by scrolling the page.
    const minimumHeight = Math.min(180, height * 0.4);
    const availableHeight =
      top < bottom - 24 ? bottom - top - 24 : minimumHeight;
    const ratio = svg.viewBox.baseVal.height / svg.viewBox.baseVal.width;
    const width = Math.max(
      1,
      Math.floor(
        Math.min(container.clientWidth, (availableHeight - 2) / ratio + 2),
      ),
    );
    container.style.setProperty("--preview-fit-width", width + "px");
    container.style.setProperty(
      "--preview-height",
      Math.floor(availableHeight) + "px",
    );
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(layout);
  }

  button.addEventListener("click", () => {
    const enlarged = container.classList.toggle("enlarged");
    button.setAttribute("aria-pressed", String(enlarged));
    button.textContent = enlarged ? "Fit preview" : "Enlarge preview";
    container.tabIndex = enlarged ? 0 : -1;
    container.setAttribute(
      "aria-label",
      enlarged
        ? "Enlarged chart preview. Scroll to inspect the whole chart."
        : "Chart preview fitted to the screen",
    );
    container.scrollLeft = 0;
    container.scrollTop = 0;
    schedule();
  });

  window.addEventListener("resize", schedule);
  window.visualViewport?.addEventListener("resize", schedule);
  const observer = new ResizeObserver(schedule);
  observer.observe(container.parentElement);
  for (const node of container.parentElement.querySelectorAll(
    ".preview-toolbar, .selected-series",
  )) {
    observer.observe(node);
  }
  return schedule;
}
