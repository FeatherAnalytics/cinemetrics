// Stand in for the Next router when mounting the explorer provider in jsdom.
export function navigatePage(path: string, push: boolean) {
  if (push) window.history.pushState(null, "", path);
  else window.history.replaceState(null, "", path);
}
