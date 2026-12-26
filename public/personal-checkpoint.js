document.documentElement.dataset.theme = localStorage.getItem("offline-chess.theme.v1") || "dark";
const target = new URL(new URLSearchParams(location.search).get("return") || "/", location.origin);
const allowed = ["/blind-chess/", "/pgn-reader/", "/woodpecker-generator/", "/woodpecker-trainer/"];
if (target.origin === location.origin && allowed.includes(target.pathname)) {
  document.querySelector("[data-return]").href = target.pathname + target.search;
}
