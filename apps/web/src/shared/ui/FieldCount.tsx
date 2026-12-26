export const FieldCount = ({ length, max }: { length: number; max: number }) => (
  <p className="field-count" data-near={length >= max * 0.9 || undefined} data-full={length >= max || undefined}>
    {length} / {max}
  </p>
)
