"use client";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, KeyRound, Pencil, Plus, RotateCcw, ShieldCheck, Sparkles, Trash2, X } from "lucide-react";

export type DialogVariant = "danger" | "warning" | "primary" | "success" | "info";

export interface ConfirmDialogOptions {
  title: string;
  description: string;
  detail?: string;
  variant?: DialogVariant;
  icon?: "delete" | "reset" | "edit" | "generate" | "security" | "info";
  confirmText?: string;
  cancelText?: string;
  mode?: "confirm" | "alert";
  input?: {
    label: string;
    placeholder?: string;
    required?: boolean;
    defaultValue?: string;
  };
}

interface DialogStoreState {
  open: boolean;
  closing: boolean;
  options: ConfirmDialogOptions | null;
  inputValue: string;
  inputError: string;
}

type Resolver = (result: { confirmed: boolean; inputValue: string }) => void;

const baseState: DialogStoreState = {
  open: false,
  closing: false,
  options: null,
  inputValue: "",
  inputError: ""
};

let dialogStore: DialogStoreState = baseState;
let alpineLoaded = false;
let activeResolver: Resolver | null = null;
const subscribers = new Set<() => void>();

function notify() {
  subscribers.forEach(fn => fn());
}

function bootAlpineBrowserOnly() {
  if (alpineLoaded || typeof window === "undefined") return;
  alpineLoaded = true;
  void import("alpinejs").then(mod => {
    const Alpine = mod.default;
    const reactive = Alpine.reactive(dialogStore);
    dialogStore = reactive;
    Alpine.store("eraporDialog", reactive);
    Alpine.effect(() => {
      void reactive.open;
      void reactive.closing;
      void reactive.inputValue;
      void reactive.inputError;
      void reactive.options;
      notify();
    });
  }).catch(() => {});
}

export function alpineConfirm(options: ConfirmDialogOptions): Promise<{ confirmed: boolean; inputValue: string }> {
  bootAlpineBrowserOnly();
  if (activeResolver) {
    activeResolver({ confirmed: false, inputValue: "" });
    activeResolver = null;
  }
  dialogStore.options = { mode: "confirm", variant: "primary", ...options };
  dialogStore.inputValue = options.input?.defaultValue || "";
  dialogStore.inputError = "";
  dialogStore.closing = false;
  dialogStore.open = true;
  notify();
  return new Promise(resolve => {
    activeResolver = resolve;
  });
}

export async function confirmAction(options: ConfirmDialogOptions): Promise<boolean> {
  const res = await alpineConfirm(options);
  return res.confirmed;
}

export async function promptAction(
  options: Omit<ConfirmDialogOptions, "input"> & {
    inputLabel: string;
    inputPlaceholder?: string;
    defaultValue?: string;
  }
): Promise<string | null> {
  const res = await alpineConfirm({
    ...options,
    input: {
      label: options.inputLabel,
      placeholder: options.inputPlaceholder,
      required: true,
      defaultValue: options.defaultValue
    }
  });
  return res.confirmed ? res.inputValue.trim() : null;
}

export async function alertAction(options: Omit<ConfirmDialogOptions, "mode" | "cancelText">): Promise<void> {
  await alpineConfirm({ ...options, mode: "alert" });
}

function closeWith(confirmed: boolean) {
  if (confirmed && dialogStore.options?.input?.required && !dialogStore.inputValue.trim()) {
    dialogStore.inputError = "Kolom ini wajib diisi sebelum melanjutkan.";
    notify();
    return;
  }
  const value = dialogStore.inputValue;
  dialogStore.closing = true;
  notify();
  setTimeout(() => {
    dialogStore.open = false;
    dialogStore.closing = false;
    notify();
    const resolver = activeResolver;
    activeResolver = null;
    resolver?.({ confirmed, inputValue: value });
  }, 150);
}

function VariantIcon({ variant, icon }: { variant: DialogVariant; icon?: ConfirmDialogOptions["icon"] }) {
  if (icon === "delete" || (variant === "danger" && !icon)) return <Trash2 size={21} />;
  if (icon === "reset") return <KeyRound size={21} />;
  if (icon === "edit") return <Pencil size={21} />;
  if (icon === "generate") return <Sparkles size={21} />;
  if (icon === "security") return <ShieldCheck size={21} />;
  if (variant === "warning") return <RotateCcw size={21} />;
  if (variant === "success") return <CheckCircle2 size={21} />;
  if (variant === "danger") return <AlertTriangle size={21} />;
  return <Info size={21} />;
}

