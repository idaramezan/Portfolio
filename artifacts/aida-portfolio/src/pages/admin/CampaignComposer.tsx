import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Bold,
  ImagePlus,
  Italic,
  Link as LinkIcon,
  MailCheck,
  Minus,
  Plus,
  Save,
  Search,
  Send,
  Trash2,
  Copy,
  Columns3,
  ShoppingBag,
} from "lucide-react";
import AdminLayout from "@/components/admin/AdminLayout";
import { ADMIN_PASSWORD_SESSION_KEY } from "@/pages/Admin";
import { useShopSettings } from "@/hooks/use-shop-settings";

type TextBlock = {
  id: string;
  type: "text";
  text: string;
  size: "small" | "normal" | "large" | "heading";
  align: "left" | "center";
  bold: boolean;
  italic: boolean;
  linkUrl: string;
  linkText: string;
};
type ImageBlock = {
  id: string;
  type: "image";
  url: string;
  alt: string;
  linkUrl: string;
  caption: string;
  decorative: boolean;
  width: number;
  align: "left" | "center" | "right";
  style: "studio-photograph" | "clean" | "borderless";
  mediaId?: string | null;
  mobileWidthPercent?: number;
  rotation?: number;
  verticalOffset?: number;
  frameDepth?: "subtle" | "standard";
  shadow?: boolean;
  captionAlignment?: "left" | "center" | "right";
  linkType?: "url" | "none";
};
type Photo = Omit<ImageBlock, "id" | "type" | "width" | "align">;
type PhotoRowBlock = {
  id: string;
  type: "photo-row";
  columns: 2 | 3;
  ratios: number[];
  gap: 8 | 16 | 24;
  photos: Photo[];
};
type ProductItem = {
  productId: string;
  market: "turkiye" | "international" | "mixed";
  layout: "featured" | "vertical" | "horizontal";
  showPrice: boolean;
  showDescription: boolean;
  showProductType: boolean;
  showAvailability: boolean;
  customEyebrow: string;
  customDescription: string;
  ctaText: string;
  utmCampaign: string;
  utmContent: string;
};
type ProductCardBlock = ProductItem & { id: string; type: "product-card" };
type ProductRowBlock = {
  id: string;
  type: "product-row";
  columns: 2 | 3;
  ratios: number[];
  gap: 8 | 16 | 24;
  products: ProductItem[];
};
type ButtonBlock = { id: string; type: "button"; text: string; url: string };
type DividerBlock = { id: string; type: "divider" };
type Block =
  | TextBlock
  | ImageBlock
  | PhotoRowBlock
  | ProductCardBlock
  | ProductRowBlock
  | ButtonBlock
  | DividerBlock;
type StoredBlock = Block;

const id = () => crypto.randomUUID();
const newText = (text = "", size: TextBlock["size"] = "normal"): TextBlock => ({
  id: id(),
  type: "text",
  text,
  size,
  align: "left",
  bold: false,
  italic: false,
  linkUrl: "",
  linkText: "",
});
const emptyPhoto = (): Photo => ({
  url: "",
  alt: "Photograph from Aida’s studio",
  linkUrl: "",
  caption: "",
  decorative: false,
  style: "studio-photograph",
});
const productItem = (): ProductItem => ({
  productId: "",
  market: "mixed",
  layout: "featured",
  showPrice: false,
  showDescription: true,
  showProductType: true,
  showAvailability: true,
  customEyebrow: "",
  customDescription: "",
  ctaText: "View product",
  utmCampaign: "",
  utmContent: "",
});

const defaultBlocks: Block[] = [
  newText("Hello, art lover!", "large"),
  newText("I'm so happy you're here. ❤️ Welcome to the Art Club!"),
  newText(
    "This little community means a lot to me, and I'm excited to share more of my creative world with you. You'll get early access to new paintings, behind-the-scenes moments from my studio, exclusive offers, and the occasional surprise; things I don't share anywhere else.",
  ),
  newText(
    "More than anything, thank you for supporting independent artists. Every print, painting, message, and subscription helps me keep creating, and I'm truly grateful that you've chosen to be part of this journey.",
  ),
  newText("I can't wait to share what's coming next."),
];

type Campaign = {
  id: string;
  subject: string;
  status: string;
  recipient_count: number;
  sent_count: number;
  created_at: string;
};

type Template = {
  id: string;
  name: string;
  subject: string;
  preheader: string | null;
  blocks: StoredBlock[];
  is_starter: boolean;
  document_version?: number;
};

type Subscriber = {
  id: number;
  email: string;
  name: string | null;
  unsubscribedAt: string | null;
};

function hydrateBlocks(blocks: StoredBlock[]): Block[] {
  return blocks.map((block) => {
    if (block.type === "text")
      return {
        ...block,
        id: block.id || id(),
        type: "text",
        text: block.text || "",
        size: block.size || "normal",
        align: block.align || "left",
        bold: Boolean(block.bold),
        italic: Boolean(block.italic),
        linkUrl: block.linkUrl || "",
        linkText: block.linkText || "",
      };
    if (block.type === "image")
      return {
        ...block,
        id: block.id || id(),
        type: "image",
        url: block.url || "",
        alt: block.alt || "Studio artwork",
        linkUrl: block.linkUrl || "",
        caption: block.caption || "",
        decorative: Boolean(block.decorative),
        width: Number(block.width || 100),
        align: block.align || "center",
        style: block.style || "studio-photograph",
      };
    return { ...block, id: block.id || id() } as Block;
  });
}

