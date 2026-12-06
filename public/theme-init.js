// Applies the saved theme before first paint to avoid a light/dark flash.
(function () {
  try {
    var theme = localStorage.getItem("sv-theme") || "system";
    var dark =
      theme === "dark" ||
      (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
  } catch (e) {}
})();
