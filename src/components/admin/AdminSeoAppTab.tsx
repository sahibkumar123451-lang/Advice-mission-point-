import { useEffect, useState, type FormEvent } from 'react';
import { Globe, Keyboard, Save, Smartphone } from 'lucide-react';
import type { AppSeoConfig } from '../../types/coaching';
import { DEFAULT_APP_SEO_CONFIG } from '../../utils/seedData';

interface AdminSeoAppTabProps {
  authToken: string;
  initialConfig?: AppSeoConfig;
  onConfigSaved: (next: AppSeoConfig) => Promise<void>;
  onStatusMessage: (msg: string) => void;
  onErrorMessage: (msg: string) => void;
}

const INPUT_CLASS =
  'w-full px-3 py-2 text-sm bg-[#09090B] border border-zinc-700 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500';
const LABEL_CLASS = 'block text-xs font-semibold text-slate-300 mb-1';

export function AdminSeoAppTab({
  authToken,
  initialConfig,
  onConfigSaved,
  onStatusMessage,
  onErrorMessage,
}: AdminSeoAppTabProps) {
  const [form, setForm] = useState<AppSeoConfig>(initialConfig || DEFAULT_APP_SEO_CONFIG);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialConfig) {
      setForm(initialConfig);
    }
  }, [initialConfig]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      let savedConfig = form;
      if (authToken !== 'cloud-session') {
        const res = await fetch('/api/admin/app-config', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'x-admin-token': authToken,
          },
          body: JSON.stringify(form),
        });
        const body = (await res.json().catch(() => ({}))) as {
          appConfig?: AppSeoConfig;
          error?: string;
        };
        if (!res.ok || !body.appConfig) {
          onErrorMessage(body.error || 'Could not save SEO and App configuration.');
          return;
        }
        savedConfig = body.appConfig;
      }

      await onConfigSaved(savedConfig);
      onStatusMessage('Saved SEO Settings, Typing Assets links, and App Version info.');
    } catch {
      onErrorMessage('Failed to save SEO & App settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Typing Assets App Links */}
      <section className="p-4 sm:p-5 rounded-xl border border-zinc-800 bg-[#0D0F14] space-y-4">
        <div className="flex items-center gap-3">
          <img
            src="/assets/aistudio/Screenshot_20261207-191038_3_8378b95c.jpg"
            alt="Typing Assets"
            className="w-11 h-11 rounded-xl object-cover border border-zinc-700 shrink-0"
          />
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Keyboard className="w-4 h-4 text-sky-400" />
              <span>Typing Assets Links (Settings → Share &amp; Links)</span>
            </h3>
            <p className="text-xs text-slate-400">
              Set the official Typing Assets website or install URL here. Leave blank until ready
              so no fake link is shown.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={LABEL_CLASS}>Typing Assets App / Website URL</label>
            <input
              type="url"
              value={form.typingAssetsUrl}
              onChange={(e) => setForm((p) => ({ ...p, typingAssetsUrl: e.target.value }))}
              placeholder="https://typing-assets-url..."
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>Typing Assets Direct Install / APK / PWA URL</label>
            <input
              type="url"
              value={form.typingAssetsInstallUrl}
              onChange={(e) =>
                setForm((p) => ({ ...p, typingAssetsInstallUrl: e.target.value }))
              }
              placeholder="https://typing-assets-install-url..."
              className={INPUT_CLASS}
            />
          </div>
        </div>
      </section>

      {/* App Version & Release Notes (Shown in Settings -> App Settings -> App Updates & Info) */}
      <section className="p-4 sm:p-5 rounded-xl border border-zinc-800 bg-[#0D0F14] space-y-4">
        <div className="flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm sm:text-base font-bold text-white">
            App Version &amp; Release Notes
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className={LABEL_CLASS}>Current App Version</label>
            <input
              type="text"
              value={form.appVersion}
              onChange={(e) => setForm((p) => ({ ...p, appVersion: e.target.value }))}
              placeholder="2.2.0"
              className={INPUT_CLASS}
            />
          </div>
          <div className="md:col-span-2">
            <label className={LABEL_CLASS}>App Updates &amp; Info Summary (for Students)</label>
            <textarea
              rows={2}
              value={form.appReleaseNotes}
              onChange={(e) => setForm((p) => ({ ...p, appReleaseNotes: e.target.value }))}
              placeholder="What's new in this update..."
              className={INPUT_CLASS}
            />
          </div>
        </div>
      </section>

      {/* SEO & Metadata Settings (Admin Only) */}
      <section className="p-4 sm:p-5 rounded-xl border border-zinc-800 bg-[#0D0F14] space-y-4">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-blue-400" />
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white">
              Search Engine Optimization (SEO) — Admin Only
            </h3>
            <p className="text-xs text-slate-400">
              Controls document title, meta description, OpenGraph share cards, robots.txt, and
              sitemap.xml. Hidden from student views.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={LABEL_CLASS}>SEO Title</label>
            <input
              type="text"
              value={form.seoTitle}
              onChange={(e) => setForm((p) => ({ ...p, seoTitle: e.target.value }))}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className={LABEL_CLASS}>Canonical URL</label>
            <input
              type="url"
              value={form.canonicalUrl}
              onChange={(e) => setForm((p) => ({ ...p, canonicalUrl: e.target.value }))}
              placeholder="https://advicecoachingclasses.example"
              className={INPUT_CLASS}
            />
          </div>

          <div className="md:col-span-2">
            <label className={LABEL_CLASS}>Meta Description</label>
            <textarea
              rows={2}
              value={form.metaDescription}
              onChange={(e) => setForm((p) => ({ ...p, metaDescription: e.target.value }))}
              className={INPUT_CLASS}
            />
          </div>

          <div className="md:col-span-2">
            <label className={LABEL_CLASS}>Keywords (comma separated)</label>
            <input
              type="text"
              value={form.keywords}
              onChange={(e) => setForm((p) => ({ ...p, keywords: e.target.value }))}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className={LABEL_CLASS}>OpenGraph Share Title</label>
            <input
              type="text"
              value={form.ogTitle}
              onChange={(e) => setForm((p) => ({ ...p, ogTitle: e.target.value }))}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className={LABEL_CLASS}>Favicon URL / Path</label>
            <input
              type="text"
              value={form.faviconUrl}
              onChange={(e) => setForm((p) => ({ ...p, faviconUrl: e.target.value }))}
              className={INPUT_CLASS}
            />
          </div>

          <div className="md:col-span-2">
            <label className={LABEL_CLASS}>OpenGraph Description</label>
            <textarea
              rows={2}
              value={form.ogDescription}
              onChange={(e) => setForm((p) => ({ ...p, ogDescription: e.target.value }))}
              className={INPUT_CLASS}
            />
          </div>

          <div className="md:col-span-2">
            <label className={LABEL_CLASS}>OpenGraph Image URL / Path</label>
            <input
              type="text"
              value={form.ogImageUrl}
              onChange={(e) => setForm((p) => ({ ...p, ogImageUrl: e.target.value }))}
              placeholder="/logo.png"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className={LABEL_CLASS}>robots.txt</label>
            <textarea
              rows={5}
              value={form.robotsTxt}
              onChange={(e) => setForm((p) => ({ ...p, robotsTxt: e.target.value }))}
              className={`${INPUT_CLASS} font-mono text-xs`}
            />
          </div>

          <div>
            <label className={LABEL_CLASS}>sitemap.xml</label>
            <textarea
              rows={5}
              value={form.sitemapXml}
              onChange={(e) => setForm((p) => ({ ...p, sitemapXml: e.target.value }))}
              className={`${INPUT_CLASS} font-mono text-xs`}
            />
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-bold text-white cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save SEO & App Settings'}</span>
        </button>
      </div>
    </form>
  );
}
