import {DocumentationCenterView} from '../../components/DocumentationCenterView';
import type {AppRoute} from '../../lib/router';

interface DocsPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function DocsPage({onNavigate}: DocsPageProps) {
  return (
    <section>
      <DocumentationCenterView onNavigateAuth={(mode) => onNavigate({area: 'auth', mode})} />
    </section>
  );
}
