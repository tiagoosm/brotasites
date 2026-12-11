// The phone menu of a 1.3 site (E56 PR 5a): <details> opens and closes it without script; this
// adds Escape (focus back on the toggle) and closes it once a link is chosen.

for (const menu of document.querySelectorAll<HTMLDetailsElement>("[data-nav-menu]")) {
  const toggle = menu.querySelector("summary");
  menu.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menu.open) {
      menu.open = false;
      toggle?.focus();
    }
  });
  for (const link of menu.querySelectorAll("a")) {
    link.addEventListener("click", () => {
      menu.open = false;
    });
  }
}
