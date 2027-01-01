import { QueryBoundary } from "@/components/QueryBoundary";
import { useUserId } from "@/auth/AuthContext";
import { ThemedText } from "@/components/ThemedText";
import { Button, Input, toast } from "@/components/ds";
import { IconSymbol } from "@/components/ui/IconSymbol";
import { Palette } from "@/constants/Colors";
import { addEntry } from "@/data/firebase/entries";
import { dateToTimestamp } from "@/data/firebase/helpers";
import { exercisesQuery, queryKeys } from "@/data/firebase/queries";
import { commonEntryTags, Entry, EntryTag, Unit } from "@/data/firebase/types";
import {
  exerciseUnit,
  isDurationUnit,
  isLoadUnit,
  parseDuration,
  unitLabels,
  unitSuffix,
} from "@/data/units";
import { useAppColors } from "@/hooks/useAppColors";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

function NewEntryScreenContent() {
  const colors = useAppColors();
  const queryClient = useQueryClient();
  const userId = useUserId();
  const [selectedExercise, setSelectedExercise] = useState("");
  const [value, setValue] = useState("");
  const [repMax, setRepMax] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedTags, setSelectedTags] = useState<EntryTag[]>([]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isRepMaxDropdownOpen, setIsRepMaxDropdownOpen] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  const { data: exerciseOptions } = useSuspenseQuery(exercisesQuery(userId));

  // Created once per mount, not fresh instances each render — see exercises.tsx.
  const [successOpacity] = useState(() => new Animated.Value(0));
  const [checkmarkScale] = useState(() => new Animated.Value(0));

  const repMaxOptions = Array.from({ length: 10 }, (_, i) => i + 1);

  // The value field and whether rep max applies follow the chosen exercise.
  const unit: Unit = exerciseUnit(
    exerciseOptions.find((ex) => ex.id === selectedExercise),
  );
  const needsRepMax = isLoadUnit(unit);

  /** The value to store, or null while the field does not hold one yet. */
  const parseValue = (text: string): number | null => {
    if (isDurationUnit(unit)) return parseDuration(text);
    const n = parseFloat(text);
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  const isFormValid =
    !!selectedExercise &&
    parseValue(value) !== null &&
    (!needsRepMax || !!repMax);

  const handleValueChange = (text: string) => {
    if (isDurationUnit(unit)) {
      setValue(text.replace(/[^0-9:]/g, ""));
      return;
    }
    if (unit === "rounds" || unit === "reps") {
      setValue(text.replace(/[^0-9]/g, ""));
      return;
    }
    const numericValue = text.replace(/[^0-9.]/g, "");
    if (numericValue.split(".").length > 2) return;
    setValue(numericValue);
  };

  const selectExercise = (exerciseId: string) => {
    // A value typed for one unit (a weight, say) is meaningless in another.
    if (exerciseId !== selectedExercise) {
      setValue("");
      setRepMax("");
    }
    setSelectedExercise(exerciseId);
  };

  const toggleTag = (tag: EntryTag) => {
    if (selectedTags.includes(tag)) {
      setSelectedTags(selectedTags.filter((t) => t !== tag));
    } else {
      setSelectedTags([...selectedTags, tag]);
    }
  };

  const animateSuccess = () => {
    successOpacity.setValue(0);
    checkmarkScale.setValue(0);
    Animated.sequence([
      Animated.timing(successOpacity, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(checkmarkScale, {
        toValue: 1,
        duration: 500,
        easing: Easing.elastic(1),
        useNativeDriver: true,
      }),
      Animated.delay(1000),
      Animated.timing(successOpacity, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start(() => setShowSuccess(false));
  };

  useEffect(() => {
    if (showSuccess) animateSuccess();
  }, [showSuccess]);

  const { mutate: createEntry, isPending: isSaving } = useMutation({
    mutationFn: addEntry,
    onSuccess: () => {
      // Home and Entries read the same cached list, so invalidating here is
      // what makes a new benchmark show up on those tabs. Previously they only
      // picked it up on their next focus refetch.
      void queryClient.invalidateQueries({
        queryKey: queryKeys.entries(userId),
      });
      setShowSuccess(true);
      setTimeout(() => {
        setSelectedExercise("");
        setValue("");
        setRepMax("");
        setNotes("");
        setSelectedTags([]);
      }, 1800);
    },
    onError: (error) => {
      console.error("Error saving entry:", error);
      // The form is left as the user typed it, so the retry is just pressing
      // Save again — don't clear anything here.
      toast.error(
        "Couldn’t save entry",
        "Your entry wasn’t saved. Check your connection and try again."
      );
    },
  });

  const saveEntry = () => {
    const parsedValue = parseValue(value);
    if (!isFormValid || parsedValue === null) return;

    const entry: Entry = {
      exerciseId: selectedExercise,
      value: parsedValue,
      unit,
      createdDate: dateToTimestamp(new Date()),
      tags: selectedTags,
      notes,
      userId,
    };
    // Firestore rejects `undefined` fields, so repMax is left off entirely
    // when the unit has none.
    if (needsRepMax) entry.repMax = parseInt(repMax, 10);
    createEntry(entry);
  };

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-bg"
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-6 px-5 pt-15 pb-10"
        showsVerticalScrollIndicator={false}
      >
        <ThemedText type="title">New Entry</ThemedText>

        {/* Select Exercise */}
        <ThemedText type="subtitle">Select Exercise</ThemedText>
        <Pressable
          className="mt-3 h-12 flex-row items-center justify-between rounded-xs border-[1.5px] border-field-border bg-field-bg px-4"
          onPress={() => setIsDropdownOpen(true)}
        >
          <ThemedText
            className={`font-sans text-body-lg ${selectedExercise ? "" : "text-text-3"}`}
          >
            {selectedExercise
              ? exerciseOptions.find((ex) => ex.id === selectedExercise)
                  ?.name || "Select an exercise"
              : "Select an exercise"}
          </ThemedText>
          <IconSymbol
            size={18}
            name="chevron.down"
            color={colors.textSecondary}
          />
        </Pressable>

        <Modal
          visible={isDropdownOpen}
          transparent
          animationType="slide"
          onRequestClose={() => setIsDropdownOpen(false)}
        >
          <Pressable
            className="flex-1 justify-end bg-scrim"
            onPress={() => setIsDropdownOpen(false)}
          >
            <View className="max-h-[70%] rounded-t-[20px] bg-surface pt-5 pb-7.5">
              <View className="mb-3 flex-row items-center justify-between px-5">
                <ThemedText type="subtitle">Select Exercise</ThemedText>
                <Pressable onPress={() => setIsDropdownOpen(false)}>
                  <IconSymbol
                    size={22}
                    name="xmark"
                    color={colors.textSecondary}
                  />
                </Pressable>
              </View>
              <FlatList
                data={exerciseOptions}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    className={`mx-1 my-px flex-row items-center justify-between rounded-sm border-b border-border p-3.5 ${
                      selectedExercise === item.id ? "bg-brand-subtle" : ""
                    }`}
                    onPress={() => {
                      selectExercise(item.id);
                      setIsDropdownOpen(false);
                    }}
                  >
                    <ThemedText
                      className={`text-base ${
                        selectedExercise === item.id
                          ? "font-semibold text-brand"
                          : ""
                      }`}
                    >
                      {item.name}
                    </ThemedText>
                    {selectedExercise === item.id && (
                      <IconSymbol
                        size={18}
                        name="checkmark"
                        color={colors.accentText}
                      />
                    )}
                  </TouchableOpacity>
                )}
                className="px-2.5"
              />
            </View>
          </Pressable>
        </Modal>

        {/* Performance */}
        <ThemedText type="subtitle">Performance</ThemedText>
        <View className="mt-3 flex-row gap-3">
          <Input
            containerClassName="flex-1"
            label={unitLabels[unit]}
            numeric
            suffix={unitSuffix(unit) || undefined}
            value={value}
            onChangeText={handleValueChange}
            placeholder={isDurationUnit(unit) ? "m:ss" : "0"}
            keyboardType={
              isDurationUnit(unit)
                ? "numbers-and-punctuation"
                : unit === "lbs" || unit === "kg"
                  ? "decimal-pad"
                  : "number-pad"
            }
            hint={isDurationUnit(unit) ? "Minutes and seconds, e.g. 4:35" : null}
          />
          {needsRepMax ? (
            <View className="flex-1 gap-1.5">
              <ThemedText className="font-sans-semibold text-sm text-text-2">
                Rep Max
              </ThemedText>
              <Pressable
                className="h-12 flex-row items-center justify-between rounded-xs border-[1.5px] border-field-border bg-field-bg px-4"
                onPress={() => setIsRepMaxDropdownOpen(true)}
              >
                <ThemedText
                  className={`font-sans text-body-lg ${repMax ? "" : "text-text-3"}`}
                >
                  {repMax ? `${repMax} RM` : "Select"}
                </ThemedText>
                <IconSymbol
                  size={16}
                  name="chevron.down"
                  color={colors.textSecondary}
                />
              </Pressable>
            </View>
          ) : null}
        </View>

        <Modal
          visible={isRepMaxDropdownOpen}
          transparent
          animationType="slide"
          onRequestClose={() => setIsRepMaxDropdownOpen(false)}
        >
          <Pressable
            className="flex-1 justify-end bg-scrim"
            onPress={() => setIsRepMaxDropdownOpen(false)}
          >
            <View className="max-h-[70%] rounded-t-[20px] bg-surface pt-5 pb-7.5">
              <View className="mb-3 flex-row items-center justify-between px-5">
                <ThemedText type="subtitle">Select Rep Max</ThemedText>
                <Pressable onPress={() => setIsRepMaxDropdownOpen(false)}>
                  <IconSymbol
                    size={22}
                    name="xmark"
                    color={colors.textSecondary}
                  />
                </Pressable>
              </View>
              <FlatList
                data={repMaxOptions}
                keyExtractor={(item) => item.toString()}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    className={`mx-1 my-px flex-row items-center justify-between rounded-sm border-b border-border p-3.5 ${
                      repMax === item.toString() ? "bg-brand-subtle" : ""
                    }`}
                    onPress={() => {
                      setRepMax(item.toString());
                      setIsRepMaxDropdownOpen(false);
                    }}
                  >
                    <ThemedText
                      className={`text-base ${
                        repMax === item.toString()
                          ? "font-semibold text-brand"
                          : ""
                      }`}
                    >
                      {item} Rep Max
                    </ThemedText>
                    {repMax === item.toString() && (
                      <IconSymbol
                        size={18}
                        name="checkmark"
                        color={colors.accentText}
                      />
                    )}
                  </TouchableOpacity>
                )}
                className="px-2.5"
              />
            </View>
          </Pressable>
        </Modal>

        {/* Tags */}
        <ThemedText type="subtitle">Tags</ThemedText>
        <View className="mt-3 flex-row flex-wrap gap-2">
          {commonEntryTags.map((tag) => {
            const isSelected = selectedTags.includes(tag);
            return (
              <Pressable
                key={tag}
                className={`rounded-pill border px-4 py-2 ${
                  isSelected
                    ? "border-brand bg-brand-subtle-2"
                    : "border-border bg-brand-subtle"
                }`}
                onPress={() => toggleTag(tag)}
              >
                <ThemedText
                  className={`text-sm ${
                    isSelected ? "font-semibold text-brand" : "text-text-2"
                  }`}
                >
                  {tag}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>

        {/* Notes */}
        <ThemedText type="subtitle">Notes (Optional)</ThemedText>
        <TextInput
          className="mt-3 min-h-25 rounded-xs border-[1.5px] border-field-border bg-field-bg p-4 font-sans text-body-lg text-text"
          style={{ textAlignVertical: "top" }}
          multiline
          numberOfLines={4}
          value={notes}
          onChangeText={setNotes}
          placeholder="Add any details about this workout..."
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.tint}
        />

        {/* Save Button */}
        <Button
          variant="primary"
          size="lg"
          full
          onPress={saveEntry}
          disabled={isSaving || !isFormValid}
        >
          Save Entry
        </Button>
      </ScrollView>

      {/* Loading Overlay */}
      {isSaving && (
        <View className="absolute inset-0 z-10 items-center justify-center bg-scrim">
          <View className="w-4/5 max-w-70 items-center rounded-lg bg-surface p-6 shadow-lg">
            <ActivityIndicator size="large" color={colors.tint} />
            <ThemedText className="mt-4 text-base font-medium">
              Saving entry...
            </ThemedText>
          </View>
        </View>
      )}

      {/* Success Overlay */}
      {showSuccess && (
        <Animated.View
          style={{ opacity: successOpacity }}
          className="absolute inset-0 z-10 items-center justify-center bg-scrim"
        >
          <View className="items-center justify-center">
            <Animated.View
              style={{ transform: [{ scale: checkmarkScale }] }}
              className="mb-4 size-20 items-center justify-center rounded-full bg-brand"
            >
              <IconSymbol size={40} name="checkmark" color={Palette.white} />
            </Animated.View>
            <ThemedText className="text-xl font-bold text-on-brand">
              Entry Saved!
            </ThemedText>
          </View>
        </Animated.View>
      )}
    </KeyboardAvoidingView>
  );
}

export default function NewEntryScreen() {
  return (
    <QueryBoundary>
      <NewEntryScreenContent />
    </QueryBoundary>
  );
}
