// Toast — transient, non-blocking feedback. RN mirror of the DS Toast spec.
//
// This is the app's user-facing error channel. It exists because the two ways
// the app previously reported failure both showed the user nothing:
//
//   * `useMutation`'s `onError` only called `console.error`. Its `throwOnError`
//     defaults to false, so a failed write never reaches QueryBoundary either
//     (see the note in components/QueryBoundary.tsx).
//   * `Alert.alert` is a no-op on web — react-native-web's implementation is
//     literally `class Alert { static alert() {} }`, so every alert on the
//     deployed web build was silently dropped.
//
// A toast is used rather than an error boundary so a failed save leaves the
// user's typed-in form data on screen instead of replacing the whole screen.
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ToastRoot, {
  type ToastConfig,
  type ToastConfigParams,
} from "react-native-toast-message";

import { IconSymbol } from "@/components/ui/IconSymbol";

import { cx } from "./cn";
import { useDsPalette, type DsPalette } from "./tokens";

/** Mirrors Badge's tone vocabulary, minus the tones a toast has no use for. */
export type ToastTone = "danger" | "success" | "warning" | "info";

type ToneSpec = {
  icon: Parameters<typeof IconSymbol>[0]["name"];
  /** Key into the DS palette — IconSymbol needs a raw color, not a class. */
  color: keyof Pick<DsPalette, "danger" | "success" | "warning" | "brand">;
  border: string;
  /** How long it stays up. Failures need longer to read than confirmations. */
  visibilityTime: number;
};

const TONE: Record<ToastTone, ToneSpec> = {
  danger: {
    icon: "exclamationmark.circle.fill",
    color: "danger",
    border: "border-danger",
    visibilityTime: 6000,
  },
  warning: {
    icon: "exclamationmark.triangle.fill",
    color: "warning",
    border: "border-warning",
    visibilityTime: 5000,
  },
  success: {
    icon: "checkmark",
    color: "success",
    border: "border-success",
    visibilityTime: 2500,
  },
  info: {
    icon: "info.circle.fill",
    color: "brand",
    border: "border-brand",
    visibilityTime: 4000,
  },
};

function ToastRow({
  tone,
  text1,
  text2,
  hide,
}: {
  tone: ToastTone;
  text1?: string;
  text2?: string;
  hide: () => void;
}) {
  const palette = useDsPalette();
  const spec = TONE[tone];

  return (
    // The library's animated container is full-bleed and takes no style prop,
    // so the gutter lives here. It has to be padding on a full-width wrapper
    // rather than a margin on the card: a margin would sit outside the card's
    // own `w-full` and push it off the edge of the screen.
    <View className="w-full items-center px-4">
      <View
        className={cx(
          `
            w-full max-w-120 flex-row items-start gap-3 rounded-md border
            bg-surface-raised px-4 py-3 shadow-lg
          `,
          spec.border
        )}
        accessibilityLiveRegion={tone === "danger" ? "assertive" : "polite"}
        accessibilityRole="alert"
      >
        <IconSymbol name={spec.icon} size={20} color={palette[spec.color]} />

        <View className="flex-1">
          {text1 ? (
            <Text className="font-sans-bold text-body text-text">{text1}</Text>
          ) : null}
          {text2 ? (
            <Text className="mt-0.5 font-sans text-sm text-text-2">
              {text2}
            </Text>
          ) : null}
        </View>

        {/* Swipe-to-dismiss is awkward with a mouse, so web needs a target. */}
        <Pressable
          onPress={hide}
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          hitSlop={8}
          className="-mr-1 p-1"
        >
          <IconSymbol name="xmark" size={16} color={palette.text3} />
        </Pressable>
      </View>
    </View>
  );
}

const renderTone = (tone: ToastTone) => {
  const render = ({ text1, text2, hide }: ToastConfigParams<unknown>) => (
    <ToastRow tone={tone} text1={text1} text2={text2} hide={hide} />
  );
  // The factory returns a component, so give it a name for React DevTools and
  // for the react/display-name lint rule.
  render.displayName = `Toast(${tone})`;
  return render;
};

/** Maps each tone to its renderer. The keys are the `type` values passed to `show`. */
const toastConfig: ToastConfig = {
  danger: renderTone("danger"),
  warning: renderTone("warning"),
  success: renderTone("success"),
  info: renderTone("info"),
};

/**
 * Mount once, as the last child of the root layout so it draws above every
 * screen. Rendering it outside the navigator is what lets a toast survive
 * navigation — including the sign-out redirect that unmounts settings.tsx.
 */
export function ToastHost() {
  const insets = useSafeAreaInsets();
  return (
    <ToastRoot config={toastConfig} topOffset={insets.top + 12} />
  );
}

function show(tone: ToastTone, title: string, message?: string) {
  ToastRoot.show({
    type: tone,
    text1: title,
    text2: message,
    position: "top",
    visibilityTime: TONE[tone].visibilityTime,
  });
}

/**
 * Call from anywhere — event handlers, `onError`, `catch` blocks. Not a hook,
 * so it works outside render and after a screen has unmounted.
 */
export const toast = {
  error: (title: string, message?: string) => show("danger", title, message),
  warning: (title: string, message?: string) => show("warning", title, message),
  success: (title: string, message?: string) => show("success", title, message),
  info: (title: string, message?: string) => show("info", title, message),
  hide: () => ToastRoot.hide(),
};
