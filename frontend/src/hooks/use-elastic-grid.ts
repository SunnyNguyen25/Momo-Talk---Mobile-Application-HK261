import { useState } from "react";
import { Animated, PanResponder } from "react-native";

export function useElasticGrid() {
  const [translateY] = useState(() => new Animated.Value(0));
  const [panHandlers] = useState(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          gesture.dy < -8 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderMove: (_, gesture) => {
          translateY.setValue(Math.max(-18, gesture.dy * 0.2));
        },
        onPanResponderRelease: () => {
          Animated.spring(translateY, {
            toValue: 0,
            speed: 18,
            bounciness: 4,
            useNativeDriver: true,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateY, {
            toValue: 0,
            speed: 18,
            bounciness: 4,
            useNativeDriver: true,
          }).start();
        },
      }).panHandlers,
  );

  return { translateY, panHandlers };
}
