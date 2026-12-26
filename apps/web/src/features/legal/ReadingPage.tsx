import type { ReactNode } from 'react'
import { Plate } from '../../shared/engraving'
import { PageHead } from '../../shared/ui/PageHead'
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

export const ReadingPage = ({ title, lead, sections, note }: Props) => (
  <>
    <Plate picture={{ kind: 'sky' }} />
    <article className="grid max-w-[36em] gap-8">
      <PageHead title={title} back={<BackButton />} />
      <p className="text-tale text-pretty text-accent-bright">{lead}</p>
      {sections.map((section) => (
        <section
          key={section.title}
          className="grid gap-2 border-t border-line pt-8"
        >
          <h2 className="text-head">{section.title}</h2>
          {section.paragraphs.map((paragraph, position) => (
            <p
              key={position}
              className="text-tale text-pretty text-fore-dim wrap-anywhere"
            >
              {paragraph}
            </p>
          ))}
        </section>
      ))}
      {note && <p className="text-small text-fore-dim">{note}</p>}
    </article>
  </>
)
