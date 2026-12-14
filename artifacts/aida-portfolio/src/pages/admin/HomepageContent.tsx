import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import {
  loadShopSettings,
  saveShopSettingsAndWait,
  type HomepageContent,
  type ShopSettings,
} from "@/lib/store";
import { ADMIN_PASSWORD_SESSION_KEY } from "@/pages/Admin";
import { isPurchasable } from "@/lib/product-status";

const field = "mt-1 min-h-11 w-full border border-ink/20 bg-paper px-3";
export default function HomepageContentAdmin() {
  const [settings, setSettings] = useState<ShopSettings>(() =>
    loadShopSettings(),
  );
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const content = settings.homepageContent;
  const eligibleOriginals = settings.originalProducts.filter(
    (product) =>
      product.kind === "original" &&
      product.availableInTurkiye !== false &&
      isPurchasable(product),
  );
  const eligiblePrints = settings.printProducts.filter(
    (product) =>
      product.kind === "print" &&
      (product.category || "print") === "print" &&
      product.availableInTurkiye !== false &&
      isPurchasable(product),
  );
  const setContent = async (next: HomepageContent, persist = false) => {
    const nextSettings = { ...settings, homepageContent: next };
    setSettings(nextSettings);
    if (!persist) return;
    setSaving(true);
    setSaveMessage("");
    try {
      await saveShopSettingsAndWait(nextSettings);
      setSaveMessage("Image uploaded and homepage updated.");
    } catch (error) {
      setSaveMessage(
        error instanceof Error ? error.message : "Homepage update failed.",
      );
      throw error;
    } finally {
      setSaving(false);
    }
  };
  const save = async () => {
    setSaving(true);
    try {
      await saveShopSettingsAndWait(settings);
      setSaveMessage("Homepage changes saved.");
    } catch (error) {
      setSaveMessage(
        error instanceof Error ? error.message : "Homepage update failed.",
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <AdminLayout
      title="Homepage"
      actions={
        <Button className="button-primary" onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save changes"}
        </Button>
      }
    >
      {saveMessage && (
        <p
          className="mb-5 border border-ink/15 bg-paper px-4 py-3 text-sm"
          role="status"
        >
          {saveMessage}
        </p>
      )}
      <Tabs defaultValue="landing">
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="landing">Hero &amp; navigation</TabsTrigger>
          <TabsTrigger value="showcases">Artwork showcases</TabsTrigger>
          <TabsTrigger value="studio">Studio &amp; artist</TabsTrigger>
        </TabsList>
        <TabsContent value="landing" forceMount className="space-y-4 data-[state=inactive]:hidden">
        <Editor title="Hero">
          <ImageField
            label="Hero image"
            value={content.hero.image}
            onChange={(image, persist) =>
              setContent(
                { ...content, hero: { ...content.hero, image } },
                persist,
              )
            }
          />
          <Text
            label="Eyebrow"
            value={content.hero.eyebrow}
            onChange={(eyebrow) =>
              setContent({ ...content, hero: { ...content.hero, eyebrow } })
            }
          />
          <Text
            label="Headline"
            area
            value={content.hero.headline}
            onChange={(headline) =>
              setContent({ ...content, hero: { ...content.hero, headline } })
            }
          />
          <Text
            label="Supporting text"
            area
            value={content.hero.supportingText}
            onChange={(supportingText) =>
              setContent({
                ...content,
                hero: { ...content.hero, supportingText },
              })
            }
          />
          <Text
            label="Primary CTA text"
            value={content.hero.primaryCtaText}
            onChange={(primaryCtaText) =>
              setContent({
                ...content,
                hero: { ...content.hero, primaryCtaText },
              })
            }
          />
          <Text
            label="Primary CTA URL"
            value={content.hero.primaryCtaUrl}
            onChange={(primaryCtaUrl) =>
              setContent({
                ...content,
                hero: { ...content.hero, primaryCtaUrl },
              })
            }
          />
          <Text
            label="Secondary CTA text"
            value={content.hero.secondaryCtaText}
            onChange={(secondaryCtaText) =>
              setContent({
                ...content,
                hero: { ...content.hero, secondaryCtaText },
              })
            }
          />
          <Text
            label="Secondary CTA URL"
            value={content.hero.secondaryCtaUrl}
            onChange={(secondaryCtaUrl) =>
              setContent({
                ...content,
                hero: { ...content.hero, secondaryCtaUrl },
              })
            }
          />
        </Editor>
        <Editor title="Creative paths">
          <ImageField
            label="Painting image"
            value={content.paintingPath.image}
            onChange={(image, persist) =>
              setContent(
                {
                  ...content,
                  paintingPath: { ...content.paintingPath, image },
                },
                persist,
              )
            }
          />
          <Text
            label="Painting heading"
            value={content.paintingPath.heading}
            onChange={(heading) =>
              setContent({
                ...content,
                paintingPath: { ...content.paintingPath, heading },
              })
            }
          />
          <Text
            label="Painting description"
            value={content.paintingPath.description}
            onChange={(description) =>
              setContent({
                ...content,
                paintingPath: { ...content.paintingPath, description },
              })
            }
          />
          <ImageField
            label="Animation poster"
            value={content.movingPath.image}
            onChange={(image, persist) =>
              setContent(
                {
                  ...content,
                  movingPath: { ...content.movingPath, image },
                },
                persist,
              )
            }
          />
          <Text
            label="Preview video URL"
            value={content.movingPath.previewVideo || ""}
            onChange={(previewVideo) =>
              setContent({
                ...content,
                movingPath: { ...content.movingPath, previewVideo },
              })
            }
          />
          <Text
            label="Animation heading"
            value={content.movingPath.heading}
            onChange={(heading) =>
              setContent({
                ...content,
                movingPath: { ...content.movingPath, heading },
              })
            }
          />
          <Text
            label="Animation description"
            value={content.movingPath.description}
            onChange={(description) =>
              setContent({
                ...content,
                movingPath: { ...content.movingPath, description },
              })
            }
          />
        </Editor>
        </TabsContent>
        <TabsContent value="showcases" forceMount className="space-y-4 data-[state=inactive]:hidden">
        <Editor title="Featured content">
          <Select
            label="Featured Animation"
            value={content.featuredMovingProjectId || ""}
            options={[
              ["", "Automatic"],
              ...settings.movingImageProjects.map((x) => [x.id, x.title]),
            ]}
            onChange={(featuredMovingProjectId) =>
              setContent({ ...content, featuredMovingProjectId })
            }
          />
          <ImageField
            label="Animation cover override"
            value={content.featuredMovingCover || ""}
            onChange={(featuredMovingCover, persist) =>
              setContent({ ...content, featuredMovingCover }, persist)
            }
          />
          <ShowcasePicker
            title="Originals showcase"
            singular="Original"
            featuredId={content.featuredOriginalId || ""}
            supportingIds={
              content.supportingOriginalIds || content.featuredOriginalIds
            }
            items={eligibleOriginals.map((x) => [x.id, x.name])}
            onChange={(featuredOriginalId, supportingOriginalIds) =>
              setContent({
                ...content,
                featuredOriginalId,
                supportingOriginalIds,
              })
            }
          />
          <ShowcasePicker
            title="Limited Prints showcase"
            singular="Print"
            featuredId={content.featuredPrintId || ""}
            supportingIds={
              content.supportingPrintIds || content.featuredPrintIds
            }
            items={eligiblePrints.map((x) => [x.id, x.name])}
            onChange={(featuredPrintId, supportingPrintIds) =>
              setContent({
                ...content,
                featuredPrintId,
                supportingPrintIds,
              })
            }
          />
        </Editor>
        </TabsContent>
        <TabsContent value="studio" forceMount className="space-y-4 data-[state=inactive]:hidden">
        <Editor title="Studio Letter">
          <ImageField
            label="Editorial image"
            value={content.studioLetter.image || ""}
            onChange={(image, persist) =>
              setContent(
                {
                  ...content,
                  studioLetter: { ...content.studioLetter, image },
                },
                persist,
              )
            }
          />
          <Text
            label="Heading"
            value={content.studioLetter.heading}
            onChange={(heading) =>
              setContent({
                ...content,
                studioLetter: { ...content.studioLetter, heading },
              })
            }
          />
          <Text
            label="Body"
            area
            value={content.studioLetter.body}
            onChange={(body) =>
              setContent({
                ...content,
                studioLetter: { ...content.studioLetter, body },
              })
            }
          />
          <Text
            label="Visible excerpt"
            area
            value={content.studioLetter.excerpt}
            onChange={(excerpt) =>
              setContent({
                ...content,
                studioLetter: { ...content.studioLetter, excerpt },
              })
            }
          />
          <Text
            label="CTA"
            value={content.studioLetter.cta}
            onChange={(cta) =>
              setContent({
                ...content,
                studioLetter: { ...content.studioLetter, cta },
              })
            }
          />
        </Editor>
        <Editor title="About preview">
          <ImageField
            label="Portrait"
            value={content.about.portrait}
            onChange={(portrait, persist) =>
              setContent(
                { ...content, about: { ...content.about, portrait } },
                persist,
              )
            }
          />
          <Text
            label="Eyebrow"
            value={content.about.eyebrow}
            onChange={(eyebrow) =>
              setContent({ ...content, about: { ...content.about, eyebrow } })
            }
          />
          <Text
            label="Headline"
            value={content.about.headline}
            onChange={(headline) =>
              setContent({ ...content, about: { ...content.about, headline } })
            }
          />
          <Text
            label="Paragraph"
            area
            value={content.about.paragraph}
            onChange={(paragraph) =>
              setContent({ ...content, about: { ...content.about, paragraph } })
            }
          />
          <Text
            label="CTA text"
            value={content.about.cta}
            onChange={(cta) =>
              setContent({ ...content, about: { ...content.about, cta } })
            }
          />
          <Text
            label="CTA URL"
            value={content.about.ctaUrl}
            onChange={(ctaUrl) =>
              setContent({ ...content, about: { ...content.about, ctaUrl } })
            }
          />
        </Editor>
        </TabsContent>
      </Tabs>
    </AdminLayout>
  );
}
function Editor({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="admin-card">
      <h2 className="font-serif text-3xl">{title}</h2>
      <div className="mt-5 grid gap-4 md:grid-cols-2">{children}</div>
    </section>
  );
}
function Text({
  label,
  value,
  onChange,
  area = false,
}: {
  label: string;
  value: string;
  onChange: (x: string) => void;
  area?: boolean;
}) {
  return (
    <label>
      {label}
      {area ? (
        <Textarea
          className={field}
          rows={4}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          className={field}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  );
}
function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[][];
  onChange: (x: string) => void;
}) {
  return (
    <label>
      {label}
      <select
        className={field}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map(([id, name]) => (
          <option value={id} key={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
function ShowcasePicker({
  title,
  singular,
  featuredId,
  supportingIds,
  items,
  onChange,
}: {
  title: string;
  singular: string;
  featuredId: string;
  supportingIds: string[];
  items: string[][];
  onChange: (featuredId: string, supportingIds: string[]) => void;
}) {
  const featured = featuredId;
  const supporting = supportingIds
    .filter((id) => id !== featured)
    .slice(0, 3);
  return (
    <fieldset className="border border-ink/10 p-4">
      <legend className="font-semibold">{title}</legend>
      <label className="mt-2 block">
        Featured {singular}
        <select
          className={field}
          value={featured}
          onChange={(event) => {
            const next = event.target.value;
            onChange(next, supporting.filter((id) => id !== next));
          }}
        >
          <option value="">Automatic · newest available</option>
          {items.map(([id, name]) => (
            <option value={id} key={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <p className="mt-4 text-sm font-semibold">
        Supporting {singular}s · optional, maximum 3
      </p>
      <p className="mt-1 text-xs text-ink/50">
        Empty spaces automatically use the next newest available works.
      </p>
      {items
        .filter(([id]) => id !== featured)
        .map(([id, name]) => (
          <label className="mt-2 flex gap-2" key={id}>
            <input
              type="checkbox"
              checked={supporting.includes(id)}
              disabled={!supporting.includes(id) && supporting.length >= 3}
              onChange={(event) =>
                onChange(
                  featured,
                  event.target.checked
                    ? [...supporting, id]
                    : supporting.filter((item) => item !== id),
                )
              }
            />
            {name}
          </label>
        ))}
    </fieldset>
  );
}
function ImageField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (x: string, persist?: boolean) => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <p className="font-medium">{label}</p>
      {value && (
        <img src={value} alt="" className="mt-2 h-28 w-full object-contain" />
      )}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <label className="button-primary cursor-pointer">
          {busy ? "Uploading…" : value ? "Replace image" : "Upload image"}
          <input
            className="sr-only"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setBusy(true);
              try {
                const body = new FormData();
                body.append("image", file);
                body.append("productId", "homepage-content");
                const response = await fetch("/api/admin/product-media", {
                  method: "POST",
                  headers: {
                    "x-admin-password":
                      sessionStorage.getItem(ADMIN_PASSWORD_SESSION_KEY) || "",
                  },
                  body,
                });
                const payload = await response.json();
                if (!response.ok || !payload.imageUrl)
                  throw new Error(payload.error || "Upload failed");
                await onChange(payload.imageUrl, true);
              } catch (error) {
                window.alert(
                  error instanceof Error
                    ? error.message
                    : "Image upload failed",
                );
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
        {value && (
          <button
            className="button-link"
            type="button"
            disabled={busy}
            onClick={() => onChange("", true)}
          >
            Remove image
          </button>
        )}
      </div>
      <small className="mt-1 block text-ink/55">JPG, PNG or WebP.</small>
    </div>
  );
}
