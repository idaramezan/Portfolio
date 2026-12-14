
import { Link, useLocation } from "wouter";
import {
  Boxes,
  CircleDollarSign,
  ExternalLink,
  Gauge,
  Globe2,
  Images,
  Instagram,
  Mails,
  CalendarDays,
  ChartNoAxesCombined,
  MessageCircle,
  PackageOpen,
  PanelsTopLeft,
  Film,
  Settings,
  ShoppingBag,
  Sparkles,
  Ticket,
  Users,
} from "lucide-react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarRail, SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import "./admin-theme.css";

const groups = [
  ["Shop", [
    ["/admin/originals", "Original Artworks", PanelsTopLeft],
    ["/admin/print-catalog", "Print Catalog", Images],
    ["/admin/prints", "Local Print Listings", PackageOpen],
    ["/admin/product-relations", "Product Relations", ChartNoAxesCombined],
    ["/admin/product-drops", "Product Drops", CalendarDays],
    ["/admin/product-drops/interests", "Subscribers & Interests", Users],
    ["/admin/orders", "Orders", ShoppingBag],
    ["/admin/inventory", "Inventory", Boxes],
    ["/admin/discount-codes", "Discount Codes", Ticket],
  ]],
  ["Audience", [
    ["/admin/subscribers", "Newsletter Subscribers", Users],
    ["/admin/subscribers/featured-letter", "Studio Letter", Sparkles],
    ["/admin/subscribers/compose", "Email Campaigns", Mails],
    ["/admin/enquiries", "Creative Enquiries", MessageCircle],
  ]],
  ["Website", [
    ["/admin/site-content/homepage", "Homepage", PanelsTopLeft],
    ["/admin/site-content/homepage-settings", "Homepage Settings", Settings],
    ["/admin/moving-image", "Animation", Film],
    ["/admin/media", "Media Library", Images],
    ["/admin/settings/links", "Social & Link Hub", Instagram],
    ["/admin/settings/site", "Site Settings", Settings],
  ]],
  ["Integrations", [
    ["/admin/settings/fourthwall", "Fourthwall", Globe2],
    ["/admin/settings/whatsapp", "WhatsApp", MessageCircle],
    ["/admin/settings/currency", "Currency", CircleDollarSign],
  ]],
] as const;

const items = groups.flatMap(([, entries]) => [...entries]);

function AdminNavigation({ active }: { active?: string }) {
  const { setOpenMobile } = useSidebar();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="AEDA ART admin">
              <Link href="/admin" onClick={() => setOpenMobile(false)}>
                <Gauge aria-hidden />
                <span className="font-semibold">AEDA ART Admin</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent role="navigation" aria-label="Admin navigation">
        {groups.map(([label, links]) => (
          <SidebarGroup key={label}>
            <SidebarGroupLabel>{label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {links.map(([href, label, Icon]) => (
                  <SidebarMenuItem key={href}>
                    <SidebarMenuButton asChild isActive={active === href} tooltip={label}>
                      <Link href={href} aria-current={active === href ? "page" : undefined} onClick={() => setOpenMobile(false)}>
                        <Icon aria-hidden />
                        <span>{label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="border-t">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="View storefront">
              <a href="/"><ExternalLink aria-hidden /><span>View storefront</span></a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

export default function AdminLayout({
  title,
  children,
  actions,
}: {
  title: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const [location] = useLocation();
  const active = items.find(([href]) => href === location) ??
    items.find(([href]) => location.startsWith(href + "/"));
  const showParent = active && active[0] !== location;
  const sidebarOpen = !document.cookie.split("; ").includes("sidebar_state=false");

  return (
    <SidebarProvider className="admin-theme bg-background text-foreground" defaultOpen={sidebarOpen}>
      <AdminNavigation active={active?.[0]} />
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-20 flex min-h-12 items-center gap-3 border-b bg-background px-3 sm:px-5">
          <SidebarTrigger aria-label="Toggle admin navigation" />
          <Breadcrumb className="min-w-0">
            <BreadcrumbList>
              <BreadcrumbItem><BreadcrumbLink asChild><Link href="/admin">Admin</Link></BreadcrumbLink></BreadcrumbItem>
              <BreadcrumbSeparator />
              {showParent && <>
                <BreadcrumbItem><BreadcrumbLink asChild><Link href={active[0]}>{active[1]}</Link></BreadcrumbLink></BreadcrumbItem>
                <BreadcrumbSeparator />
              </>}
              <BreadcrumbItem className="min-w-0"><BreadcrumbPage className="truncate">{title}</BreadcrumbPage></BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <Button asChild variant="outline" size="sm" className="ml-auto hidden shrink-0 sm:inline-flex">
            <a href="/"><ExternalLink aria-hidden /> View storefront</a>
          </Button>
        </header>
        <div className="mx-auto w-full max-w-[1440px] min-w-0 px-4 py-5 md:px-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>
          <div className="admin-page">{children}</div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
