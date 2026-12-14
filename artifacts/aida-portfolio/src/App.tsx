import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { Route, Switch, Router as WouterRouter, useLocation } from "wouter";
import { lazy, Suspense, useEffect } from "react";

import Shell from "@/components/layout/Shell";
import Gallery from "@/pages/Gallery";
import PersonalAbout from "@/pages/PersonalAbout";
import { CurrencyProvider } from "@/lib/currency";
import { LocaleProvider } from "@/lib/locale";
import Links from "@/pages/Links";
import OriginalDetail from "@/pages/OriginalDetail";
import PrintDetail from "@/pages/PrintDetail";
import Checkout, { CheckoutSuccess } from "@/pages/Checkout";
import { ShippingDestinationProvider } from "@/lib/shipping-destination";
import UnifiedShop from "@/pages/UnifiedShop";
import FourthwallProductDetail from "@/pages/FourthwallProductDetail";
import { PaintingsIndex } from "@/pages/Collections";
import { MovingImage, MovingImageDetail, MovingImageLayout } from "@/pages/MovingImage";
import MovingCommission from "@/pages/MovingCommission";
import Faq from "@/pages/Faq";
import { Privacy, Terms } from "@/pages/Legal";
import HomepageEntry from "@/pages/HomepageEntry";

const queryClient = new QueryClient();
const Admin = lazy(() => import("@/pages/Admin"));

function AdminRoute() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#f3efe6] font-semibold text-ink">
          Loading studio administration…
        </main>
      }
    >
      <Admin />
    </Suspense>
  );
}

function RedirectTo({ to }: { to: string }) {
  const search = window.location.search;
  window.location.replace(`${to}${search}`);
  return null;
}

function Router() {
  return (
    <Switch>
      <Route path="/admin/*" component={AdminRoute} />
      <Route path="/admin" component={AdminRoute} />
      <Route path="/links" component={Links} />
      <Route path="/animation/:slug">
        <MovingImageLayout><MovingImageDetail /></MovingImageLayout>
      </Route>
      <Route path="/animation">
        <MovingImageLayout><MovingImage /></MovingImageLayout>
      </Route>
      <Route path="/moving-image/:slug">{(params) => <RedirectTo to={`/animation/${params.slug}`} />}</Route>
      <Route path="/moving-image"><RedirectTo to="/animation" /></Route>
      <Route path="/" component={HomepageEntry} />
      <Route>
        <Shell>
          <Switch>
            <Route path="/eras/:slug"><RedirectTo to="/paintings" /></Route>
            <Route path="/limited-collections/:slug"><RedirectTo to="/shop" /></Route>
            <Route path="/paintings/:slug">
              <RedirectTo to="/paintings" />
            </Route>
            <Route path="/paintings">
              <PaintingsIndex />
            </Route>
            <Route path="/limited-editions/:slug"><RedirectTo to="/shop" /></Route>
            <Route path="/artworks/:slug">
              {() => <OriginalDetail market="international" />}
            </Route>
            <Route
              path="/commissions/moving-image"
              component={MovingCommission}
            />
            <Route path="/faq" component={Faq} />
            <Route path="/privacy" component={Privacy} />
            <Route path="/terms" component={Terms} />
            <Route path="/gallery" component={Gallery} />
            <Route path="/shop/turkiye/originals/:slug">
              {() => <OriginalDetail market="turkiye" />}
            </Route>
            <Route path="/shop/turkiye/originals">
              <RedirectTo to="/paintings" />
            </Route>
            <Route path="/shop/turkiye/prints/:slug">
              {() => <PrintDetail market="turkiye" />}
            </Route>
            <Route path="/shop/turkiye/prints">
              <RedirectTo to="/shop?category=prints" />
            </Route>
            <Route path="/shop/turkiye">
              <RedirectTo to="/shop" />
            </Route>
            <Route path="/shop/international/originals/:slug">
              {() => <OriginalDetail market="international" />}
            </Route>
            <Route path="/shop/international/originals">
              <RedirectTo to="/paintings" />
            </Route>
            <Route path="/shop/international/prints">
              <RedirectTo to="/shop?category=prints" />
            </Route>
            <Route path="/shop/international">
              <RedirectTo to="/shop" />
            </Route>
            <Route path="/shop/originals/:slug">
              {() => <OriginalDetail market="turkiye" />}
            </Route>
            <Route path="/shop/aceos/:slug"><RedirectTo to="/paintings" /></Route>
            <Route path="/shop/prints/:slug">
              {() => <PrintDetail market="turkiye" />}
            </Route>
            <Route
              path="/shop/fourthwall/:slug"
              component={FourthwallProductDetail}
            />
            <Route path="/originals">
              <RedirectTo to="/paintings" />
            </Route>
            <Route path="/shop">
              <UnifiedShop />
            </Route>
            <Route path="/prints">
              <RedirectTo to="/shop?category=prints" />
            </Route>
            <Route path="/basket/turkiye">
              <RedirectTo to="/shop/turkiye" />
            </Route>
            <Route path="/basket/international">
              <RedirectTo to="/shop/international" />
            </Route>
            <Route path="/basket">
              <RedirectTo to="/shop/turkiye" />
            </Route>
            <Route path="/cart">
              <RedirectTo to="/shop/turkiye" />
            </Route>
            <Route path="/about" component={PersonalAbout} />
            <Route path="/newsletter">
              <RedirectTo to="/" />
            </Route>
            <Route path="/studio-letter">
              <RedirectTo to="/" />
            </Route>
            <Route path="/checkout/turkiye">
              {() => <Checkout market="turkiye" />}
            </Route>
            <Route path="/checkout/international-originals">
              {() => <Checkout market="international_original" />}
            </Route>
            <Route path="/checkout/success/:orderNumber">
              {(params) => <CheckoutSuccess orderNumber={params.orderNumber} />}
            </Route>
            <Route path="/international">
              <RedirectTo to="/shop/international" />
            </Route>
            <Route component={NotFound} />
          </Switch>
        </Shell>
      </Route>
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <ShippingDestinationProvider>
          <CurrencyProvider>
            <TooltipProvider>
              <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
                <Router />
              </WouterRouter>
              <Toaster />
            </TooltipProvider>
          </CurrencyProvider>
        </ShippingDestinationProvider>
      </LocaleProvider>
    </QueryClientProvider>
  );
}

export default App;
