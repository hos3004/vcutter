export function getPlatform(): "windows" | "macos" | "linux" {
  if (navigator.userAgent.includes("Windows")) return "windows";
  if (navigator.userAgent.includes("Mac")) return "macos";
  return "linux";
}

export function getDefaultOutputDir(): string {
  const plat = getPlatform();
  if (plat === "windows") return "C:\\Users\\" + (navigator.userAgent.match(/Windows\s*NT.*?(\w+)/)?.[1] || "user") + "\\Videos";
  if (plat === "macos") return "~/Movies";
  return "~/Videos";
}
