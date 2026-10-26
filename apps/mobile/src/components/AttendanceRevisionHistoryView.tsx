import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../api";
import { getAccessToken } from "../session";
import type { AttendanceRevisionItem, AttendanceStatus } from "../types/attendance";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatCalendarDate(value: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return value;
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return value;
  return `${Number(match[3])} ${month} ${match[1]}`;
}

function formatTimestamp(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

function statusLabel(status: AttendanceStatus | null) {
  if (!status) return "—";
  return status.charAt(0) + status.slice(1).toLowerCase();
}

export type RevisionSectionOption = {
  sectionId: string;
  label: string;
};

type Props = {
  lead: string;
  /** Optional link above the filters (e.g. open register). */
  headerAction?: { label: string; onPress: () => void };
  /** When provided, shows section chips. Server still enforces authorization. */
  sectionOptions?: RevisionSectionOption[];
};

export function AttendanceRevisionHistoryView({ lead, headerAction, sectionOptions }: Props) {
  const [items, setItems] = useState<AttendanceRevisionItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [appliedFrom, setAppliedFrom] = useState<string | undefined>();
  const [appliedTo, setAppliedTo] = useState<string | undefined>();
  const [sectionId, setSectionId] = useState<string | null>(null);
  const [appliedSectionId, setAppliedSectionId] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPage = useCallback(
    async (mode: "replace" | "append") => {
      const token = await getAccessToken();
      if (!token) {
        setError("You are not signed in.");
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
        return;
      }
      try {
        setError(null);
        const res = await api.listAttendanceRevisions(token, {
          fromDate: appliedFrom || undefined,
          toDate: appliedTo || undefined,
          sectionId: appliedSectionId,
          cursor: mode === "append" ? cursor ?? undefined : undefined,
          take: 30,
        });
        setItems((prev) => (mode === "append" ? [...prev, ...res.revisions] : res.revisions));
        setCursor(res.nextCursor);
      } catch (e) {
        const message =
          e instanceof Error && /network/i.test(e.message)
            ? "Could not reach the school server. Check your connection."
            : e instanceof Error
              ? e.message
              : "Could not load revision history.";
        setError(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [appliedFrom, appliedTo, appliedSectionId, cursor],
  );

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      setCursor(null);
      void (async () => {
        const token = await getAccessToken();
        if (!token) {
          setError("You are not signed in.");
          setLoading(false);
          return;
        }
        try {
          setError(null);
          const res = await api.listAttendanceRevisions(token, {
            fromDate: appliedFrom || undefined,
            toDate: appliedTo || undefined,
            sectionId: appliedSectionId,
            take: 30,
          });
          setItems(res.revisions);
          setCursor(res.nextCursor);
        } catch (e) {
          const message =
            e instanceof Error && /network/i.test(e.message)
              ? "Could not reach the school server. Check your connection."
              : e instanceof Error
                ? e.message
                : "Could not load revision history.";
          setError(message);
        } finally {
          setLoading(false);
        }
      })();
    }, [appliedFrom, appliedTo, appliedSectionId]),
  );

  function applyFilters() {
    setAppliedFrom(fromDate.trim() || undefined);
    setAppliedTo(toDate.trim() || undefined);
    setAppliedSectionId(sectionId ?? undefined);
  }

  if (loading && items.length === 0 && !error) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading revision history…</Text>
      </View>
    );
  }

  if (error && items.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Couldn’t load history</Text>
        <Text style={styles.muted}>{error}</Text>
        <Pressable
          style={styles.btn}
          onPress={() => {
            setLoading(true);
            void loadPage("replace");
          }}
          accessibilityRole="button"
        >
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <FlatList
      style={styles.wrap}
      contentContainerStyle={styles.content}
      data={items}
      keyExtractor={(item) => item.id}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            setCursor(null);
            void loadPage("replace");
          }}
        />
      }
      onEndReached={() => {
        if (!cursor || loadingMore || loading) return;
        setLoadingMore(true);
        void loadPage("append");
      }}
      onEndReachedThreshold={0.4}
      ListHeaderComponent={
        <View>
          <Text style={styles.lead}>{lead}</Text>
          {headerAction ? (
            <Pressable
              style={styles.link}
              onPress={headerAction.onPress}
              accessibilityRole="button"
            >
              <Text style={styles.linkText}>{headerAction.label}</Text>
            </Pressable>
          ) : null}

          {sectionOptions && sectionOptions.length > 0 ? (
            <>
              <Text style={styles.filterLabel}>Section</Text>
              <View style={styles.chips}>
                <Chip
                  label="All"
                  selected={sectionId === null}
                  onPress={() => setSectionId(null)}
                />
                {sectionOptions.map((opt) => (
                  <Chip
                    key={opt.sectionId}
                    label={opt.label}
                    selected={sectionId === opt.sectionId}
                    onPress={() => setSectionId(opt.sectionId)}
                  />
                ))}
              </View>
            </>
          ) : null}

          <Text style={styles.filterLabel}>From date (YYYY-MM-DD)</Text>
          <TextInput
            style={styles.input}
            value={fromDate}
            onChangeText={setFromDate}
            placeholder="2026-08-01"
            placeholderTextColor="#94A3B8"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Text style={styles.filterLabel}>To date (YYYY-MM-DD)</Text>
          <TextInput
            style={styles.input}
            value={toDate}
            onChangeText={setToDate}
            placeholder="2026-08-31"
            placeholderTextColor="#94A3B8"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Pressable style={styles.secondary} onPress={applyFilters} accessibilityRole="button">
            <Text style={styles.secondaryText}>Apply filters</Text>
          </Pressable>
          {error ? <Text style={styles.banner}>{error}</Text> : null}
        </View>
      }
      ListEmptyComponent={<Text style={styles.empty}>No attendance revisions yet.</Text>}
      ListFooterComponent={
        loadingMore ? (
          <ActivityIndicator style={{ marginVertical: 16 }} />
        ) : cursor ? (
          <Pressable
            style={styles.secondary}
            onPress={() => {
              setLoadingMore(true);
              void loadPage("append");
            }}
          >
            <Text style={styles.secondaryText}>Load more</Text>
          </Pressable>
        ) : null
      }
      renderItem={({ item }) => <RevisionRow item={item} />}
    />
  );
}

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.chip, selected && styles.chipOn]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

