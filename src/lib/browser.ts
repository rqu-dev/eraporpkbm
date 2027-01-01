import fs from "node:fs";
import path from "node:path";
import { chromium, type Browser } from "playwright";

export type DetectedBrowser = {
  name: string;
  executablePath: string;
};

function windowsCandidates(): DetectedBrowser[] {
  const pf = process.env.ProgramFiles || "C:\\Program Files";
  const pf86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
  const local = process.env.LOCALAPPDATA || "";

  return [
    { name: "Chromium", executablePath: path.join(pf, "Chromium", "Application", "chrome.exe") },
    { name: "Chromium", executablePath: path.join(pf86, "Chromium", "Application", "chrome.exe") },
    ...(local ? [{ name: "Chromium", executablePath: path.join(local, "Chromium", "Application", "chrome.exe") }] : []),
    { name: "Google Chrome", executablePath: path.join(pf, "Google", "Chrome", "Application", "chrome.exe") },
    { name: "Google Chrome", executablePath: path.join(pf86, "Google", "Chrome", "Application", "chrome.exe") },
    ...(local ? [{ name: "Google Chrome", executablePath: path.join(local, "Google", "Chrome", "Application", "chrome.exe") }] : []),
    { name: "Microsoft Edge", executablePath: path.join(pf, "Microsoft", "Edge", "Application", "msedge.exe") },
    { name: "Microsoft Edge", executablePath: path.join(pf86, "Microsoft", "Edge", "Application", "msedge.exe") },
    ...(local ? [{ name: "Microsoft Edge", executablePath: path.join(local, "Microsoft", "Edge", "Application", "msedge.exe") }] : []),
    { name: "Brave", executablePath: path.join(pf, "BraveSoftware", "Brave-Browser", "Application", "brave.exe") },
    { name: "Brave", executablePath: path.join(pf86, "BraveSoftware", "Brave-Browser", "Application", "brave.exe") },
    ...(local ? [{ name: "Brave", executablePath: path.join(local, "BraveSoftware", "Brave-Browser", "Application", "brave.exe") }] : [])
  ];
}

function posixCandidates(): DetectedBrowser[] {
  return [
    { name: "Chromium", executablePath: "/usr/bin/chromium" },
    { name: "Chromium", executablePath: "/usr/bin/chromium-browser" },
    { name: "Google Chrome", executablePath: "/usr/bin/google-chrome" },
    { name: "Google Chrome", executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" },
    { name: "Microsoft Edge", executablePath: "/usr/bin/microsoft-edge" },
    { name: "Microsoft Edge", executablePath: "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" },
    { name: "Brave", executablePath: "/usr/bin/brave-browser" },
    { name: "Brave", executablePath: "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser" }
  ];
}

export function findSystemBrowser(): DetectedBrowser | null {
  const candidates = process.platform === "win32" ? windowsCandidates() : posixCandidates();
  for (const item of candidates) {
    try {
      if (fs.existsSync(item.executablePath)) return item;
    } catch {
      // ignore permission errors on candidate paths
    }
  }
  return null;
}

/**
 * Launches a headless Chromium-based browser for PDF rendering.
 * Prefers Playwright's managed Chromium if installed, otherwise automatically
 * falls back to system Chromium, Google Chrome, Microsoft Edge, or Brave.
 */
export async function launchPdfBrowser(): Promise<Browser> {
  const bundledPath = chromium.executablePath();
  if (bundledPath && fs.existsSync(bundledPath)) {
    return chromium.launch({ headless: true });
  }

  const systemBrowser = findSystemBrowser();
  if (systemBrowser) {
    return chromium.launch({
      headless: true,
      executablePath: systemBrowser.executablePath
    });
  }

  return chromium.launch({ headless: true });
}
