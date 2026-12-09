import type { PropsWithChildren } from 'react';
import { Image, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';

export function AppBackground({ children }: PropsWithChildren) {
  const { width, height } = useWindowDimensions();
  const webFrameWidth = Platform.OS === 'web' && width / height > 0.65
    ? Math.min(width, height * 0.52)
    : width;

  return (
    <View style={styles.canvas}>
      <View style={[styles.background, Platform.OS === 'web' && { width: webFrameWidth }]}>
        <Image
          pointerEvents="none"
          source={require('@/assets/user/pink-background.png')}
          style={styles.image}
          resizeMode="cover"
        />
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: { flex: 1, alignItems: 'center', backgroundColor: '#e5538d', overflow: 'hidden' },
  background: { flex: 1, width: '100%', backgroundColor: '#e5538d', overflow: 'hidden' },
  image: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
});
