"use client";
import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Mic, Square, Wand2, X } from "lucide-react";
import { koraRequest, KoraApiError, type StudioTheme, type WebsiteAsset } from "@/lib/kora/client";
import { useVoice } from "./use-voice";

export async function uploadPicture(siteId: string, file: File) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw new Error("Use a JPG, PNG or WebP picture.");
  if (file.size > 5 * 1024 * 1024) throw new Error("Pictures can be up to 5 MB.");
  const form = new FormData();
  form.set("file", file);
  const response = await fetch(`/api/kora/websites/${siteId}/assets`, { method: "POST", body: form });
  const result = await response.json();
  if (!response.ok) throw new KoraApiError(result.message || "The upload failed. Please try again.", response.status);
  return result.data as WebsiteAsset;
}

export function VoiceButton({ onText, onError, disabled }: { onText: (text: string) => void; onError: (error: unknown) => void; disabled?: boolean }) {
  const voice = useVoice(onText, (message) => onError(new Error(message)));
  if (!voice.supported) return null;
  return (
    <button type="button" className={`ws-icon ${voice.listening ? "is-listening" : ""}`} disabled={disabled && !voice.listening} aria-pressed={voice.listening}
      aria-label={voice.listening ? "Stop listening" : "Speak"} title={voice.listening ? "Stop listening" : "Speak instead of typing"} onClick={voice.toggle}>
      {voice.listening ? <Square size={15} /> : <Mic size={18} />}
    </button>
  );
}

export function UploadButton({ siteId, onUploaded, onError, children, disabled, multiple, className = "" }: {
  siteId: string; onUploaded: (asset: WebsiteAsset) => void; onError: (error: unknown) => void; children: React.ReactNode; disabled?: boolean; multiple?: boolean; className?: string;
}) {
  const input = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false);
  return (
    <>
      <button type="button" className={className} disabled={disabled || busy} aria-label="Upload a picture" title="Upload a picture" onClick={() => input.current?.click()}>
        {busy ? <Loader2 size={18} className="kw-spin" /> : children}
      </button>
      <input ref={input} type="file" hidden multiple={multiple} accept="image/png,image/jpeg,image/webp" onChange={async (event) => {
        const files = [...(event.target.files || [])];
        event.target.value = "";
        setBusy(true);
        try { for (const file of files.slice(0, 12)) onUploaded(await uploadPicture(siteId, file)); } catch (error) { onError(error); } finally { setBusy(false); }
      }} />
    </>
  );
}

export function ThemeCards({ themes, value, onPick, disabled }: { themes: StudioTheme[]; value: string; onPick: (id: string) => void; disabled?: boolean }) {
  return (
    <div className="ws-themes" role="group" aria-label="Website style">
      {themes.map((theme) => (
        <button key={theme.id} type="button" aria-pressed={value === theme.id} disabled={disabled} onClick={() => onPick(theme.id)}>
          <span className="ws-theme" style={{ background: theme.bg, color: theme.text }} aria-hidden="true">
            <b style={{ fontFamily: theme.heading }}>Aa</b>
            <i style={{ background: theme.surface }} />
            <em style={{ background: theme.accent, borderRadius: Math.min(theme.radius, 10) }} />
          </span>
          <strong>{theme.label}</strong>
          <small>{theme.hint}</small>
        </button>
      ))}
    </div>
  );
}

/** Upload a photo, describe one for Kora to create, or choose one that is already there. */
export function PicturePicker({ siteId, title, hint, busy, canWrite, onPick, onClose, onBusy, onError }: {
  siteId: string; title: string; hint: string; busy: boolean; canWrite: boolean; onPick: (asset: WebsiteAsset) => void; onClose?: () => void; onBusy: (label: string) => void; onError: (error: unknown) => void;
}) {
  const [assets, setAssets] = useState<WebsiteAsset[] | null>(null), [prompt, setPrompt] = useState("");
  useEffect(() => {
    let active = true;
    koraRequest<WebsiteAsset[]>(`websites/${siteId}/assets`).then((data) => { if (active) setAssets(data); }).catch((error) => { if (active) { setAssets([]); onError(error); } });
    return () => { active = false; };
  }, [siteId, onError]);
  const add = (asset: WebsiteAsset) => setAssets((current) => [asset, ...(current || [])]);
  async function create(event: React.FormEvent) {
    event.preventDefault();
    onBusy("Kora is making your picture. This can take a minute");
    try { add(await koraRequest<WebsiteAsset>(`websites/${siteId}/picture`, "POST", { prompt })); setPrompt(""); } catch (error) { onError(error); } finally { onBusy(""); }
  }
  return (
    <div className="ws-panel-body">
      <div className="ws-panel-title"><h2>{title}</h2>{onClose && <button type="button" className="ws-icon" aria-label="Cancel" onClick={onClose}><X size={17} /></button>}</div>
      <p className="ws-hint">{hint}</p>
      <UploadButton siteId={siteId} multiple className="ws-wide" disabled={busy || !canWrite} onUploaded={add} onError={onError}><ImagePlus size={18} /> Upload photos</UploadButton>
      <form className="ws-stack" onSubmit={create}>
        <label>Or let Kora make one
          <textarea required rows={2} maxLength={1000} value={prompt} placeholder="A bright, modern salon with plants" onChange={(event) => setPrompt(event.target.value)} />
        </label>
        <button className="ws-wide" disabled={busy || !canWrite || !prompt.trim()}><Wand2 size={17} /> Create picture</button>
      </form>
      {assets === null ? <p className="ws-hint">Loading your photos…</p> : !assets.length ? <p className="ws-hint">Your photos will appear here.</p> : (
        <div className="ws-photos">{assets.map((asset) => (
          // eslint-disable-next-line @next/next/no-img-element
          <button type="button" key={asset._id} disabled={busy || !canWrite} aria-label={`Use ${asset.name}`} title={asset.name} onClick={() => onPick(asset)}><img src={asset.file.url} alt="" loading="lazy" /></button>
        ))}</div>
      )}
    </div>
  );
}
