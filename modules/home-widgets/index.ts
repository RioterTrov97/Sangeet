import { requireOptionalNativeModule } from 'expo';

type HomeWidgetsNative = {
  /** Saves a WidgetSnapshot (JSON) and its covers in the App Group, then redraws the widgets. */
  update(json: string): Promise<void>;
};

/** Null in a build without the widgets (SANGEET_WIDGETS=0, free team). */
export default requireOptionalNativeModule<HomeWidgetsNative>('HomeWidgets');
