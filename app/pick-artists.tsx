import { ErrorBoundary } from '../src/ui/ErrorBoundary';
import { PickArtistsScreen } from '../src/ui/home/PickArtistsScreen';

export default function PickArtists() {
  return (
    <ErrorBoundary label="Pick artists">
      <PickArtistsScreen />
    </ErrorBoundary>
  );
}
