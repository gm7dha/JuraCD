import { useRef, type InputHTMLAttributes } from "react";

import { Icons } from "./icons";

type Rest = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type">;

/** Somewhere to type a search, with an X to clear it. */
export function SearchBox({ value, onChange, name, ...rest }: Rest & { value: string; onChange: (typed: string) => void; name: string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="search">
      <Icons.Search size={20} />
      <input {...rest} ref={input} type="search" aria-label={name} value={value} onChange={(e) => onChange(e.target.value)} />
      {value && (
        <button
          type="button"
          className="clear"
          aria-label="Clear"
          onClick={() => {
            onChange("");
            // Ready to type something else.
            input.current?.focus();
          }}
        >
          <Icons.Cross size={18} />
        </button>
      )}
    </div>
  );
}
