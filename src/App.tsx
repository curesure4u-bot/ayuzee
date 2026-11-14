import { BrowserRouter } from "react-router-dom";
import AccountRouteNavigation from "@/features/accounts/AccountRouteNavigation";
import { RouteSEO } from "@/components/common/RouteSEO";
import { AppProviders } from "@/providers/AppProviders";
import { AppRoutes } from "@/routes/AppRoutes";
import { ScrollToTop } from "@/components/common/ScrollToTop";
import { RouteAccessBoundary } from "@/features/access/RouteAccessBoundary";
import { FeaturePreviewBoundary } from "@/components/common/FeaturePreview";

const App = () => (
  <AppProviders>
    <BrowserRouter>
      <ScrollToTop />
      <RouteSEO />
      <FeaturePreviewBoundary>
        <RouteAccessBoundary><AccountRouteNavigation /><AppRoutes /></RouteAccessBoundary>
      </FeaturePreviewBoundary>
    </BrowserRouter>
  </AppProviders>
);

export default App;
