"use client";
import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
export function ThemeToggle() {
  const [theme, setTheme] = useState("system");
  useEffect(() => {
    const stored = localStorage.getItem("erapor-theme") || "system";
    setTheme(stored);
    const media = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => { const t = localStorage.getItem("erapor-theme") || "system"; document.documentElement.dataset.theme = t === "system" ? media.matches ? "dark" : "light" : t; };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);
  function change() {
    const next = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
    setTheme(next); localStorage.setItem("erapor-theme", next);
    document.documentElement.dataset.theme = next === "system" ? matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light" : next;
  }
  return <button className="icon-button theme-button" onClick={change} title={`Tema: ${theme}. Klik untuk mengganti.`} aria-label={`Ganti tema, saat ini ${theme}`}>{theme === "dark" ? <Moon size={19} /> : theme === "light" ? <Sun size={19} /> : <Monitor size={19} />}</button>;
}
