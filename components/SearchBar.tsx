import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable } from "react-native";

import { Input } from "@/components/ds";
import { IconSymbol } from "@/components/ui/IconSymbol";
import { useAppColors } from "@/hooks/useAppColors";

const SEARCH_DEBOUNCE_MS = 300;

/**
 * Owns the typed text and reports a debounced search term, so typing "squat"
 * is one search rather than five. Wrap `onSearchTermChange` in a transition
 * (`startTransition`) and pass its `isPending` as `isSearching`: the list
 * then keeps its previous results on screen while the next query suspends.
 */
export function SearchBar({
  onSearchTermChange,
  placeholder = "Search",
  isSearching = false,
  className,
}: {
  onSearchTermChange: (searchTerm: string) => void;
  placeholder?: string;
  isSearching?: boolean;
  className?: string;
}) {
  const colors = useAppColors();
  const [text, setText] = useState("");
  const [isDebouncing, setIsDebouncing] = useState(false);
  const debounceTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(debounceTimer.current), []);

  const changeText = (nextText: string) => {
    setText(nextText);
    clearTimeout(debounceTimer.current);
    setIsDebouncing(true);
    debounceTimer.current = setTimeout(() => {
      setIsDebouncing(false);
      onSearchTermChange(nextText);
    }, SEARCH_DEBOUNCE_MS);
  };

  const clear = () => {
    setText("");
    clearTimeout(debounceTimer.current);
    setIsDebouncing(false);
    onSearchTermChange("");
  };

  return (
    <Input
      containerClassName={className}
      value={text}
      onChangeText={changeText}
      placeholder={placeholder}
      icon={
        <IconSymbol size={18} name="magnifyingglass" color={colors.textMuted} />
      }
      endComponent={
        isDebouncing || isSearching ? (
          <ActivityIndicator size="small" color={colors.tint} />
        ) : text ? (
          <Pressable
            onPress={clear}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
          >
            <IconSymbol size={18} name="xmark" color={colors.textMuted} />
          </Pressable>
        ) : null
      }
      autoCapitalize="none"
      autoCorrect={false}
      returnKeyType="search"
      accessibilityRole="search"
    />
  );
}