export function AlpineDialogHost() {
  const [, setTick] = useState(0);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bootAlpineBrowserOnly();
    const rerender = () => setTick(t => t + 1);
    subscribers.add(rerender);
    return () => {
      subscribers.delete(rerender);
    };
  }, []);

  const isOpen = Boolean(dialogStore.open && dialogStore.options);

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.activeElement as HTMLElement | null;
    const timer = setTimeout(() => {
      if (dialogStore.options?.input) inputRef.current?.focus();
      else confirmBtnRef.current?.focus();
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        closeWith(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey, true);
      prev?.focus?.();
    };
  }, [isOpen, dialogStore.options]);

  if (!isOpen || !dialogStore.options) return null;

  const opts = dialogStore.options;
  const variant: DialogVariant = opts.variant || "primary";
  const isAlert = opts.mode === "alert";

  return (
    <div
      className={`alpine-backdrop ${dialogStore.closing ? "is-closing" : "is-open"}`}
      data-alpine-dialog="true"
      onClick={e => {
        if (e.target === e.currentTarget) closeWith(false);
      }}
    >
      <section
        className={`alpine-dialog alpine-dialog-${variant} ${dialogStore.closing ? "is-closing" : "is-open"}`}
        role={variant === "danger" ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-labelledby="alpine-dialog-title"
      >
        <button
          type="button"
          className="alpine-close-btn"
          aria-label="Tutup dialog"
          onClick={() => closeWith(false)}
        >
          <X size={18} />
        </button>

        <div className="alpine-dialog-body">
          <div className={`alpine-icon-ring ring-${variant}`}>
            <VariantIcon variant={variant} icon={opts.icon} />
          </div>
          <div className="alpine-dialog-content">
            <h3 id="alpine-dialog-title">{opts.title}</h3>
            <p>{opts.description}</p>
            {opts.detail && <div className="alpine-detail-chip">{opts.detail}</div>}
            {opts.input && (
              <label className="alpine-prompt-field">
                <span>
                  {opts.input.label}
                  {opts.input.required && <b className="required"> *</b>}
                </span>
                <textarea
                  ref={inputRef}
                  rows={3}
                  value={dialogStore.inputValue}
                  placeholder={opts.input.placeholder || "Tuliskan keterangan…"}
                  onChange={e => {
                    dialogStore.inputValue = e.target.value;
                    if (dialogStore.inputError) dialogStore.inputError = "";
                    notify();
                  }}
                />
                {dialogStore.inputError && <small className="alpine-field-err">{dialogStore.inputError}</small>}
              </label>
            )}
          </div>
        </div>

        <div className="alpine-dialog-footer">
          {!isAlert && (
            <button type="button" className="button secondary alpine-btn" onClick={() => closeWith(false)}>
              {opts.cancelText || "Batal"}
            </button>
          )}
          <button
            ref={confirmBtnRef}
            type="button"
            className={`button alpine-btn alpine-confirm-${variant}`}
            onClick={() => closeWith(true)}
          >
            {opts.confirmText || (isAlert ? "Mengerti" : variant === "danger" ? "Ya, Hapus" : "Lanjutkan")}
          </button>
        </div>
      </section>
    </div>
  );
}

export function AlpineModal({
  open,
  onClose,
  title,
  eyebrow = "eRapor PK",
  subtitle,
  tone = "primary",
  icon = "edit",
  wide = false,
  busy = false,
  children
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  subtitle?: string;
  tone?: DialogVariant;
  icon?: "edit" | "add" | "reset" | "delete" | "generate" | "security";
  wide?: boolean;
  busy?: boolean;
  children: React.ReactNode;
}) {
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    bootAlpineBrowserOnly();
    if (open) {
      setRendered(true);
      setClosing(false);
    } else if (rendered) {
      setClosing(true);
      const id = setTimeout(() => {
        setRendered(false);
        setClosing(false);
      }, 150);
      return () => clearTimeout(id);
    }
  }, [open, rendered]);

  if (!rendered) return null;

  const HeaderIcon =
    icon === "add"
      ? Plus
      : icon === "delete"
        ? Trash2
        : icon === "reset"
          ? KeyRound
          : icon === "generate"
            ? Sparkles
            : icon === "security"
              ? ShieldCheck
              : Pencil;

  return (
    <div
      className={`modal-overlay alpine-modal-backdrop ${closing ? "is-closing" : "is-open"}`}
      data-alpine-modal="true"
      onClick={e => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <section
        className={`modal alpine-modal-card ${wide ? "modal-wide" : ""} ${closing ? "is-closing" : "is-open"}`}
        role="dialog"
        aria-modal="true"
      >
        <div className="modal-header alpine-modal-header">
          <div className="alpine-modal-title-group">
            <span className={`alpine-icon-ring small ring-${tone}`}>
              <HeaderIcon size={18} />
            </span>
            <div>
              <span className="eyebrow">{eyebrow}</span>
              <h2>{title}</h2>
              {subtitle && <p className="alpine-modal-sub">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            className="alpine-close-btn static"
            aria-label="Tutup dialog"
            disabled={busy}
            onClick={onClose}
          >
            <X size={19} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
