// FormInput — a DS Input bound to a react-hook-form field.
//
// Validation in this app is inline: the field that is wrong says so, in place,
// and stays saying it until it is fixed. Toasts are for failures the user did
// not cause and cannot see the source of — a rejected write, a dropped
// connection. A toast is the wrong shape for "this field is empty": it is
// detached from the field, it times out, and it does not say where to look.
//
// DS Input already renders that state. Passing `error` switches its border to
// `border-danger` and prints the message underneath, in both themes. This
// component's only job is to wire react-hook-form to those props so screens
// don't repeat the Controller boilerplate per field.
//
// Usage — the schema owns the rules, the field owns nothing:
//
//   const schema = z.object({
//     email: z.string().min(1, "Enter your email address"),
//   });
//
//   const { control, handleSubmit } = useForm({
//     resolver: zodResolver(schema),
//     defaultValues: { email: "" },
//   });
//
//   <FormInput control={control} name="email" label="Email" />
//
// The message shown under the field is the one written into the schema, so the
// wording of an error lives next to the rule that produces it.
import {
  useController,
  type Control,
  type FieldPath,
  type FieldValues,
} from "react-hook-form";

import { Input, type InputProps } from "./Input";

export type FormInputProps<
  TValues extends FieldValues,
  TName extends FieldPath<TValues> = FieldPath<TValues>,
> = Omit<InputProps, "value" | "onChangeText" | "onBlur" | "error"> & {
  control: Control<TValues>;
  /** Key in the form's values. Typed against the schema, so a typo won't build. */
  name: TName;
};

export function FormInput<
  TValues extends FieldValues,
  TName extends FieldPath<TValues> = FieldPath<TValues>,
>({ control, name, ...rest }: FormInputProps<TValues, TName>) {
  const { field, fieldState } = useController({ control, name });

  return (
    <Input
      {...rest}
      value={field.value ?? ""}
      onChangeText={field.onChange}
      // Hands validation its "touched" signal. With the form's default
      // mode the first check still runs on submit, so a user typing into
      // an empty form is not told off before they have finished.
      onBlur={field.onBlur}
      error={fieldState.error?.message}
    />
  );
}