function RevisionRow({ item }: { item: AttendanceRevisionItem }) {
  const actorLabel = item.actor.fullName
    ? item.actor.fullName
    : `User ••••${item.actor.mobileLast4}`;
  return (
    <View style={styles.card}>
      <Text style={styles.student}>{item.student.fullName}</Text>
      <Text style={styles.meta}>{item.student.admissionNumber}</Text>
      <Text style={styles.meta}>
        {formatCalendarDate(item.date)} • Class {item.className} • Section {item.sectionName}
      </Text>
      <Text style={styles.change}>
        {statusLabel(item.fromStatus)} → {statusLabel(item.toStatus)}
      </Text>
      <Text style={styles.meta}>Changed by {actorLabel}</Text>
      <Text style={styles.meta}>{formatTimestamp(item.createdAt)}</Text>
      {item.reason ? <Text style={styles.reason}>{item.reason}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 40, flexGrow: 1 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "transparent",
    gap: 8,
  },
  title: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  lead: { color: "#64748B", marginBottom: 8, fontSize: 15 },
  muted: { color: "#64748B", textAlign: "center" },
  empty: { fontSize: 16, color: "#64748B", marginTop: 24, textAlign: "center" },
  banner: {
    color: "#B91C1C",
    backgroundColor: "#FEE2E2",
    padding: 10,
    borderRadius: 10,
    marginTop: 12,
    marginBottom: 8,
  },
  link: { marginBottom: 12 },
  linkText: { color: "#1D4ED8", fontWeight: "600", fontSize: 15 },
  filterLabel: { fontSize: 14, fontWeight: "600", color: "#334155", marginBottom: 6, marginTop: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 4 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: "#E2E8F0",
    justifyContent: "center",
  },
  chipOn: { backgroundColor: "#0F172A" },
  chipText: { color: "#334155", fontWeight: "600" },
  chipTextOn: { color: "#fff" },
  input: {
    backgroundColor: "#fff",
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 16,
    color: "#0F172A",
  },
  secondary: {
    minHeight: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
    marginBottom: 8,
    backgroundColor: "#E2E8F0",
  },
  secondaryText: { color: "#0F172A", fontWeight: "700" },
  btn: {
    marginTop: 8,
    backgroundColor: "#0F172A",
    minHeight: 48,
    minWidth: 140,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  btnText: { color: "#fff", fontWeight: "600" },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  student: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  meta: { color: "#64748B", marginTop: 4, fontSize: 14 },
  change: { marginTop: 8, fontSize: 15, fontWeight: "700", color: "#0F172A" },
  reason: { marginTop: 6, color: "#475569", fontSize: 14, fontStyle: "italic" },
});
