import type { PropsWithChildren } from 'react';
import { ImageBackground, StyleSheet } from 'react-native';

export function AppBackground({ children }: PropsWithChildren) {
  return (
    <ImageBackground
      source={require('@/assets/user/pink-background.png')}
      resizeMode="cover"
      style={styles.background}>
      {children}
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1, backgroundColor: '#e5538d' },
});
