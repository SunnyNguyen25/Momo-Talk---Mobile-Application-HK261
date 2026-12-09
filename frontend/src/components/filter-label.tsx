import { Platform, StyleSheet, Text, View } from "react-native";

const outlineOffsets = [
  [-1, 0], [1, 0], [0, -1], [0, 1],
  [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7],
] as const;

export function FilterLabel({ label, selected }: { label: string; selected: boolean }) {
  const outline = selected ? "#c00f55" : "#fccbdf";
  const fill = selected ? "#fff" : "rgba(193,17,87,0.56)";

  return (
    <View pointerEvents="none" style={styles.container}>
      {Platform.OS !== "web" && outlineOffsets.map(([x, y], index) => (
        <Text
          key={index}
          accessible={false}
          style={[styles.text, styles.outline, { color: outline, transform: [{ translateX: x }, { translateY: y }] }]}
        >
          {label}
        </Text>
      ))}
      <Text style={[styles.text, { color: fill }, Platform.OS === "web" && {
        // @ts-expect-error React Native Web forwards CSS text stroke.
        WebkitTextStrokeColor: outline,
        WebkitTextStrokeWidth: 1,
        paintOrder: "stroke fill",
      }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: "100%", alignItems: "center", marginBottom: 2 },
  text: {
    width: "100%",
    textAlign: "center",
    fontFamily: "Nunito_800ExtraBold",
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 15.134,
    includeFontPadding: false,
  },
  outline: { position: "absolute" },
});
