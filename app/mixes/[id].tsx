import { ErrorBoundary } from '../../src/ui/ErrorBoundary';
import { MixScreen } from '../../src/ui/mixes/MixScreen';

export default function Mix() {
  return (
    <ErrorBoundary label="Mix">
      <MixScreen />
    </ErrorBoundary>
  );
}
