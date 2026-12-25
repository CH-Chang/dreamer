export const Phrases = ({ children }: { children: string }) =>
  children.match(/[^，、。]+[，、。]?/g)?.map((phrase, i) => (
    <span key={i} className="inline-block">
      {phrase}
    </span>
  ))
