import { useEffect, useRef } from 'react'
import { Cover } from '../../shared/engraving'
import { OmenAvatar } from '../../shared/motifs'
import { DreamButton } from '../../shared/ui/motion'
import { adLink } from './ad-link'
import './ads.css'
import type { AdCard, AdFrame } from './ads'

export const AdSlide = ({ ad, isCurrent }: { ad: AdCard | AdFrame; isCurrent: boolean }) => (
  <article inert={!isCurrent} className="feed-slide">
    {ad.kind === 'card' ? <Card ad={ad} /> : <Frame ad={ad} />}
  </article>
)

const Card = ({ ad: { sponsor, title, text, action, href, image } }: { ad: AdCard }) => (
  <>
    {image ? (
      <div className="feed-art">
        <img src={image} alt="" className="feed-haze" />
        <img src={image} alt="" className="feed-picture" />
      </div>
    ) : (
      <div className="feed-art" data-kind="text">
        <Cover kind="night" seed={title} />
        <p>{text}</p>
      </div>
    )}
    <div className="feed-caption">
      <p className="feed-author">
        <OmenAvatar seed={sponsor} name={sponsor} />
        <span className="wrap-anywhere">{sponsor}</span>
        <small>廣告</small>
      </p>
      <h2>{title}</h2>
      {image && <p className="feed-gist">{text}</p>}
      <DreamButton as="a" {...adLink(href)} className="mt-2">
        {action}
      </DreamButton>
    </div>
  </>
)

function Frame({ ad }: { ad: AdFrame }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => ad.mount(ref.current!), [ad])

  return (
    <div className="ad-frame">
      <small>廣告</small>
      <div ref={ref} />
    </div>
  )
}
