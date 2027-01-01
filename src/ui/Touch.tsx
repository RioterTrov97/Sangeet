import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** A card that gives way under the finger: it shrinks and dims from the touch on, before anything has opened. Long lists of rows use a plain `Pressable` that dims. */
export function Touch({ style, onPressIn, onPressOut, ...props }: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  const down = useSharedValue(0);
  const give = useAnimatedStyle(() => ({ opacity: 1 - 0.3 * down.get(), transform: [{ scale: 1 - 0.04 * down.get() }] }));
  return (
    <AnimatedPressable
      accessibilityRole="button"
      delayLongPress={350}
      {...props}
      style={[style, give]}
      onPressIn={(e) => {
        down.set(withTiming(1, { duration: 80 }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        down.set(withTiming(0, { duration: 180 }));
        onPressOut?.(e);
      }}
    />
  );
}
