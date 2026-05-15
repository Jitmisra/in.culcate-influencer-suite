import { type FormEvent, useState } from "react";
import { UploadCloud } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

export function AdminAssets() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const form = new FormData(e.currentTarget);
    const file = form.get("file") as File | null;
    if (!file) {
      setMsg("Pick a file first.");
      setBusy(false);
      return;
    }
    const title = String(form.get("title") || file.name);
    const assetType = String(form.get("asset_type") || "banner");
    const caption = String(form.get("caption") || "");
    const tags = String(form.get("tags") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const uploadForm = new FormData();
      uploadForm.set("file", file);
      uploadForm.set("filename", file.name);
      const upRes = await fetch("/api/admin/assets/upload", {
        method: "POST",
        credentials: "include",
        body: uploadForm,
      });
      const up = await upRes.json();

      const metaRes = await fetch("/api/admin/assets", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          asset_type: assetType,
          caption: caption || undefined,
          platform_tags: tags,
          storage_key: up.data.storage_key,
          size_bytes: up.data.size_bytes,
        }),
      });
      if (!metaRes.ok) throw new Error("Could not save asset");
      setMsg(`Uploaded "${title}"`);
      (e.target as HTMLFormElement).reset();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="font-display text-3xl">Asset library</h2>
        <p className="text-ink/55 text-sm mt-1">
          Upload brand-approved logos, banners, screenshots, and sample captions.
        </p>
      </div>

      <Card>
        <CardHeader title="Upload" />
        <CardBody>
          <form onSubmit={upload} className="space-y-4">
            <Input name="title" label="Title" required placeholder="e.g. Launch banner — 1080×1920" />
            <div>
              <label className="text-sm font-semibold">Asset type</label>
              <select
                name="asset_type"
                className="mt-1.5 w-full h-11 rounded-xl border border-ink/10 bg-white px-3.5 text-sm"
              >
                <option value="banner">Banner</option>
                <option value="logo">Logo</option>
                <option value="video">Video clip</option>
                <option value="screenshot">Screenshot</option>
                <option value="caption">Caption</option>
                <option value="guideline">Guideline (do/don't)</option>
              </select>
            </div>
            <Input
              name="tags"
              label="Platform tags (comma-separated)"
              placeholder="instagram, youtube, whatsapp"
            />
            <div>
              <label className="text-sm font-semibold">Caption (optional)</label>
              <textarea
                name="caption"
                rows={3}
                className="mt-1.5 w-full rounded-xl border border-ink/10 bg-white p-3 text-sm"
                placeholder="Sample caption your influencers can copy/paste"
              />
            </div>
            <div>
              <label className="text-sm font-semibold">File</label>
              <input
                name="file"
                type="file"
                required
                className="mt-1.5 block w-full text-sm file:mr-3 file:rounded-xl file:border-0 file:bg-ink file:text-cream file:px-4 file:py-2"
              />
            </div>
            <div className="flex justify-end items-center gap-3">
              {msg && <span className="text-sm text-ink/60">{msg}</span>}
              <Button type="submit" isLoading={busy} leftIcon={<UploadCloud size={14} />}>
                Upload asset
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
