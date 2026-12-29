export function focusNewLearningPageForm() {
  const section = document.getElementById("new-page");
  section?.scrollIntoView({ block: "start" });
  const title = document.getElementById("new-page-title");
  if (title instanceof HTMLInputElement) {
    title.focus({ preventScroll: true });
  }
}
