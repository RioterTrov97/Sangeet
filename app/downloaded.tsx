import { DownloadedScreen } from '../src/ui/DownloadedScreen';
import { ErrorBoundary } from '../src/ui/ErrorBoundary';

export default function Downloaded() {
  return (
    <ErrorBoundary label="Downloaded">
      <DownloadedScreen />
    </ErrorBoundary>
  );
}
