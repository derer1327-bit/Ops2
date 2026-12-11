import type {AppRoute, PublicPageSlug} from '../../lib/router';
import type {SubscriptionPlan} from '../../types/opsly';
import {CapabilitiesPage} from './CapabilitiesPage';
import {DocsPage} from './DocsPage';
import {HomePage} from './HomePage';
import {PricingPage} from './PricingPage';
import {PublicShell} from './PublicShell';
import {SecurityPage} from './SecurityPage';
import {SolutionsPage} from './SolutionsPage';

export interface PublicPageRouterProps {
  currentPage: PublicPageSlug;
  plans: SubscriptionPlan[];
  demoWorkspaceClaimed: boolean;
  demoOrgName: string;
  onNavigate: (route: AppRoute) => void;
}

export function PublicPageRouter({
  currentPage,
  plans,
  demoWorkspaceClaimed,
  demoOrgName,
  onNavigate,
}: PublicPageRouterProps) {
  return (
    <PublicShell currentPage={currentPage} onNavigate={onNavigate}>
      {currentPage === 'home' && (
        <HomePage
          demoWorkspaceClaimed={demoWorkspaceClaimed}
          demoOrgName={demoOrgName}
          onNavigate={onNavigate}
        />
      )}
      {currentPage === 'capabilities' && <CapabilitiesPage onNavigate={onNavigate} />}
      {currentPage === 'solutions' && <SolutionsPage onNavigate={onNavigate} />}
      {currentPage === 'pricing' && <PricingPage plans={plans} onNavigate={onNavigate} />}
      {currentPage === 'security' && <SecurityPage />}
      {currentPage === 'docs' && <DocsPage onNavigate={onNavigate} />}
    </PublicShell>
  );
}
