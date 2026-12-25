import type { ReactNode } from 'react'
import { MoonWheel, PhaseRow } from '../../shared/motifs'
import { BackButton } from './BackButton'

export interface ReadingSection {
  title: string
  paragraphs: ReactNode[]
}

interface Props {
  title: string
  lead: string
  sections: ReadingSection[]
  note?: string
}

const numerals = '一二三四五六七八九十'

export const ReadingPage = ({ title, lead, sections, note }: Props) => (
  <article className="grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] md:gap-[6vw]">
    <header className="grid justify-items-center gap-6 md:sticky md:top-[8vh] md:self-start">
      <BackButton />
      <div className="relative grid aspect-square w-52 place-items-center md:w-[min(24vw,46svh,20rem)]">
        <MoonWheel className="absolute inset-0" />
        <h1 className="font-serif text-[2.125rem] md:text-[clamp(1.75rem,min(3.2vw,7svh),3.5rem)]">{title}</h1>
      </div>
    </header>
    <div data-calm className="max-w-[34em]">
      <PhaseRow />
      <p className="mt-5 font-whisper text-lg/8 text-pretty text-accent-bright">{lead}</p>
      {sections.map((section, index) => (
        <section
          key={section.title}
          className="mt-8 grid grid-cols-[2.5em_minmax(0,1fr)] gap-y-2 border-t border-line pt-6"
        >
          <span aria-hidden="true" className="font-whisper text-accent">
            {numerals[index]}
          </span>
          <h2 className="font-serif text-xl">{section.title}</h2>
          {section.paragraphs.map((paragraph, position) => (
            <p
              key={position}
              className="col-start-2 font-serif leading-[1.95] text-pretty text-fore-dim wrap-anywhere"
            >
              {paragraph}
            </p>
          ))}
        </section>
      ))}
      {note && <p className="mt-11 text-center font-whisper text-label text-fore-dim">{note}</p>}
    </div>
  </article>
)
