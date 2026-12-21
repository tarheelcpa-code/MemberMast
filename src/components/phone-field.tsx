"use client";

import { formatPhone, formatPhoneAsTyped } from "@/lib/phone";
import { Field } from "./ui";

type Props = { label: string; name: string; defaultValue?: string | null };

/** A phone input that formats US numbers as (919) 555-0142 while typing. */
export function PhoneField({ label, name, defaultValue }: Props) {
  return (
    <Field
      label={label}
      name={name}
      type="tel"
      placeholder="(555) 555-5555"
      defaultValue={formatPhone(defaultValue) ?? ""}
      onChange={(e) => {
        const el = e.currentTarget;
        const deleting = (e.nativeEvent as InputEvent).inputType?.startsWith("delete");
        // Reformatting mid-edit would move the cursor, so only do it when typing at the end.
        if (!deleting && el.selectionStart === el.value.length) el.value = formatPhoneAsTyped(el.value);
      }}
      onBlur={(e) => {
        e.currentTarget.value = formatPhone(e.currentTarget.value) ?? "";
      }}
    />
  );
}
