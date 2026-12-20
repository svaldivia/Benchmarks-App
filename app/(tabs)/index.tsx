import { QueryBoundary } from "@/components/QueryBoundary";
import { ThemedText } from "@/components/ThemedText";
import { Avatar, Badge, Card, StatTile } from "@/components/ds";
import { useAuth, useUserId } from "@/contexts/AuthContext";
import { EntryWithId } from "@/data/firebase/entries";
import { timestampToDate } from "@/data/firebase/helpers";
import { formatValue, unitSuffix } from "@/data/units";
import {
  entryCountLastWeekQuery,
  exercisesQuery,
  recentEntriesQuery,
} from "@/data/firebase/queries";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import React from "react";
import { Pressable, ScrollView, View } from "react-native";

const RECENT_COUNT = 5;

function RecentRow({
  entry,
  exerciseName,
}: {
  entry: EntryWithId;
  exerciseName: string;
}) {
  const date = timestampToDate(entry.createdDate).toLocaleDateString();
  return (
    <Card
      pad="sm"
      variant="flat"
      onPress={() =>
        router.push({
          pathname: "/entry-detail",
          params: { entryId: entry.id },
        })
      }
    >
      <View className="flex-row items-center gap-3">
        <View className="flex-1">
          <ThemedText type="defaultSemiBold" className="text-body-lg">
            {exerciseName}
          </ThemedText>
          <ThemedText className="text-sm text-text-3">{date}</ThemedText>
        </View>
        <View className="items-end gap-1">
          <ThemedText className="font-display text-h4 text-text">
            {formatValue(entry.value, entry.unit)}
            {unitSuffix(entry.unit) ? (
              <ThemedText className="text-sm text-text-3">
                {" "}
                {unitSuffix(entry.unit)}
              </ThemedText>
            ) : null}
          </ThemedText>
          {entry.repMax ? (
            <Badge tone="brand">{entry.repMax} RM</Badge>
          ) : null}
        </View>
      </View>
    </Card>
  );
}

function HomeContent() {
  const { user } = useAuth();
  const userId = useUserId();
  // Home shows five rows and a count, so it loads just those rather than the
  // whole history. The count is counted by Firestore and does not hold up the
  // screen: until it arrives, or if it fails (it needs a connection), the tile
  // shows a dash.
  const { data: recent } = useSuspenseQuery(
    recentEntriesQuery(userId, RECENT_COUNT),
  );
  const { data: exercises } = useSuspenseQuery(exercisesQuery(userId));
  const { data: thisWeek } = useQuery(entryCountLastWeekQuery(userId));

  const nameById = new Map(exercises.map((ex) => [ex.id, ex.name]));

  const email = user?.email ?? "";
  const name = email ? email.split("@")[0] : "athlete";
  const greeting = name.charAt(0).toUpperCase() + name.slice(1);

  return (
    <ScrollView
      className="flex-1 bg-bg"
      contentContainerClassName="px-5 pt-15 pb-10"
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View className="mb-5 flex-row items-center justify-between">
        <View>
          <ThemedText type="overline">Your training</ThemedText>
          <ThemedText type="title">Hey, {greeting}</ThemedText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Account settings"
          onPress={() => router.push("/settings")}
        >
          <Avatar name={greeting} size="md" ring />
        </Pressable>
      </View>

      {/* Hero */}
      <Card variant="brand" pad="lg">
        <StatTile
          onBrand
          size="lg"
          label="Weekly trend"
          value={thisWeek ?? "–"}
          unit="/wk"
        />
      </Card>

      {/* Recent entries */}
      <View className="mt-7 mb-3 flex-row items-center justify-between">
        <ThemedText type="subtitle">Recent entries</ThemedText>
        <Pressable onPress={() => router.push("/entries")}>
          <ThemedText className="font-sans-semibold text-sm text-text-link">
            See all
          </ThemedText>
        </Pressable>
      </View>

      {recent.length > 0 ? (
        <View className="gap-2.5">
          {recent.map((entry) => (
            <RecentRow
              key={entry.id}
              entry={entry}
              exerciseName={nameById.get(entry.exerciseId) ?? "Unknown"}
            />
          ))}
        </View>
      ) : (
        <Card variant="inset" pad="lg">
          <ThemedText className="text-center text-text-2">
            No entries yet. Record your first benchmark.
          </ThemedText>
        </Card>
      )}
    </ScrollView>
  );
}

export default function Index() {
  return (
    <QueryBoundary>
      <HomeContent />
    </QueryBoundary>
  );
}
