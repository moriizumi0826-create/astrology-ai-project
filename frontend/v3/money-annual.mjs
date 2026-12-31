// Keep the submitted diagnosis in this document. Neither the URL nor the
// browser's history state or storage should contain any birth information.
const originalTitle = document.title;
const diagnosis = [document.querySelector("body > header"), document.querySelector("body > main")];
const pageStyles = () => Array.from(document.styleSheets).filter(sheet =>
  sheet.ownerNode?.matches("style[data-vite-dev-id]") ||
  (sheet.href && new URL(sheet.href).origin === location.origin && !sheet.disabled));
const originalSheets = new Set(pageStyles());
let annualSheets = [];
const annualHost = document.createElement("div");
const isAnnual = () => ["/money-year.html", "/love-year.html"].includes(location.pathname);
let unmount;
let loading;
let source;

function displayChart(active) {
  for (const item of diagnosis) item.style.display = active ? "none" : "";
  annualHost.hidden = !active;
  // The two independent V3 pages each define a global theme.
  for (const sheet of originalSheets) sheet.disabled = active;
  for (const sheet of annualSheets) sheet.disabled = !active;
  if (!active) document.title = originalTitle;
}

export function resetAnnual() {
  source = null;
  if (!unmount) return;
  unmount();
  unmount = null;
  annualHost.remove();
  displayChart(false);
}

export function annualLink(profile) {
  if (profile.date < "1952-01-01" || profile.date > "2027-12-31") return;
  return async event => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const link = event.currentTarget;
    if (loading) return;
    source = link;
    link.setAttribute("aria-busy", "true");
    try {
      loading = import("./trio/annual.jsx").finally(() => {
        if (!annualSheets.length) annualSheets = pageStyles().filter(sheet => !originalSheets.has(sheet));
      });
      const {mountAnnual} = await loading;
      if (!link.isConnected || link !== source) {
        displayChart(false);
        return;
      }
      unmount?.();
      document.body.append(annualHost);
      displayChart(true);
      unmount = mountAnnual(annualHost, "money", profile);
      history.pushState(null, "", link.href);
      link.textContent = "今年の金運を見る →";
      window.scrollTo(0, 0);
    } catch {
      resetAnnual();
      displayChart(false);
      if (link.isConnected) link.textContent = "年間グラフを再読み込み →";
    } finally {
      link.removeAttribute("aria-busy");
      loading = null;
    }
  };
}

window.addEventListener("popstate", () => {
  if (!unmount) {
    if (isAnnual()) location.reload();
    return;
  }
  displayChart(isAnnual());
  if (isAnnual()) {
    const heading = annualHost.querySelector("h1");
    if (heading) document.title = heading.textContent;
  } else source?.focus({preventScroll:true});
});
window.addEventListener("pageshow", event => {
  if (event.persisted && isAnnual()) location.reload();
});