export default function CampaignComposer() {
  const shopSettings = useShopSettings();
  const products = [
    ...shopSettings.originalProducts,
    ...shopSettings.printProducts,
  ].filter((product) => !["draft", "archived"].includes(product.status));
  const password = sessionStorage.getItem(ADMIN_PASSWORD_SESSION_KEY) || "";
  const [subject, setSubject] = useState("A note from Aida’s studio");
  const [preheader, setPreheader] = useState("A new Newsletter from Aida");
  const [blocks, setBlocks] = useState<Block[]>(defaultBlocks);
  const [testEmail, setTestEmail] = useState("aida@aedaart.com");
  const [confirmation, setConfirmation] = useState("");
  const [status, setStatus] = useState<
    "idle" | "uploading" | "testing" | "sending" | "saving"
  >("idle");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    null,
  );
  const [templateName, setTemplateName] = useState("Art Club welcome");
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [recipientMode, setRecipientMode] = useState<"all" | "selected">("all");
  const [selectedRecipients, setSelectedRecipients] = useState<number[]>([]);
  const [subscriberSearch, setSubscriberSearch] = useState("");
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">(
    "desktop",
  );
  const [sentPreview, setSentPreview] = useState("");
  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const templatesInitialized = useRef(false);

  const loadCampaigns = () =>
    fetch("/api/newsletter/campaigns", {
      headers: { "x-admin-password": password },
      cache: "no-store",
    })
      .then((response) => (response.ok ? response.json() : { campaigns: [] }))
      .then((result) => setCampaigns(result.campaigns || []))
      .catch(() => setCampaigns([]));

  const applyTemplate = (template: Template) => {
    setSelectedTemplateId(template.id);
    setTemplateName(template.name);
    setSubject(template.subject);
    setPreheader(template.preheader || "");
    setBlocks(hydrateBlocks(template.blocks));
    setMessage(`Loaded “${template.name}”.`);
    setError("");
  };

  const loadTemplates = () =>
    fetch("/api/newsletter/templates", {
      headers: { "x-admin-password": password },
      cache: "no-store",
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok)
          throw new Error(result.error || "Templates could not be loaded");
        setTemplates(result.templates || []);
        if (!templatesInitialized.current) {
          templatesInitialized.current = true;
          const initial = (result.templates || []).find(
            (template: Template) => template.id === "starter-welcome",
          );
          if (initial) applyTemplate(initial);
        }
      })
      .catch((reason) =>
        setError(
          reason instanceof Error
            ? reason.message
            : "Templates could not be loaded",
        ),
      );

  const loadSubscribers = () =>
    fetch("/api/newsletter/subscribers", {
      headers: { "x-admin-password": password },
      cache: "no-store",
    })
      .then((response) => (response.ok ? response.json() : { subscribers: [] }))
      .then((result) =>
        setSubscribers(
          (result.subscribers || []).filter(
            (subscriber: Subscriber) => !subscriber.unsubscribedAt,
          ),
        ),
      )
      .catch(() => setSubscribers([]));

  useEffect(() => {
    void loadCampaigns();
    void loadTemplates();
    void loadSubscribers();
  }, []);

  const update = (blockId: string, values: Partial<Block>) =>
    setBlocks((current) =>
      current.map((block) =>
        block.id === blockId ? ({ ...block, ...values } as Block) : block,
      ),
    );
  const remove = (blockId: string) =>
    setBlocks((current) => current.filter((block) => block.id !== blockId));
  const move = (index: number, direction: -1 | 1) =>
    setBlocks((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  const payload = () => ({
    version: 2,
    subject,
    preheader,
    blocks,
  });

  const request = async (
    path: string,
    body: object,
    method: "POST" | "PUT" | "DELETE" = "POST",
  ) => {
    setMessage("");
    setError("");
    const response = await fetch(path, {
      method,
      headers: {
        "Content-Type": "application/json",
        "x-admin-password": password,
      },
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(result.error || "The email could not be sent");
    return result;
  };

  const templatePayload = () => ({
    name: templateName,
    ...payload(),
  });

  const newTemplate = () => {
    setSelectedTemplateId(null);
    setTemplateName("Untitled Newsletter");
    setSubject("A note from Aida’s studio");
    setPreheader("A new Newsletter from Aida");
    setBlocks([newText("Hello, art lover!", "large"), newText("")]);
    setMessage("New template ready. Add your content, then save it.");
    setError("");
  };

  const saveTemplate = async (asCopy = false) => {
    setStatus("saving");
    try {
      const current = templates.find(
        (template) => template.id === selectedTemplateId,
      );
      const create = asCopy || !selectedTemplateId || current?.is_starter;
      const result = await request(
        create
          ? "/api/newsletter/templates"
          : `/api/newsletter/templates/${selectedTemplateId}`,
        {
          ...templatePayload(),
          name:
            asCopy || current?.is_starter
              ? `${templateName} copy`
              : templateName,
        },
        create ? "POST" : "PUT",
      );
      setSelectedTemplateId(result.template.id);
      setTemplateName(result.template.name);
      setTemplates((current) => {
        const saved = result.template as Template;
        return current.some((template) => template.id === saved.id)
          ? current.map((template) =>
              template.id === saved.id ? saved : template,
            )
          : [saved, ...current];
      });
      setMessage(create ? "Template created." : "Template saved.");
      await loadTemplates();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Template could not be saved",
      );
    } finally {
      setStatus("idle");
    }
  };

  const deleteTemplate = async () => {
    const current = templates.find(
      (template) => template.id === selectedTemplateId,
    );
    if (!current || current.is_starter) return;
    if (!window.confirm(`Delete the template “${current.name}”?`)) return;
    setStatus("saving");
    try {
      await request(`/api/newsletter/templates/${current.id}`, {}, "DELETE");
      newTemplate();
      await loadTemplates();
      setMessage("Template deleted.");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Template could not be deleted",
      );
    } finally {
      setStatus("idle");
    }
  };

  const sendTest = async () => {
    setStatus("testing");
    try {
      const result = await request("/api/newsletter/campaigns/test", {
        ...payload(),
        testEmail,
      });
      setMessage(`Test email sent to ${result.sentTo}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Test email failed");
    } finally {
      setStatus("idle");
    }
  };
  const renderSentPreview = async () => {
    try {
      const result = await request(
        "/api/newsletter/campaigns/preview",
        payload(),
      );
      setSentPreview(result.html);
      setMessage("Sent-email preview refreshed from the production renderer.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Preview failed");
    }
  };

  const sendAll = async () => {
    if (confirmation !== "SEND") {
      setError("Type SEND in the confirmation field first.");
      return;
    }
    if (
      !window.confirm(
        recipientMode === "all"
          ? "Send this email to every active Newsletter subscriber?"
          : `Send this email to ${selectedRecipients.length} selected subscribers?`,
      )
    )
      return;
    setStatus("sending");
    try {
      const result = await request("/api/newsletter/campaigns/send", {
        ...payload(),
        confirmation,
        ...(recipientMode === "selected"
          ? { recipientIds: selectedRecipients }
          : {}),
      });
      setMessage(`Campaign sent to ${result.sentCount} subscribers.`);
      setConfirmation("");
      await loadCampaigns();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Campaign send failed",
      );
    } finally {
      setStatus("idle");
    }
  };

  const uploadImage = async (
    file?: File,
    onUploaded?: (url: string) => void,
  ) => {
    if (!file) return;
    setStatus("uploading");
    setMessage("");
    setError("");
    const body = new FormData();
    body.append("image", file);
    body.append("productId", "newsletter-campaign");
    try {
      const response = await fetch("/api/admin/product-media", {
        method: "POST",
        headers: { "x-admin-password": password },
        body,
      });
      const result = await response.json();
      if (!response.ok || !result.imageUrl)
        throw new Error(result.error || "Image upload failed");
      const absoluteUrl = new URL(
        result.imageUrl,
        window.location.origin,
      ).toString();
      if (onUploaded) onUploaded(absoluteUrl);
      else
        setBlocks((current) => [
          ...current,
          {
            id: id(),
            type: "image",
            url: absoluteUrl,
            alt: "Photograph from Aida’s studio",
            linkUrl: "",
            caption: "",
            decorative: false,
            width: 100,
            align: "center",
            style: "studio-photograph",
          },
        ]);
      setMessage("Image uploaded and added to the email.");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Image upload failed",
      );
    } finally {
      setStatus("idle");
    }
  };

  const filteredSubscribers = subscribers.filter((subscriber) => {
    const query = subscriberSearch.trim().toLowerCase();
    return (
      !query ||
      subscriber.email.toLowerCase().includes(query) ||
      subscriber.name?.toLowerCase().includes(query)
    );
  });

  const toggleRecipient = (subscriberId: number) =>
    setSelectedRecipients((current) =>
      current.includes(subscriberId)
        ? current.filter((id) => id !== subscriberId)
        : [...current, subscriberId],
    );

  return (
    <AdminLayout title="Email Campaigns">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(380px,.8fr)]">
        <Tabs defaultValue="compose" className="min-w-0">
          <TabsList className="h-auto flex-wrap justify-start">
            <TabsTrigger value="compose">Compose</TabsTrigger>
            <TabsTrigger value="templates">Templates</TabsTrigger>
            <TabsTrigger value="delivery">Test &amp; send</TabsTrigger>
          </TabsList>
          <TabsContent value="templates" forceMount className="data-[state=inactive]:hidden">
          <section className="border border-ink/10 bg-paper p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl">Template library</h2>
                <p className="mt-1 text-sm text-ink/55">
                  Start with a branded template or create your own reusable
                  email.
                </p>
              </div>
              <button
                type="button"
                className="admin-button"
                onClick={newTemplate}
              >
                <Plus size={16} /> New template
              </button>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {templates.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => applyTemplate(template)}
                  className={`min-h-20 border p-3 text-left ${selectedTemplateId === template.id ? "border-coral bg-coral/5" : "border-ink/10 hover:border-coral/50"}`}
                >
                  <strong className="block">{template.name}</strong>
                  <span className="mt-1 block text-xs text-ink/50">
                    {template.is_starter ? "Starter template" : "Your template"}
                  </span>
                </button>
              ))}
            </div>
          </section>
          </TabsContent>
          <TabsContent value="compose" forceMount className="space-y-4 data-[state=inactive]:hidden">
          <section className="border border-ink/10 bg-paper p-5 md:p-6">
            <p className="text-sm text-ink/60">
              Write a branded Newsletter, send yourself a test, then send one
              private email to every active subscriber.
            </p>
            <label className="mt-5 block text-sm font-semibold">
              Template name
              <input
                className="admin-input mt-2"
                value={templateName}
                maxLength={120}
                onChange={(event) => setTemplateName(event.target.value)}
              />
            </label>
            <label className="mt-5 block text-sm font-semibold">
              Subject
              <input
                className="admin-input mt-2"
                value={subject}
                maxLength={200}
                onChange={(event) => setSubject(event.target.value)}
              />
            </label>
            <label className="mt-4 block text-sm font-semibold">
              Inbox preview text
              <input
                className="admin-input mt-2"
                value={preheader}
                maxLength={300}
                onChange={(event) => setPreheader(event.target.value)}
              />
            </label>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className="admin-button"
                disabled={status !== "idle"}
                onClick={() => void saveTemplate(false)}
              >
                <Save size={16} />
                {templates.find(
                  (template) => template.id === selectedTemplateId,
                )?.is_starter
                  ? "Save customized copy"
                  : "Save template"}
              </button>
              {selectedTemplateId && (
                <button
                  type="button"
                  className="admin-button"
                  disabled={status !== "idle"}
                  onClick={() => void saveTemplate(true)}
                >
                  Duplicate
                </button>
              )}
              {selectedTemplateId &&
                !templates.find(
                  (template) => template.id === selectedTemplateId,
                )?.is_starter && (
                  <button
                    type="button"
                    className="admin-button !text-coral"
                    disabled={status !== "idle"}
                    onClick={() => void deleteTemplate()}
                  >
                    <Trash2 size={16} /> Delete
                  </button>
                )}
            </div>
          </section>

          <section className="border border-ink/10 bg-paper">
            <div className="flex flex-wrap items-center gap-2 border-b border-ink/10 p-4">
              <Button
                type="button"
                className="button-primary"
                disabled={status !== "idle"}
                onClick={() => void saveTemplate(false)}
              >
                <Save size={16} />
                {selectedTemplateId &&
                !templates.find(
                  (template) => template.id === selectedTemplateId,
                )?.is_starter
                  ? "Update template"
                  : "Save template"}
              </Button>
              <button
                type="button"
                className="admin-button"
                onClick={() => setBlocks((x) => [...x, newText()])}
              >
                <Plus size={16} /> Text
              </button>
              <button
                type="button"
                className="admin-button"
                onClick={() =>
                  setBlocks((x) => [
                    ...x,
                    {
                      id: id(),
                      type: "button",
                      text: "View the collection",
                      url: "https://www.aedaart.com",
                    },
                  ])
                }
              >
                <LinkIcon size={16} /> Button
              </button>
              <button
                type="button"
                className="admin-button"
                onClick={() =>
                  setBlocks((x) => [...x, { id: id(), type: "divider" }])
                }
              >
                <Minus size={16} /> Divider
              </button>
              <label className="admin-button cursor-pointer">
                <ImagePlus size={16} />{" "}
                {status === "uploading" ? "Uploading…" : "Image"}
                <input
                  className="sr-only"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={status !== "idle"}
                  onChange={(event) =>
                    void uploadImage(event.target.files?.[0])
                  }
                />
              </label>
              <button
                type="button"
                className="admin-button"
                onClick={() =>
                  setBlocks((current) => [
                    ...current,
                    {
                      id: id(),
                      type: "photo-row",
                      columns: 2,
                      ratios: [60, 40],
                      gap: 16,
                      photos: [emptyPhoto(), emptyPhoto()],
                    },
                  ])
                }
              >
                <Columns3 size={16} /> Photo row
              </button>
              <button
                type="button"
                className="admin-button"
                onClick={() =>
                  setBlocks((current) => [
                    ...current,
                    { id: id(), type: "product-card", ...productItem() },
                  ])
                }
              >
                <ShoppingBag size={16} /> Product card
              </button>
              <button
                type="button"
                className="admin-button"
                onClick={() =>
                  setBlocks((current) => [
                    ...current,
                    {
                      id: id(),
                      type: "product-row",
                      columns: 2,
                      ratios: [50, 50],
                      gap: 16,
                      products: [productItem(), productItem()].map((item) => ({
                        ...item,
                        layout: "vertical",
                      })),
                    },
                  ])
                }
              >
                <Columns3 size={16} /> Product row
              </button>
            </div>
            <div className="space-y-3 p-4">
              {blocks.map((block, index) => (
                <div
                  key={block.id}
                  draggable
                  onDragStart={() => setDraggedBlockId(block.id)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => {
                    if (!draggedBlockId || draggedBlockId === block.id) return;
                    setBlocks((current) => {
                      const from = current.findIndex(
                        (item) => item.id === draggedBlockId,
                      );
                      const to = current.findIndex(
                        (item) => item.id === block.id,
                      );
                      if (from < 0 || to < 0) return current;
                      const next = [...current];
                      const [moved] = next.splice(from, 1);
                      next.splice(to, 0, moved);
                      return next;
                    });
                    setDraggedBlockId(null);
                  }}
                  className="border border-ink/10 bg-[#faf7ef] p-4"
                >
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <strong className="text-xs uppercase tracking-[.14em] text-ink/50">
                      {block.type} block
                    </strong>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        className="min-h-10 min-w-10 border border-ink/10"
                        onClick={() =>
                          setBlocks((current) => {
                            const copy = structuredClone(block);
                            copy.id = id();
                            const next = [...current];
                            next.splice(index + 1, 0, copy);
                            return next;
                          })
                        }
                        aria-label="Duplicate block"
                      >
                        <Copy className="mx-auto" size={15} />
                      </button>
                      <button
                        type="button"
                        className="min-h-10 min-w-10 border border-ink/10"
                        onClick={() => move(index, -1)}
                        aria-label="Move block up"
                      >
                        <ArrowUp className="mx-auto" size={15} />
                      </button>
                      <button
                        type="button"
                        className="min-h-10 min-w-10 border border-ink/10"
                        onClick={() => move(index, 1)}
                        aria-label="Move block down"
                      >
                        <ArrowDown className="mx-auto" size={15} />
                      </button>
                      <button
                        type="button"
                        className="min-h-10 min-w-10 border border-ink/10 text-coral"
                        onClick={() => remove(block.id)}
                        aria-label="Remove block"
                      >
                        <Trash2 className="mx-auto" size={15} />
                      </button>
                    </div>
                  </div>
                  {block.type === "text" && (
                    <>
                      <Textarea
                        className="admin-input min-h-28 py-3"
                        value={block.text}
                        onChange={(event) =>
                          update(block.id, { text: event.target.value })
                        }
                        placeholder="Write your message…"
                      />
                      <div className="mt-3 flex flex-wrap gap-2">
                        <select
                          className="admin-input !w-auto"
                          value={block.size}
                          onChange={(event) =>
                            update(block.id, {
                              size: event.target.value as TextBlock["size"],
                            })
                          }
                          aria-label="Font size"
                        >
                          <option value="small">Small</option>
                          <option value="normal">Normal</option>
                          <option value="large">Large</option>
                          <option value="heading">Heading</option>
                        </select>
                        <select
                          className="admin-input !w-auto"
                          value={block.align}
                          onChange={(event) =>
                            update(block.id, {
                              align: event.target.value as TextBlock["align"],
                            })
                          }
                          aria-label="Text alignment"
                        >
                          <option value="left">Left</option>
                          <option value="center">Center</option>
                        </select>
                        <button
                          type="button"
                          aria-pressed={block.bold}
                          className={`min-h-11 min-w-11 border ${block.bold ? "border-coral bg-coral text-paper" : "border-ink/15"}`}
                          onClick={() =>
                            update(block.id, { bold: !block.bold })
                          }
                        >
                          <Bold className="mx-auto" size={16} />
                        </button>
                        <button
                          type="button"
                          aria-pressed={block.italic}
                          className={`min-h-11 min-w-11 border ${block.italic ? "border-coral bg-coral text-paper" : "border-ink/15"}`}
                          onClick={() =>
                            update(block.id, { italic: !block.italic })
                          }
                        >
                          <Italic className="mx-auto" size={16} />
                        </button>
                      </div>
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        <input
                          className="admin-input"
                          value={block.linkText}
                          onChange={(event) =>
                            update(block.id, { linkText: event.target.value })
                          }
                          placeholder="Optional link text"
                        />
                        <input
                          className="admin-input"
                          type="url"
                          value={block.linkUrl}
                          onChange={(event) =>
                            update(block.id, { linkUrl: event.target.value })
                          }
                          placeholder="https://…"
                        />
                      </div>
                    </>
                  )}
                  {block.type === "image" && (
                    <div className="grid gap-3 sm:grid-cols-[150px_1fr]">
                      <img
                        src={block.url}
                        alt={block.alt}
                        className="aspect-square w-full object-cover"
                      />
                      <div className="space-y-2">
                        <input
                          className="admin-input"
                          value={block.alt}
                          onChange={(event) =>
                            update(block.id, { alt: event.target.value })
                          }
                          placeholder="Image description"
                        />
                        <input
                          className="admin-input"
                          type="url"
                          value={block.linkUrl}
                          onChange={(event) =>
                            update(block.id, { linkUrl: event.target.value })
                          }
                          placeholder="Optional image link"
                        />
                        <input
                          className="admin-input"
                          value={block.caption}
                          onChange={(event) =>
                            update(block.id, { caption: event.target.value })
                          }
                          placeholder="Optional caption"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            className="admin-input"
                            value={block.style}
                            onChange={(event) =>
                              update(block.id, {
                                style: event.target
                                  .value as ImageBlock["style"],
                              })
                            }
                          >
                            <option value="studio-photograph">
                              Studio photograph
                            </option>
                            <option value="clean">Clean</option>
                            <option value="borderless">Borderless</option>
                          </select>
                          <select
                            className="admin-input"
                            value={block.align}
                            onChange={(event) =>
                              update(block.id, {
                                align: event.target
                                  .value as ImageBlock["align"],
                              })
                            }
                          >
                            <option value="left">Left</option>
                            <option value="center">Center</option>
                            <option value="right">Right</option>
                          </select>
                        </div>
                        <label className="block text-xs font-semibold">
                          Displayed width:{" "}
                          {Math.round((620 * block.width) / 100)}px of 620px
                          <input
                            type="range"
                            min="20"
                            max="100"
                            step="5"
                            value={block.width}
                            onChange={(event) =>
                              update(block.id, {
                                width: Number(event.target.value),
                              })
                            }
                            className="mt-2 w-full"
                          />
                        </label>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={block.decorative}
                            onChange={(event) =>
                              update(block.id, {
                                decorative: event.target.checked,
                                alt: event.target.checked ? "" : block.alt,
                              })
                            }
                          />{" "}
                          Decorative image
                        </label>
                      </div>
                    </div>
                  )}
                  {block.type === "photo-row" && (
                    <div className="space-y-4">
                      <div className="grid gap-2 sm:grid-cols-3">
                        <select
                          className="admin-input"
                          value={block.columns}
                          onChange={(event) => {
                            const columns = Number(event.target.value) as 2 | 3;
                            update(block.id, {
                              columns,
                              ratios: columns === 2 ? [50, 50] : [34, 33, 33],
                              photos: Array.from(
                                { length: columns },
                                (_, index) =>
                                  block.photos[index] || emptyPhoto(),
                              ),
                            } as any);
                          }}
                        >
                          <option value="2">Two photographs</option>
                          <option value="3">Three photographs</option>
                        </select>
                        <select
                          className="admin-input"
                          value={block.gap}
                          onChange={(event) =>
                            update(block.id, {
                              gap: Number(event.target.value) as 8 | 16 | 24,
                            } as any)
                          }
                        >
                          <option value="8">Tight gap</option>
                          <option value="16">Standard gap</option>
                          <option value="24">Spacious gap</option>
                        </select>
                        <span className="self-center text-xs text-ink/55">
                          {block.ratios.join(" / ")}%
                        </span>
                      </div>
                      <div
                        className={`grid gap-3 ${block.columns === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}
                      >
                        {block.photos.map((photo, photoIndex) => (
                          <div
                            key={photoIndex}
                            className="border border-ink/10 p-3"
                          >
                            {photo.url ? (
                              <img
                                src={photo.url}
                                alt=""
                                className={`mb-2 aspect-square w-full object-contain ${photo.style === "studio-photograph" ? "border border-[rgba(91,77,58,.22)] bg-[#fffdf7] px-[10px] pb-6 pt-[10px] shadow-[0_10px_22px_rgba(54,43,29,.10),0_2px_5px_rgba(54,43,29,.06)]" : photo.style === "clean" ? "border border-[#cbbb9f]" : ""}`}
                              />
                            ) : null}
                            <label className="admin-button mb-2 cursor-pointer justify-center">
                              <ImagePlus size={15} />{" "}
                              {photo.url ? "Replace" : "Upload"}
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                className="sr-only"
                                onChange={(event) =>
                                  void uploadImage(
                                    event.target.files?.[0],
                                    (url) =>
                                      update(block.id, {
                                        photos: block.photos.map(
                                          (item, index) =>
                                            index === photoIndex
                                              ? { ...item, url }
                                              : item,
                                        ),
                                      } as any),
                                  )
                                }
                              />
                            </label>
                            <input
                              className="admin-input"
                              value={photo.alt}
                              onChange={(event) =>
                                update(block.id, {
                                  photos: block.photos.map((item, index) =>
                                    index === photoIndex
                                      ? { ...item, alt: event.target.value }
                                      : item,
                                  ),
                                } as any)
                              }
                              placeholder="Alt text"
                            />
                            <input
                              className="admin-input"
                              value={photo.caption}
                              onChange={(event) =>
                                update(block.id, {
                                  photos: block.photos.map((item, index) =>
                                    index === photoIndex
                                      ? { ...item, caption: event.target.value }
                                      : item,
                                  ),
                                } as any)
                              }
                              placeholder="Caption"
                            />
                            <select
                              className="admin-input"
                              value={photo.style}
                              onChange={(event) =>
                                update(block.id, {
                                  photos: block.photos.map((item, index) =>
                                    index === photoIndex
                                      ? {
                                          ...item,
                                          style: event.target
                                            .value as Photo["style"],
                                        }
                                      : item,
                                  ),
                                } as any)
                              }
                              aria-label={`Photograph ${photoIndex + 1} presentation`}
                            >
                              <option value="studio-photograph">
                                Studio photograph
                              </option>
                              <option value="clean">Clean photograph</option>
                              <option value="borderless">Borderless</option>
                            </select>
                          </div>
                        ))}
                      </div>
                      <div
                        className="grid gap-2"
                        style={{
                          gridTemplateColumns: `repeat(${block.columns},1fr)`,
                        }}
                      >
                        {block.ratios.map((ratio, ratioIndex) => (
                          <label key={ratioIndex} className="text-xs">
                            Column {ratioIndex + 1}%
                            <input
                              className="admin-input"
                              type="number"
                              min="20"
                              max="80"
                              value={ratio}
                              onChange={(event) => {
                                const ratios = [...block.ratios];
                                ratios[ratioIndex] = Number(event.target.value);
                                update(block.id, { ratios } as any);
                              }}
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                  {block.type === "product-card" && (
                    <ProductEditor
                      block={block}
                      products={products}
                      update={(values) => update(block.id, values as any)}
                    />
                  )}
                  {block.type === "product-row" && (
                    <div className="space-y-3">
                      <div className="flex gap-2">
                        <select
                          className="admin-input !w-auto"
                          value={block.columns}
                          onChange={(event) => {
                            const columns = Number(event.target.value) as 2 | 3;
                            update(block.id, {
                              columns,
                              ratios: columns === 2 ? [50, 50] : [34, 33, 33],
                              products: Array.from(
                                { length: columns },
                                (_, index) =>
                                  block.products[index] || {
                                    ...productItem(),
                                    layout: "vertical",
                                  },
                              ),
                            } as any);
                          }}
                        >
                          <option value="2">Two products</option>
                          <option value="3">Three products</option>
                        </select>
                        <select
                          className="admin-input !w-auto"
                          value={block.gap}
                          onChange={(event) =>
                            update(block.id, {
                              gap: Number(event.target.value),
                            } as any)
                          }
                        >
                          <option value="8">Tight</option>
                          <option value="16">Standard</option>
                          <option value="24">Spacious</option>
                        </select>
                      </div>
                      {block.products.map((item, productIndex) => (
                        <div
                          key={productIndex}
                          className="border border-ink/10 p-3"
                        >
                          <ProductEditor
                            block={{
                              ...item,
                              id: `${block.id}-${productIndex}`,
                              type: "product-card",
                            }}
                            products={products}
                            compact
                            update={(values) =>
                              update(block.id, {
                                products: block.products.map(
                                  (product, index) =>
                                    index === productIndex
                                      ? { ...product, ...values }
                                      : product,
                                ),
                              } as any)
                            }
                          />
                        </div>
                      ))}
                    </div>
                  )}
                  {block.type === "button" && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        className="admin-input"
                        value={block.text}
                        onChange={(event) =>
                          update(block.id, { text: event.target.value })
                        }
                        placeholder="Button text"
                      />
                      <input
                        className="admin-input"
                        type="url"
                        value={block.url}
                        onChange={(event) =>
                          update(block.id, { url: event.target.value })
                        }
                        placeholder="https://…"
                      />
                    </div>
                  )}
                  {block.type === "divider" && <hr className="border-ink/20" />}
                </div>
              ))}
            </div>
          </section>

          </TabsContent>
          <TabsContent value="delivery" forceMount className="data-[state=inactive]:hidden">
          <section className="border border-ink/10 bg-paper p-5 md:p-6">
            <h2 className="font-serif text-2xl">Test and send</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
              <input
                className="admin-input"
                type="email"
                value={testEmail}
                onChange={(event) => setTestEmail(event.target.value)}
                aria-label="Test recipient"
              />
              <button
                type="button"
                className="admin-button justify-center"
                disabled={status !== "idle"}
                onClick={() => void sendTest()}
              >
                <MailCheck size={17} />{" "}
                {status === "testing" ? "Sending…" : "Send test"}
              </button>
            </div>
            <div className="mt-5 border-t border-ink/10 pt-5">
              <h3 className="font-semibold">Recipients</h3>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <label
                  className={`flex min-h-12 cursor-pointer items-center gap-3 border p-3 ${recipientMode === "all" ? "border-coral bg-coral/5" : "border-ink/10"}`}
                >
                  <input
                    type="radio"
                    name="recipients"
                    checked={recipientMode === "all"}
                    onChange={() => setRecipientMode("all")}
                  />
                  <span>
                    <strong className="block">All active subscribers</strong>
                    <span className="text-xs text-ink/50">
                      {subscribers.length} recipients
                    </span>
                  </span>
                </label>
                <label
                  className={`flex min-h-12 cursor-pointer items-center gap-3 border p-3 ${recipientMode === "selected" ? "border-coral bg-coral/5" : "border-ink/10"}`}
                >
                  <input
                    type="radio"
                    name="recipients"
                    checked={recipientMode === "selected"}
                    onChange={() => setRecipientMode("selected")}
                  />
                  <span>
                    <strong className="block">Selected subscribers</strong>
                    <span className="text-xs text-ink/50">
                      {selectedRecipients.length} selected
                    </span>
                  </span>
                </label>
              </div>
              {recipientMode === "selected" && (
                <div className="mt-3 border border-ink/10">
                  <div className="flex flex-col gap-2 border-b border-ink/10 p-3 sm:flex-row">
                    <label className="relative flex-1">
                      <Search
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/40"
                        size={16}
                      />
                      <input
                        className="admin-input !mt-0 pl-9"
                        type="search"
                        value={subscriberSearch}
                        onChange={(event) =>
                          setSubscriberSearch(event.target.value)
                        }
                        placeholder="Search subscribers"
                      />
                    </label>
                    <button
                      type="button"
                      className="admin-button"
                      onClick={() =>
                        setSelectedRecipients((current) =>
                          Array.from(
                            new Set([
                              ...current,
                              ...filteredSubscribers.map(
                                (subscriber) => subscriber.id,
                              ),
                            ]),
                          ),
                        )
                      }
                    >
                      Select shown
                    </button>
                    <button
                      type="button"
                      className="admin-button"
                      onClick={() => setSelectedRecipients([])}
                    >
                      Clear
                    </button>
                  </div>
                  <div className="max-h-56 divide-y divide-ink/10 overflow-y-auto">
                    {filteredSubscribers.map((subscriber) => (
                      <label
                        key={subscriber.id}
                        className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-ink/5"
                      >
                        <input
                          type="checkbox"
                          checked={selectedRecipients.includes(subscriber.id)}
                          onChange={() => toggleRecipient(subscriber.id)}
                        />
                        <span className="min-w-0">
                          <strong className="block truncate">
                            {subscriber.name || subscriber.email}
                          </strong>
                          {subscriber.name && (
                            <span className="block truncate text-xs text-ink/50">
                              {subscriber.email}
                            </span>
                          )}
                        </span>
                      </label>
                    ))}
                    {!filteredSubscribers.length && (
                      <p className="p-4 text-sm text-ink/50">
                        No active subscribers match this search.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className="mt-5 border-t border-ink/10 pt-5">
              <label className="block text-sm font-semibold">
                Type SEND to confirm
                <input
                  className="admin-input mt-2"
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                />
              </label>
              <Button
                type="button"
                className="button-primary mt-3 w-full justify-center"
                disabled={
                  status !== "idle" ||
                  confirmation !== "SEND" ||
                  (recipientMode === "selected" && !selectedRecipients.length)
                }
                onClick={() => void sendAll()}
              >
                <Send size={17} />{" "}
                {status === "sending"
                  ? "Sending campaign…"
                  : recipientMode === "all"
                    ? "Send to all active subscribers"
                    : `Send to ${selectedRecipients.length} selected subscribers`}
              </Button>
            </div>
            <div aria-live="polite">
              {message && (
                <p className="mt-4 border-l-2 border-green-600 pl-3 text-sm font-semibold text-green-800">
                  {message}
                </p>
              )}
              {error && (
                <p
                  role="alert"
                  className="mt-4 border-l-2 border-coral pl-3 text-sm font-semibold text-coral"
                >
                  {error}
                </p>
              )}
            </div>
          </section>
          </TabsContent>
        </Tabs>

        <aside className="min-w-0 space-y-6 xl:sticky xl:top-24 xl:self-start">
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-2xl">Email preview</h2>
              <div className="flex gap-1">
                <button
                  className={`admin-button ${previewMode === "desktop" ? "!border-coral" : ""}`}
                  onClick={() => setPreviewMode("desktop")}
                >
                  Desktop
                </button>
                <button
                  className={`admin-button ${previewMode === "mobile" ? "!border-coral" : ""}`}
                  onClick={() => setPreviewMode("mobile")}
                >
                  Mobile
                </button>
                <button
                  className="admin-button"
                  onClick={() => void renderSentPreview()}
                >
                  Clean sent preview
                </button>
              </div>
            </div>
            {sentPreview && (
              <div className="mb-4 overflow-auto bg-[#e9e0cf] p-3">
                <iframe
                  title="Rendered sent email preview"
                  srcDoc={sentPreview}
                  className="mx-auto h-[680px] border-0 bg-white transition-[width]"
                  style={{
                    width: previewMode === "mobile" ? 390 : "100%",
                    maxWidth: "100%",
                  }}
                />
              </div>
            )}
            <div className="bg-[#e9e0cf] p-4">
              <div
                className="mx-auto border border-[#cbbb9f] bg-[#fffaf1] p-6 font-hand text-[#342d25] shadow-lg transition-[width]"
                style={{
                  width: previewMode === "mobile" ? 390 : "100%",
                  maxWidth: "100%",
                }}
              >
                <p className="mb-6 text-xs font-bold uppercase tracking-[.16em] text-[#a44938]">
                  Aeda Art · Artist
                </p>
                {blocks.map((block) => {
                  if (block.type === "divider")
                    return (
                      <hr key={block.id} className="my-6 border-[#cbbb9f]" />
                    );
                  if (block.type === "image")
                    return (
                      <img
                        key={block.id}
                        src={block.url}
                        alt={block.alt}
                        className="my-5 w-full border border-[#cbbb9f]"
                      />
                    );
                  if (block.type === "button")
                    return (
                      <p key={block.id} className="my-6 text-center">
                        <span className="inline-block bg-[#a44938] px-5 py-3 font-bold text-[#fffaf1]">
                          {block.text}
                        </span>
                      </p>
                    );
                  if (block.type === "photo-row")
                    return (
                      <div
                        key={block.id}
                        className="my-5 grid"
                        style={{
                          gridTemplateColumns: block.ratios
                            .map((ratio) => `${ratio}fr`)
                            .join(" "),
                          gap: block.gap,
                        }}
                      >
                        {block.photos.map((photo, index) => (
                          <figure
                            key={index}
                            className={
                              photo.style === "studio-photograph"
                                ? `border border-[rgba(91,77,58,.22)] bg-[#fffdf7] px-[10px] pb-6 pt-[10px] shadow-[0_10px_22px_rgba(54,43,29,.10),0_2px_5px_rgba(54,43,29,.06)] ${index % 2 === 0 ? "-rotate-[0.8deg] translate-y-0.5" : "rotate-[0.65deg] -translate-y-0.5"}`
                                : photo.style === "clean"
                                  ? "border border-[#cbbb9f]"
                                  : ""
                            }
                          >
                            {photo.url && (
                              <img
                                src={photo.url}
                                alt={photo.decorative ? "" : photo.alt}
                                className="w-full"
                              />
                            )}
                            {photo.caption && (
                              <figcaption className="mt-2 text-xs text-ink/55">
                                {photo.caption}
                              </figcaption>
                            )}
                          </figure>
                        ))}
                      </div>
                    );
                  if (block.type === "product-card") {
                    const product = products.find(
                      (item) => item.id === block.productId,
                    );
                    return (
                      <PreviewProduct
                        key={block.id}
                        product={product}
                        block={block}
                      />
                    );
                  }
                  if (block.type === "product-row")
                    return (
                      <div
                        key={block.id}
                        className="my-5 grid gap-3"
                        style={{
                          gridTemplateColumns: `repeat(${block.columns},1fr)`,
                        }}
                      >
                        {block.products.map((item, index) => (
                          <PreviewProduct
                            key={index}
                            product={products.find(
                              (product) => product.id === item.productId,
                            )}
                            block={item}
                          />
                        ))}
                      </div>
                    );
                  const sizes = {
                    small: "text-xs",
                    normal: "text-base",
                    large: "text-xl",
                    heading: "text-3xl",
                  };
                  return (
                    <p
                      key={block.id}
                      className={`mb-4 whitespace-pre-line leading-relaxed ${sizes[block.size]} ${block.align === "center" ? "text-center" : "text-left"} ${block.bold ? "font-bold" : ""} ${block.italic ? "italic" : ""}`}
                    >
                      {block.text}
                      {block.linkText && (
                        <>
                          <br />
                          <span className="text-[#a44938] underline">
                            {block.linkText}
                          </span>
                        </>
                      )}
                    </p>
                  );
                })}
                <div className="mt-8 border-t border-dashed border-[#bba98b] pt-6 text-center">
                  <img
                    src="/assets/aida-email-seal.png"
                    alt="Aida's artist seal"
                    className="mx-auto mb-2 w-[100px]"
                  />
                  <p className="text-2xl italic">XOXO, Aida</p>
                  <p className="mt-2 text-xs text-[#a44938]">
                    aida@aedaart.com
                  </p>
                  <p className="mt-3 text-[10px] text-ink/50 underline">
                    Unsubscribe from the Newsletter
                  </p>
                </div>
              </div>
            </div>
          </section>
          {campaigns.length > 0 && (
            <section className="border border-ink/10 bg-paper p-5">
              <h2 className="font-serif text-2xl">Recent campaigns</h2>
              <div className="mt-3 divide-y divide-ink/10">
                {campaigns.map((campaign) => (
                  <div key={campaign.id} className="py-3 text-sm">
                    <div className="flex justify-between gap-3">
                      <strong>{campaign.subject}</strong>
                      <span className="uppercase text-ink/45">
                        {campaign.status}
                      </span>
                    </div>
                    <p className="mt-1 text-ink/55">
                      {campaign.sent_count} of {campaign.recipient_count} sent
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>
    </AdminLayout>
  );
}

function ProductEditor({
  block,
  products,
  update,
  compact = false,
}: {
  block: ProductCardBlock;
  products: any[];
  update: (values: Partial<ProductItem>) => void;
  compact?: boolean;
}) {
  const selected = products.find((product) => product.id === block.productId);
  return (
    <div className="space-y-3">
      <label className="block text-sm font-semibold">
        Linked website product
        <select
          className="admin-input"
          value={block.productId}
          onChange={(event) => update({ productId: event.target.value })}
        >
          <option value="">Select a published product</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name} · {product.status}
            </option>
          ))}
        </select>
      </label>
      {selected && (
        <div className="flex items-center gap-3 border border-ink/10 bg-paper p-2">
          <img
            src={selected.imageUrl}
            alt=""
            className="h-16 w-16 object-contain"
          />
          <div>
            <strong className="block">{selected.name}</strong>
            <span className="text-xs text-ink/50">
              {selected.available ? "Available" : "Sold or unavailable"}
            </span>
          </div>
        </div>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <select
          className="admin-input"
          value={block.market}
          onChange={(event) =>
            update({
              market: event.target.value as ProductItem["market"],
              showPrice: event.target.value !== "mixed",
            })
          }
        >
          <option value="mixed">Mixed / hide price</option>
          <option value="turkiye">Türkiye</option>
          <option value="international">International</option>
        </select>
        {!compact && (
          <select
            className="admin-input"
            value={block.layout}
            onChange={(event) =>
              update({ layout: event.target.value as ProductItem["layout"] })
            }
          >
            <option value="featured">Featured</option>
            <option value="vertical">Editorial vertical</option>
            <option value="horizontal">Compact horizontal</option>
          </select>
        )}
      </div>
      <input
        className="admin-input"
        value={block.ctaText}
        onChange={(event) => update({ ctaText: event.target.value })}
        placeholder="CTA text"
      />
      {!compact && (
        <>
          <input
            className="admin-input"
            value={block.customEyebrow}
            onChange={(event) => update({ customEyebrow: event.target.value })}
            placeholder="Optional editorial eyebrow"
          />
          <Textarea
            className="admin-input min-h-20"
            value={block.customDescription}
            onChange={(event) =>
              update({ customDescription: event.target.value })
            }
            placeholder="Optional email-only description"
          />
        </>
      )}
      <div className="flex flex-wrap gap-4 text-sm">
        <label>
          <input
            type="checkbox"
            checked={block.showPrice}
            onChange={(event) => update({ showPrice: event.target.checked })}
          />{" "}
          Price
        </label>
        <label>
          <input
            type="checkbox"
            checked={block.showDescription}
            onChange={(event) =>
              update({ showDescription: event.target.checked })
            }
          />{" "}
          Description
        </label>
        <label>
          <input
            type="checkbox"
            checked={block.showProductType}
            onChange={(event) =>
              update({ showProductType: event.target.checked })
            }
          />{" "}
          Product type
        </label>
      </div>
    </div>
  );
}

function PreviewProduct({
  product,
  block,
}: {
  product: any;
  block: ProductItem;
}) {
  if (!product)
    return (
      <div className="border border-dashed border-[#cbbb9f] p-4 text-sm text-ink/50">
        Select a product
      </div>
    );
  return (
    <div className="my-4 border border-[#cbbb9f] bg-[#fffaf1] p-3">
      <img
        src={product.imageUrl}
        alt={product.name}
        className="w-full object-contain"
      />
      <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-[#a44938]">
        {block.customEyebrow || product.category || product.kind}
      </p>
      <h3 className="mt-1 font-serif text-xl">{product.name}</h3>
      {block.showDescription && (
        <p className="mt-2 text-xs text-ink/60">
          {block.customDescription || product.description}
        </p>
      )}
      <span className="mt-3 inline-block bg-[#a44938] px-3 py-2 text-xs font-bold text-[#fffaf1]">
        {block.ctaText}
      </span>
    </div>
  );
}
