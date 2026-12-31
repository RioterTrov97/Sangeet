import { ErrorBoundary } from '../../src/ui/ErrorBoundary';
import { MixesScreen } from '../../src/ui/mixes/MixesScreen';

export default function Mixes() {
  return (
    <ErrorBoundary label="Your Mixes">
      <MixesScreen />
    </ErrorBoundary>
  );
}
