import { QueryBoundary } from "@/components/QueryBoundary";
import { SearchBar } from "@/components/SearchBar";
import { useUserId } from "@/contexts/AuthContext";
import { ThemedText } from "@/components/ThemedText";
import { Badge, Button, Card } from "@/components/ds";
import { EntryWithId } from "@/data/firebase/entries";
import { ExerciseWithId } from "@/data/firebase/exercises";
import { timestampToDate } from "@/data/firebase/helpers";
import { formatValue, unitSuffix } from "@/data/units";
import {
  entryPagesQuery,
  entrySearchQuery,
  exercisesQuery,
} from "@/data/firebase/queries";
import { toSearchTerm } from "@/data/firebase/searchKeywords";
import { useAppColors } from "@/hooks/useAppColors";
import {
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { router } from "expo-router";
import React, { ReactElement, useState, useTransition } from "react";
import { ActivityIndicator, FlatList, View } from "react-native";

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

function EntriesList({
  entries,
  emptyText,
  onEndReached,
  footer,
}: {
  entries: EntryWithId[];
  emptyText: string;
  onEndReached?: () => void;
  footer?: ReactElement | null;
}) {
  const userId = useUserId();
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
      onEndReached={onEndReached}
      // Start the next page about half a screen before the end.
      onEndReachedThreshold={0.5}
      ListFooterComponent={footer ?? undefined}
      ListEmptyComponent={
        <ThemedText className="mt-10 text-center text-text-3">
          {emptyText}
        </ThemedText>
      }
    />
  );
}

/**
 * Every entry, a page at a time: the first page suspends the screen, later
 * pages load as the list nears its end and show a spinner below the rows. A
 * failed later page keeps the rows already shown and offers a retry.
 */
function AllEntries() {
  const userId = useUserId();
  const colors = useAppColors();
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
  } = useSuspenseInfiniteQuery(entryPagesQuery(userId));

  const entries = data.pages.flatMap((page) => page.entries);
  const loadMore = () => {
    // A failed page waits for the retry button rather than re-firing on
    // every scroll event.
    if (hasNextPage && !isFetchingNextPage && !isFetchNextPageError) {
      void fetchNextPage();
    }
  };

  let footer: ReactElement | null = null;
  if (isFetchingNextPage) {
    footer = (
      <ActivityIndicator className="py-4" color={colors.tint} />
    );
  } else if (isFetchNextPageError) {
    footer = (
      <View className="items-center gap-2 py-4">
        <ThemedText className="text-sm text-text-2">
          Couldn’t load more entries.
        </ThemedText>
        <Button
          variant="secondary"
          size="sm"
          onPress={() => void fetchNextPage()}
        >
          Try again
        </Button>
      </View>
    );
  }

  return (
    <EntriesList
      entries={entries}
      emptyText="No entries yet"
      onEndReached={loadMore}
      footer={footer}
    />
  );
}

function SearchResults({ searchTerm }: { searchTerm: string }) {
  const userId = useUserId();
  const { data: entries } = useSuspenseQuery(
    entrySearchQuery(userId, searchTerm),
  );
  return (
    <EntriesList
      entries={entries}
      emptyText={`No entries match “${searchTerm.trim()}”`}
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
        {toSearchTerm(searchTerm) ? (
          <SearchResults searchTerm={searchTerm} />
        ) : (
          <AllEntries />
        )}
      </QueryBoundary>
    </View>
  );
}
