// The native disclosure remains keyboard-operable when JavaScript is off.
for (const menu of document.querySelectorAll("details.workspace-menu")) {
 const summary = menu.querySelector("summary");
 menu.addEventListener("keydown", event => {
  if (event.defaultPrevented || event.key !== "Escape" || !menu.open) return;
  event.preventDefault();
  menu.open = false;
  summary.focus();
 });
 menu.addEventListener("focusout", event => {
  if (menu.open && event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
 });
}
