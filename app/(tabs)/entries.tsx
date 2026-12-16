import { QueryBoundary } from "@/components/QueryBoundary";
import { SearchBar } from "@/components/SearchBar";
import { useUserId } from "@/contexts/AuthContext";
import { ThemedText } from "@/components/ThemedText";
import { Badge, Card } from "@/components/ds";
import { EntryWithId } from "@/data/firebase/entries";
import { ExerciseWithId } from "@/data/firebase/exercises";
import { timestampToDate } from "@/data/firebase/helpers";
import { formatValue, unitSuffix } from "@/data/units";
import { entrySearchQuery, exercisesQuery } from "@/data/firebase/queries";
import { useSuspenseQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import React, { useState, useTransition } from "react";
import { FlatList, View } from "react-native";

function EntryListItem({
  item,
  exercises,
}: {
  item: EntryWithId;
  exercises: ExerciseWithId[];
}) {
  const exercise = exercises.find((ex) => ex.id === item.exerciseId);
  const exerciseName = exercise?.name || "Unknown Exercise";
  const formattedDate = timestampToDate(item.createdDate).toLocaleDateString();

  return (
    <Card
      className="mb-3"
      onPress={() =>
        router.push({ pathname: "/entry-detail", params: { entryId: item.id } })
      }
    >
      <View className="mb-3 flex-row items-center justify-between">
        <ThemedText type="defaultSemiBold" className="flex-1 text-body-lg">
          {exerciseName}
        </ThemedText>
        <ThemedText className="text-sm text-text-3">{formattedDate}</ThemedText>
      </View>
      <View className="flex-row items-end justify-between">
        <ThemedText className="font-display text-h3 text-text">
          {formatValue(item.value, item.unit)}
          {unitSuffix(item.unit) ? (
            <ThemedText className="text-body-lg text-text-3">
              {" "}
              {unitSuffix(item.unit)}
            </ThemedText>
          ) : null}
        </ThemedText>
        {item.repMax ? <Badge tone="brand">{item.repMax} RM</Badge> : null}
      </View>
    </Card>
  );
}

function EntriesList({ searchTerm }: { searchTerm: string }) {
  const userId = useUserId();
  const { data: entries } = useSuspenseQuery(entrySearchQuery(userId, searchTerm));
  const { data: exercises } = useSuspenseQuery(exercisesQuery(userId));

  return (
    <FlatList
      data={entries}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <EntryListItem item={item} exercises={exercises} />
      )}
      contentContainerClassName="px-5 pb-5"
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListEmptyComponent={
        <ThemedText className="mt-10 text-center text-text-3">
          {searchTerm.trim()
            ? `No entries match “${searchTerm.trim()}”`
            : "No entries yet"}
        </ThemedText>
      }
    />
  );
}

export default function EntriesScreen() {
  const [searchTerm, setSearchTerm] = useState("");
  const [isSearching, startSearch] = useTransition();

  return (
    <View className="flex-1 bg-bg pt-15">
      <View className="gap-4 px-5 pb-4">
        <ThemedText type="title">Entries</ThemedText>
        <SearchBar
          onSearchTermChange={(nextSearchTerm) =>
            startSearch(() => setSearchTerm(nextSearchTerm))
          }
          placeholder="Search by exercise or tag"
          isSearching={isSearching}
        />
      </View>
      <QueryBoundary resetKeys={[searchTerm]}>
        <EntriesList searchTerm={searchTerm} />
      </QueryBoundary>
    </View>
  );
}
