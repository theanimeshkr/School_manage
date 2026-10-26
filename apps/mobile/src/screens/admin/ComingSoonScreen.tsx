import { StyleSheet, Text, View } from "react-native";

export function ComingSoonScreen({ title, note }: { title: string; note?: string }) {
  return (
    <View style={styles.center}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>
        {note ?? "This section will be available in the next phase. Nothing is missing from the server — we are wiring the screens next."}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: "transparent",
    padding: 24,
    justifyContent: "center",
  },
  title: { fontSize: 22, fontWeight: "700", color: "#0F172A", marginBottom: 8 },
  body: { fontSize: 16, color: "#64748B", lineHeight: 22 },
});
